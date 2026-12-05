/**
 * An element's language and reading direction (issue #119), read the way
 * UniAria's components read them, so a consumer's code agrees with theirs.
 *
 * - `localeOf()`: the nearest `lang` attribute, else the browser's language,
 *   as a canonical BCP 47 tag. NumberField formats and Autocomplete filters
 *   in it unless their `locale` prop says otherwise.
 * - `isRtl()`: the element's computed `direction`, so it follows `dir` on any
 *   ancestor and CSS alike. Arrow keys swap Left and Right by it.
 */

import { canonicalLocale } from '../collections';

/** The language of `element`: its nearest `lang`, else the browser's. */
export function localeOf(element: Element): string | undefined {
  return (
    canonicalLocale(element.closest('[lang]')?.getAttribute('lang')) ??
    canonicalLocale(element.ownerDocument.defaultView?.navigator.language)
  );
}

/** Whether `element` is laid out right to left; `false` without one. */
export function isRtl(element: Element | null | undefined): boolean {
  const view = element?.ownerDocument.defaultView;
  return !!element && view?.getComputedStyle(element).direction === 'rtl';
}
