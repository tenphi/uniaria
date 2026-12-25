/**
 * A part's constant inline styles, under the consumer's own
 * (`PartProps.baseStyle`; #589, #601, #616).
 *
 * They are the same for every element of the part, for ever, with a `var()`
 * for a value that changes. So nobody has to tell whose a value on an element
 * is: what differs is the consumer's.
 *
 * The object lays them itself, so only the components that have some bundle
 * this (#457). Make it once, outside the definition.
 */

import type { BaseStyle } from '../runtime';

export function createBaseStyle(
  styles: Readonly<Record<string, string>>,
): BaseStyle {
  /** What each sets, as the browser reads it back, from the first element. */
  let parsed:
    | readonly {
        readonly name: string;
        readonly text: string;
        readonly value: string;
        readonly longhands: readonly string[];
      }[]
    | undefined;
  const parse = (document: Document) =>
    (parsed ??= Object.entries(styles).map(([name, value]) => {
      const { style } = document.createElement('div');
      const text = `${name}:${value};`;
      style.cssText = text;
      return {
        name,
        text,
        value: style.getPropertyValue(name),
        longhands: Array.from(style),
      };
    }));

  return {
    styles,
    has: (name) =>
      parsed?.some(
        (each) => each.name === name || each.longhands.includes(name),
      ) ?? false,
    /**
     * In front of what the element holds, so the browser settles the
     * consumer's own against them, whatever name and side they give. One that
     * has a value for each, from React, Vue, a server or saved markup, is
     * only read.
     *
     * Not `setAttribute('style')`, which a page's `style-src` may block.
     */
    lay(element) {
      const { style, ownerDocument } = element as HTMLElement;
      const laid = new Map<string, string>();
      if (!style) return laid;
      // By longhands: a `var()` is listed by them too, though without a value.
      const held = new Set(Array.from(style));
      const missing = parse(ownerDocument).filter(({ longhands }) =>
        longhands.some((each) => !held.has(each)),
      );
      if (missing.length === 0) return laid;
      style.cssText = missing.map(({ text }) => text).join('') + style.cssText;
      for (const { name, text, longhands } of missing) {
        const names = text.includes('var(')
          ? [name]
          : longhands.filter((each) => !held.has(each));
        for (const each of names) laid.set(each, style.getPropertyValue(each));
      }
      return laid;
    },
    lift(element) {
      const { style, ownerDocument } = element as HTMLElement;
      if (!style) return;
      for (const { name, value } of parse(ownerDocument)) {
        if (style.getPropertyValue(name) === value) style.removeProperty(name);
      }
    },
  };
}
