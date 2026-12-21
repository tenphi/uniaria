/**
 * Development warnings about part markers a host can't use (#129). A host
 * finds its parts by their markers and ignores every other element, so a
 * misspelled marker, or another component's part, leaves the component
 * without that part and says nothing. On every scan, the host reports what
 * is most likely such a mistake, once per page:
 *
 * - a `data-element` close to one of its parts (`Optoin`, `option`), with
 *   the name it most likely meant;
 * - a `data-element` that is another component's part and not one of its
 *   own (`Thumb` inside `<uni-select>`);
 * - a part outside the root marked with `data-element` instead of
 *   `data-uni-part` (`Trigger` inside `<uni-popover>`);
 * - a `data-uni` or `data-uni-part` close to one of its own;
 * - an item part without a `data-key`, or with a repeated one (reported by
 *   the scan itself, through `warnOnce()`).
 *
 * Any other `data-element` is taken for the consumer's own sub-element (a
 * Tasty sub-element, an icon) and isn't reported. Markers inside another
 * host, or inside another component's root (a React or Vue component inside
 * an element owner), belong to that component and aren't checked (#440):
 *
 * - The root's own `data-element` names it in the component around it (a
 *   popover's root that is a Tasty sub-element of the consumer's), so it
 *   isn't one of the host's markers.
 * - Inside one of the host's parts other than the root (a tab panel, a
 *   trigger), markers belong to the content it holds: another component's
 *   part name there is the consumer's own sub-element (a callout's
 *   `Title`), and only the checks against the host's own names run.
 */

import type { AnyDefinition } from '@uniaria/core';
import { partMarker } from '@uniaria/core';
import { UNI_HOST, warn } from '@uniaria/core/dom';

/** What the check needs from a definition. */
type Markers = Pick<
  AnyDefinition,
  'name' | 'parts' | 'outsideParts' | 'itemParts'
>;

/** Every definition defined as an element on this page, by name. */
const defined = new Map<string, Markers>();

/** The messages (or keys) already logged, so each shows once per page. */
const warned = new Set<string>();

/**
 * Logs `message` once per page, or once per `key` where messages that
 * differ only in a value would repeat one mistake (an `id` on every option).
 */
export function warnOnce(message: string, key = message): void {
  if (warned.has(key)) return;
  warned.add(key);
  warn(message);
}

/** Lets other hosts tell a part of `definition` from a misspelled marker. */
export function registerMarkers(definition: Markers): void {
  defined.set(definition.name, definition);
}

/** The `data-element` of each part marked with one (item parts included). */
function elementNames(definition: Markers): Map<string, string> {
  const names = new Map<string, string>();
  for (const part of [...definition.parts, ...(definition.itemParts ?? [])]) {
    const [attribute, value] = partMarker(
      definition.name,
      part,
      definition.outsideParts?.includes(part),
    );
    if (attribute === 'data-element') names.set(value, part);
  }
  return names;
}

/** The `data-uni-part` of each part outside the root. */
function outsideNames(definition: Markers): string[] {
  return (definition.outsideParts ?? []).map(
    (part) => partMarker(definition.name, part, true)[1],
  );
}

/**
 * The edits between `a` and `b`, a swap of neighbours counting as one
 * (optimal string alignment), ignoring case.
 */
function distance(a: string, b: string): number {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  const rows = Array.from({ length: x.length + 1 }, (_, i) =>
    Array.from({ length: y.length + 1 }, (_, j) =>
      i === 0 ? j : j === 0 ? i : 0,
    ),
  );
  for (let i = 1; i <= x.length; i++) {
    for (let j = 1; j <= y.length; j++) {
      const cost = x[i - 1] === y[j - 1] ? 0 : 1;
      let best = Math.min(
        rows[i - 1]![j]! + 1,
        rows[i]![j - 1]! + 1,
        rows[i - 1]![j - 1]! + cost,
      );
      if (i > 1 && j > 1 && x[i - 1] === y[j - 2] && x[i - 2] === y[j - 1]) {
        best = Math.min(best, rows[i - 2]![j - 2]! + 1);
      }
      rows[i]![j] = best;
    }
  }
  return rows[x.length]![y.length]!;
}

/**
 * The name in `names` that `value` most likely misspells: one that differs
 * only in case, or by one edit in every four letters, two at most. A name
 * under four letters matches only by case: one edit makes another word.
 */
function closest(value: string, names: Iterable<string>): string | undefined {
  const limit = Math.min(2, Math.floor(value.length / 4));
  let best: string | undefined;
  let bestDistance = limit + 1;
  for (const name of names) {
    const each = distance(value, name);
    if (each < bestDistance) [best, bestDistance] = [name, each];
  }
  return best;
}

/** True for an element whose tag is defined as a UniAria host. */
export function isHost(element: Element): boolean {
  if (!element.localName.includes('-')) return false;
  const registry = element.ownerDocument.defaultView?.customElements;
  const host = registry?.get(element.localName) as
    { readonly [UNI_HOST]?: boolean } | undefined;
  return host?.[UNI_HOST] === true;
}

/**
 * Whose markers `element`'s are: `other` with another host, or another
 * component's root, between them; `content` inside one of the host's parts
 * other than the root, whose content they belong to; else `host`.
 */
function scopeOf(
  element: Element,
  host: Element,
  name: string,
  own: ReadonlyMap<string, string>,
  outside: readonly string[],
): 'other' | 'content' | 'host' {
  let scope: 'content' | 'host' = 'host';
  for (
    let node = element.parentElement;
    node && node !== host;
    node = node.parentElement
  ) {
    if (node.localName === host.localName || isHost(node)) return 'other';
    const root = node.getAttribute('data-uni');
    if (root !== null && root !== name) return 'other';
    const part = node.getAttribute('data-element');
    const outsidePart = node.getAttribute('data-uni-part');
    if (
      root === null &&
      ((part !== null && own.has(part)) ||
        (outsidePart !== null && outside.includes(outsidePart)))
    ) {
      scope = 'content';
    }
  }
  return scope;
}

/** Warns, once per page, about the markers in `host` it can't use. */
export function checkMarkers(host: Element, definition: Markers): void {
  const { name } = definition;
  const own = elementNames(definition);
  const outside = outsideNames(definition);
  const selector = '[data-uni], [data-uni-part], [data-element]';
  for (const element of host.querySelectorAll(selector)) {
    const scope = scopeOf(element, host, name, own, outside);
    if (scope === 'other') continue;
    const root = element.getAttribute('data-uni');
    if (root !== null && root !== name && closest(root, [name])) {
      warnOnce(
        `${name}: data-uni="${root}" isn't its root's marker, so it has no root. Did you mean data-uni="${name}"?`,
      );
    }
    const part = element.getAttribute('data-uni-part');
    if (
      part !== null &&
      part.startsWith(`${name}-`) &&
      !outside.includes(part)
    ) {
      const meant = closest(part, outside);
      warnOnce(
        `${name}: data-uni-part="${part}" isn't one of its parts, so it is left alone.` +
          (meant ? ` Did you mean data-uni-part="${meant}"?` : ''),
      );
    }
    // The root's own `data-element` names it in the component around it.
    if (root === name) continue;
    const value = element.getAttribute('data-element');
    if (value !== null && !own.has(value)) {
      checkElement(value, definition, own, scope === 'content');
    }
  }
}

/**
 * Reports a `data-element` the host has no part for, when it looks wrong.
 * In a part's content (`isContent`), another component's part name is the
 * consumer's own sub-element.
 */
function checkElement(
  value: string,
  definition: Markers,
  own: Map<string, string>,
  isContent: boolean,
): void {
  const { name } = definition;
  const outsidePart = definition.outsideParts?.find(
    (part) => partMarker(name, part)[1] === value,
  );
  if (outsidePart !== undefined) {
    const marker = partMarker(name, outsidePart, true)[1];
    warnOnce(
      `${name}: its ${outsidePart} part sits outside the root, so it is marked data-uni-part="${marker}", not data-element="${value}".`,
    );
    return;
  }
  const meant = closest(value, own.keys());
  if (meant) {
    warnOnce(
      `${name}: data-element="${value}" isn't one of its parts, so it is left alone. Did you mean data-element="${meant}"?`,
    );
    return;
  }
  if (isContent) return;
  const owners = [...defined.values()]
    .filter((each) => each.name !== name && elementNames(each).has(value))
    .map((each) => each.name);
  if (owners.length > 0) {
    warnOnce(
      `${name}: data-element="${value}" is a part of ${owners.join(', ')}, not of ${name}, so it is left alone.`,
    );
  }
}
