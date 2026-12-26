/**
 * A part's constant inline styles, under the consumer's own
 * (`PartProps.baseStyle`; #589, #601, #616).
 *
 * They are the same for every element of the part, for ever, with a `var()`
 * for a value that changes. So nobody has to tell whose a value on an element
 * is: what differs is the consumer's.
 *
 * What is missing is put back, whoever took it: a pin that React clears takes
 * a part of ours with it, and a page may replace the whole style. So `lay()`
 * may be called at any time, and mostly finds everything there.
 *
 * The object lays them itself, so only the components that have some bundle
 * this (#457). Make it once, outside the definition.
 */

import type { BaseStyle } from '../runtime';

interface Declaration {
  readonly name: string;
  /** As the browser reads it back. */
  readonly value: string;
  /** Every longhand it sets, with its value: empty for one with a `var()`. */
  readonly longhands: ReadonlyMap<string, string>;
}

const textOf = ({ name, value }: Declaration) => `${name}:${value};`;

/** The value of `name`; empty for a part of a shorthand with a `var()`. */
type Read = (name: string) => string;

/**
 * A part's `baseStyle`: constant inline styles under the consumer's own.
 *
 * One limit (#637): where the consumer gives a shorthand with a `var()` and
 * one longhand of it inline, a browser reads the other longhands as empty.
 * So nothing tells them from ours with a `var()`, or can write them again:
 * - `lift()` takes the rest of `flex: var(--mine); flex-basis: 90px` with a
 *   `flex` of ours.
 * - `lay()` puts a `margin` of ours over the start side of
 *   `margin-inline: var(--mine); margin-inline-end: 3px`.
 *
 * All of it in the shorthand, or longhands only, stays.
 */
export function createBaseStyle(
  styles: Readonly<Record<string, string>>,
): BaseStyle {
  /** From the first element. */
  let parsed: readonly Declaration[] | undefined;
  /** What an element without a style gets, and its longhands. */
  let whole: { readonly text: string; readonly names: Set<string> } | undefined;
  /** The longhands laid on each element, by whichever binder. */
  const laid = new WeakMap<Element, ReadonlySet<string>>();
  /** Each element's `style` attribute as it last had them all. */
  const complete = new WeakMap<Element, string | null>();

  const parse = (document: Document) =>
    (parsed ??= Object.entries(styles).map(([name, value]) => {
      const { style } = document.createElement('div');
      style.setProperty(name, value);
      const read: Read = (each) => style.getPropertyValue(each);
      return {
        name,
        value: read(name),
        longhands: new Map(Array.from(style, (each) => [each, read(each)])),
      };
    }));

  return {
    styles,
    has: (name) =>
      parsed?.some((each) => each.name === name || each.longhands.has(name)) ??
      false,
    lay(target) {
      const element = target as HTMLElement;
      const { style, ownerDocument } = element;
      if (!style) return;
      // Runs on every write and render. A browser keeps the text until the
      // style changes, so this costs next to nothing.
      const attribute = element.getAttribute('style');
      if (attribute !== null && complete.get(element) === attribute) return;
      const read: Read = (name) => style.getPropertyValue(name);
      const all = parse(ownerDocument);
      if (style.length === 0) {
        whole ??= {
          text: all.map(textOf).join(''),
          names: new Set(all.flatMap((each) => [...each.longhands.keys()])),
        };
        style.cssText = whole.text;
        laid.set(element, whole.names);
        complete.set(element, element.getAttribute('style'));
        return;
      }
      // A value for each: all there, ours or theirs.
      if (all.every(({ name }) => read(name) !== '')) {
        complete.set(element, attribute);
        return;
      }
      // By longhands: a `var()` is listed by them too, though without a value.
      const held = new Set(Array.from(style));
      const missing = all.filter(({ longhands }) =>
        [...longhands.keys()].some((each) => !held.has(each)),
      );
      if (missing.length === 0) {
        complete.set(element, attribute);
        return;
      }
      const own = new Set(laid.get(element));
      laid.set(element, own);
      for (const { longhands } of missing) {
        for (const each of longhands.keys()) if (!held.has(each)) own.add(each);
      }

      // In front of what the element holds, so the browser settles the
      // consumer's own against them, whatever name and side they give. Not
      // `setAttribute('style')`, which a page's `style-src` may block.
      const text = style.cssText;
      if (!isLossy(text, held, read, ownerDocument)) {
        style.cssText = missing.map(textOf).join('') + text;
        return;
      }
      // Else one by one, and what the element holds again after them.
      const theirs = [...held]
        .filter((name) => !name.startsWith('--') && read(name) !== '')
        .map(
          (name) =>
            [name, read(name), style.getPropertyPriority(name)] as const,
        );
      for (const { name, value, longhands } of missing) {
        if (value.includes('var(')) style.setProperty(name, value);
        else {
          for (const [each, own] of longhands) {
            if (!held.has(each)) style.setProperty(each, own);
          }
        }
      }
      for (const [name, value, priority] of theirs) {
        style.removeProperty(name);
        style.setProperty(name, value, priority);
      }
    },
    lift(target, isClaimed) {
      const element = target as HTMLElement;
      const { style } = element;
      const own = laid.get(element);
      laid.delete(element);
      if (!style || !parsed || (isClaimed && !own)) return;
      for (const { name, value, longhands } of parsed) {
        const current = style.getPropertyValue(name);
        for (const [each, set] of longhands) {
          if (style.getPropertyValue(each) !== set) continue;
          // Another `var()` than ours reads as empty too.
          if (set === '' && current !== '' && current !== value) continue;
          if (isClaimed && (!own!.has(each) || isClaimed(each))) continue;
          style.removeProperty(each);
        }
      }
    },
  };
}

/**
 * Whether `text`, an element's `cssText`, leaves out what the element holds:
 * a browser has no text for a shorthand with a `var()` once a longhand of it
 * differs (`padding: var(--space); padding-left: 20px`).
 */
function isLossy(
  text: string,
  held: ReadonlySet<string>,
  read: Read,
  document: Document,
): boolean {
  if ([...held].every((name) => read(name) !== '')) return false;
  const { style } = document.createElement('div');
  style.cssText = text;
  return style.length < held.size;
}
