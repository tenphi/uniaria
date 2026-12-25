/**
 * Styles the splitter writes inline that yield to the consumer's (spec,
 * Styling tokens): the layout goes through the part props, so the binder
 * writes it after every flush and React and Vue render it on the server,
 * minus each property the consumer set inline on that element.
 *
 * Whose value an element holds is read as it reaches the definition,
 * before the binder writes to it: an instance's item and part effects run
 * in `start()`, before the binder starts, and a part attached later gets no
 * style from the definition until it is read. A value that differs from
 * the one the definition last returned for the element is the consumer's:
 * markup a custom element found, or a `style` React or Vue rendered after
 * the part props. The consumer's properties are left out of the part's
 * `style` from then on, so the binder never writes or removes them. Those it
 * had until then become its `yieldedStyle`, which React and Vue keep
 * rendering under the consumer's.
 */

import type { InteractionContext } from '../../dom';

type Style = Readonly<Record<string, string>>;

export interface InlineStyles {
  /**
   * The style for `target` (`root`, `panel:files`): `computed` minus the
   * consumer's properties, or `undefined` while a started instance hasn't
   * read its element yet.
   */
  style(target: string, computed: Style): Style | undefined;
  /**
   * The consumer's properties that `style()` returned before it read the
   * element, with those values: the part's `yieldedStyle`.
   */
  yielded(target: string): Style | undefined;
  /** Reads an element's inline values as it becomes the target's. */
  attach(target: string, element: HTMLElement): void;
  /** Forgets an element that stopped being the target's. */
  detach(target: string, element: HTMLElement): void;
}

export function createInlineStyles(
  ctx: InteractionContext,
  onChange: (target: string) => void,
): InlineStyles {
  /** Each target's element, and the consumer's properties on it. */
  const read = new Map<
    string,
    { readonly element: HTMLElement; readonly names: ReadonlySet<string> }
  >();
  /** By element: StrictMode detaches one and attaches it again. */
  const yieldedOn = new WeakMap<HTMLElement, Style>();
  /** What `style()` last returned, by target, to tell the consumer's apart. */
  const returned = new Map<string, Style>();
  let isStarted = false;
  ctx.effect(() => {
    isStarted = true;
    return () => {
      isStarted = false;
    };
  });

  /** A value as an element's style serializes it (`0` is `0px`). */
  const serialized = (element: HTMLElement, name: string, value: string) => {
    const probe = element.ownerDocument.createElement('div').style;
    probe.setProperty(name, value);
    return probe.getPropertyValue(name);
  };

  return {
    style(target, computed) {
      const names = read.get(target)?.names;
      if (!names && isStarted) return undefined;
      const result: Record<string, string> = {};
      for (const [name, value] of Object.entries(computed)) {
        if (!names?.has(name)) result[name] = value;
      }
      returned.set(target, result);
      return result;
    },
    yielded(target) {
      const element = read.get(target)?.element;
      return element && yieldedOn.get(element);
    },
    attach(target, element) {
      if (read.get(target)?.element === element) return;
      const last = returned.get(target) ?? {};
      const names = new Set<string>();
      let yielded = yieldedOn.get(element);
      const { style } = element;
      // Longhands: a shorthand the consumer wrote (`flex`) is listed by
      // the longhands it sets.
      for (let index = 0; index < style.length; index++) {
        const name = style.item(index);
        const own = last[name];
        if (
          own === undefined ||
          serialized(element, name, own) !== style.getPropertyValue(name)
        ) {
          names.add(name);
          if (own !== undefined) yielded = { ...yielded, [name]: own };
        }
      }
      if (yielded) yieldedOn.set(element, yielded);
      read.set(target, { element, names });
      onChange(target);
    },
    detach(target, element) {
      if (read.get(target)?.element !== element) return;
      read.delete(target);
      onChange(target);
    },
  };
}
