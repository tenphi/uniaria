/**
 * The development warning about attributes UniAria owns in a part's markup
 * (root AGENTS.md → No re-renders for internal state): the binder owns every
 * attribute a part's props hold, so it writes over the value the markup
 * gives one, and removes one the props hold as `undefined`. React and Vue
 * warn when the consumer renders one; a host compares a part element's
 * attributes with the part's props the first time the element becomes one
 * of its parts, before the binder writes there, and warns about each that
 * the binder would change, once per page for each component, part and
 * attribute, so a list whose every option carries an `id` warns once.
 *
 * Left out: what the consumer authors (the part markers, `data-key` and
 * `class`), a named part's `id`, which the part keeps (an item part's is
 * made from its key, so it is compared), `popover`, whose markup value is
 * the page's native form that UniAria takes over while it runs (Popover's
 * native markup spec), `hidden`, which the docs have the page write on a part
 * that shows only later, and attributes the props don't mention.
 */

import type { PartProps } from '@uniaria/core';

import { warnOnce } from './markers';

/** Attributes the consumer writes even where the props hold them too. */
const AUTHORED = new Set([
  'data-uni',
  'data-uni-part',
  'data-element',
  'data-key',
  'class',
  // The native form, which works before UniAria starts and after it stops.
  'popover',
  // Hides a part before UniAria starts, such as a clear button (its docs).
  'hidden',
]);

export interface OwnedCheck {
  /** The definition's name. */
  readonly name: string;
  /** The host's tag, where the consumer sets props instead. */
  readonly tag: string;
  readonly part: string;
  /** True for an item part, whose `id` is UniAria's. */
  readonly isItem: boolean;
  readonly element: Element;
  /** The part's props as the binder is about to write them. */
  readonly props: PartProps | undefined;
}

/**
 * Warns about each attribute the binder would change, once per page for
 * each component, part and attribute.
 */
export function checkOwned({
  name,
  tag,
  part,
  isItem,
  element,
  props,
}: OwnedCheck): void {
  for (const [attribute, value] of Object.entries(props?.attrs ?? {})) {
    if (AUTHORED.has(attribute) || (attribute === 'id' && !isItem)) continue;
    const actual = element.getAttribute(attribute);
    if (actual === null || actual === value) continue;
    warnOnce(
      `${name}: "${attribute}" on the ${part} part is written by UniAria` +
        (value === undefined ? ', which removes it' : ` as "${value}"`) +
        `, but the markup has "${actual}". ` +
        `Set the matching attribute or property on <${tag}> instead, or drop it from the markup.`,
      `owned:${name}:${part}:${attribute}`,
    );
  }
}
