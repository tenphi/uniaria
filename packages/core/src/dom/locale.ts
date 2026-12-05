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

const WATCHERS = Symbol.for('@uniaria/language-watchers/v1');

interface LanguageWatchers {
  readonly callbacks: Set<() => void>;
  stop(): void;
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
  const holder = document as Document & { [WATCHERS]?: LanguageWatchers };
  let watchers = holder[WATCHERS];
  const view = document.defaultView;
  if (!watchers) {
    const callbacks = new Set<() => void>();
    const notify = () => {
      for (const each of [...callbacks]) each();
    };
    const observer = view ? new view.MutationObserver(notify) : null;
    observer?.observe(document, {
      attributes: true,
      attributeFilter: ['lang'],
      subtree: true,
    });
    view?.addEventListener('languagechange', notify);
    const created: LanguageWatchers = {
      callbacks,
      stop() {
        observer?.disconnect();
        view?.removeEventListener('languagechange', notify);
        delete holder[WATCHERS];
      },
    };
    holder[WATCHERS] = created;
    watchers = created;
  }
  const current = watchers;
  current.callbacks.add(callback);
  return () => {
    current.callbacks.delete(callback);
    if (current.callbacks.size === 0) current.stop();
  };
}
