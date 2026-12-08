/**
 * An element's language and reading direction (issue #119), read the way
 * UniAria's components read them, so a consumer's code agrees with theirs.
 *
 * - `localeOf()`: the nearest `lang` attribute, else the browser's language,
 *   as a canonical BCP 47 tag. A shadow root takes its host's language, as
 *   HTML says. NumberField formats and Autocomplete filters in it unless
 *   their `locale` prop says otherwise.
 * - `isRtl()`: the element's computed `direction`, so it follows `dir` on any
 *   ancestor and CSS alike. Arrow keys swap Left and Right by it.
 * - `watchLanguage()` (internal): runs a callback when a `lang` attribute in
 *   the document or the browser's language changes, so components follow an
 *   app that switches language without reloading. One observer per
 *   document serves every component (`Symbol.for`, as other singletons).
 * - `watchDirection()` (internal): runs a callback when a `dir` attribute
 *   changes in an element's root node or any root around it (the shadow
 *   roots it sits in, then the document), so a measured layout follows a
 *   page that flips direction. One observer per root serves every
 *   component, as for `lang`.
 */

import { canonicalLocale } from '../collections';

/** The language of `element`: its nearest `lang`, else the browser's. */
export function localeOf(element: Element): string | undefined {
  for (let node: Element | null = element; node;) {
    const holder = node.closest('[lang]');
    if (holder) {
      const locale = canonicalLocale(holder.getAttribute('lang'));
      if (locale) return locale;
      break;
    }
    const root = node.getRootNode() as Partial<ShadowRoot>;
    node = root.host ?? null;
  }
  return canonicalLocale(element.ownerDocument.defaultView?.navigator.language);
}

/** Whether `element` is laid out right to left; `false` without one. */
export function isRtl(element: Element | null | undefined): boolean {
  const view = element?.ownerDocument.defaultView;
  return !!element && view?.getComputedStyle(element).direction === 'rtl';
}

const LANGUAGE_WATCHERS = Symbol.for('@uniaria/language-watchers/v1');
const DIRECTION_WATCHERS = Symbol.for('@uniaria/direction-watchers/v1');

interface Watchers {
  readonly callbacks: Set<() => void>;
  stop(): void;
}

/**
 * Calls `callback` after `attribute` changes anywhere in `root`'s own tree,
 * and after `event` on its window, until the returned function runs. One
 * observer per root and key serves every caller.
 */
function watchRoot(
  root: Document | ShadowRoot,
  key: symbol,
  attribute: string,
  event: string | null,
  callback: () => void,
): () => void {
  const holder = root as (Document | ShadowRoot) &
    Partial<Record<symbol, Watchers>>;
  let watchers = holder[key];
  if (!watchers) {
    const callbacks = new Set<() => void>();
    const notify = () => {
      for (const each of [...callbacks]) each();
    };
    const view = (root.ownerDocument ?? (root as Document)).defaultView;
    const observer = view ? new view.MutationObserver(notify) : null;
    observer?.observe(root, {
      attributes: true,
      attributeFilter: [attribute],
      subtree: true,
    });
    if (event) view?.addEventListener(event, notify);
    const created: Watchers = {
      callbacks,
      stop() {
        observer?.disconnect();
        if (event) view?.removeEventListener(event, notify);
        delete holder[key];
      },
    };
    holder[key] = created;
    watchers = created;
  }
  const current = watchers;
  current.callbacks.add(callback);
  return () => {
    current.callbacks.delete(callback);
    if (current.callbacks.size === 0) current.stop();
  };
}

/**
 * Calls `callback` after a `lang` attribute anywhere in `document` changes,
 * or the browser's language does, until the returned function runs. A
 * change inside a shadow root isn't seen: the observer covers the document's
 * own tree.
 */
export function watchLanguage(
  document: Document,
  callback: () => void,
): () => void {
  return watchRoot(
    document,
    LANGUAGE_WATCHERS,
    'lang',
    'languagechange',
    callback,
  );
}

/**
 * Calls `callback` after a `dir` attribute changes in `node`'s root node or
 * in any root around it, up to its document, until the returned function
 * runs.
 */
export function watchDirection(node: Node, callback: () => void): () => void {
  const stops: (() => void)[] = [];
  for (let root: Node | null = node.getRootNode(); root;) {
    if (root.nodeType === 9 || root.nodeType === 11) {
      stops.push(
        watchRoot(
          root as Document | ShadowRoot,
          DIRECTION_WATCHERS,
          'dir',
          null,
          callback,
        ),
      );
    }
    const host: Element | null | undefined = (root as Partial<ShadowRoot>).host;
    root = host ? host.getRootNode() : null;
  }
  return () => {
    for (const stop of stops) stop();
  };
}
