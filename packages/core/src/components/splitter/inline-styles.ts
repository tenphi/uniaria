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
 * `style` from then on, so the binder never writes or removes them.
 *
 * What React and Vue rendered has to stay in their style, or they clear it,
 * and what overlaps it (#589). So the part's `yieldedStyle` has it:
 *
 * - Read: the consumer's properties this element was rendered with, each with
 *   the value it had. They belong to the element, so another one starts anew.
 * - Not read yet, once started: the target's last whole style. The element is
 *   rendered with it under the consumer's, as at the first mount, and
 *   compared with it as it is read.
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
   * The part's `yieldedStyle`: what the element was rendered with and is the
   * consumer's now, or the whole last style until the element is read. Call
   * it after `style()`.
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
    {
      readonly element: HTMLElement;
      readonly names: ReadonlySet<string>;
      readonly yielded: Style | undefined;
    }
  >();
  /**
   * What each target was last rendered with, yielded or not, to tell the
   * consumer's apart. It stays as it is while no element is read: what is
   * rendered then is this, not what the layout has become.
   */
  const returned = new Map<string, Style>();
  // For good: a stopped instance (StrictMode, a hidden tree) that renders
  // still has elements it rendered before.
  let hasStarted = false;
  ctx.effect(() => {
    hasStarted = true;
  });

  /** A value as an element's style serializes it (`0` is `0px`). */
  const serialized = (element: HTMLElement, name: string, value: string) => {
    const probe = element.ownerDocument.createElement('div').style;
    probe.setProperty(name, value);
    return probe.getPropertyValue(name);
  };

  return {
    style(target, computed) {
      const at = read.get(target);
      if (!at && hasStarted) {
        if (!returned.has(target)) returned.set(target, computed);
        return undefined;
      }
      const result: Record<string, string> = {};
      for (const [name, value] of Object.entries(computed)) {
        if (!at?.names.has(name)) result[name] = value;
      }
      returned.set(target, { ...at?.yielded, ...result });
      return result;
    },
    yielded(target) {
      const at = read.get(target);
      if (at) return at.yielded;
      return hasStarted ? returned.get(target) : undefined;
    },
    attach(target, element) {
      if (read.get(target)?.element === element) return;
      const last = returned.get(target) ?? {};
      const names = new Set<string>();
      let yielded: Style | undefined;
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
      read.set(target, { element, names, yielded });
      onChange(target);
    },
    detach(target, element) {
      if (read.get(target)?.element !== element) return;
      read.delete(target);
      onChange(target);
    },
  };
}
