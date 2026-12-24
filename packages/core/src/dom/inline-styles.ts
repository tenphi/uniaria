/**
 * Styles and attributes a definition writes that yield to the consumer's
 * (root AGENTS.md: UniAria's inline rules yield to an inline value the
 * consumer set). They go through the part props, so the binder writes them
 * after every flush and React and Vue render them on the server, minus each
 * one the consumer set on that element: Splitter's layout, and the layout and
 * hints of OneTimeCodeField's input.
 *
 * Whose value an element holds is read as it reaches the definition,
 * before the binder writes to it: an instance's item and part effects run
 * in `start()`, before the binder starts, and a part attached later gets
 * nothing from the definition until it is read. A value that differs from
 * the one the definition last returned for the element is the consumer's:
 * markup a custom element found, or what React or Vue rendered after the part
 * props. The consumer's are left out of the part props from then on, so the
 * binder never writes or removes them.
 */

import type { InteractionContext } from './types';
import { partEffect, partElement } from './types';

type Values = Readonly<Record<string, string>>;

/** How to read an element's own values, and tell the consumer's apart. */
interface Reader {
  /** The consumer's names on `element`, where `last` was returned for it. */
  own(element: HTMLElement, last: Values): ReadonlySet<string>;
  /** Whether the consumer's `names` hold what `name` sets. */
  isOwn(
    element: HTMLElement,
    names: ReadonlySet<string>,
    name: string,
    value: string,
  ): boolean;
}

const probeOf = (element: HTMLElement) =>
  element.ownerDocument.createElement('div').style;

/**
 * Styles by their longhands, which an element lists for a shorthand too: the
 * consumer's `padding` or `padding-left` both take the definition's `padding`.
 */
const STYLES: Reader = {
  own({ style, ownerDocument }, last) {
    const probe = ownerDocument.createElement('div').style;
    for (const [name, value] of Object.entries(last)) {
      probe.setProperty(name, value);
    }
    const names = new Set<string>();
    for (let index = 0; index < style.length; index++) {
      const name = style.item(index);
      const value = style.getPropertyValue(name);
      // Empty for a shorthand with a `var()`, which only the consumer writes.
      if (value === '' || probe.getPropertyValue(name) !== value) {
        names.add(name);
      }
    }
    return names;
  },
  isOwn(element, names, name, value) {
    if (names.size === 0) return false;
    if (names.has(name)) return true;
    const probe = probeOf(element);
    probe.setProperty(name, value);
    for (let index = 0; index < probe.length; index++) {
      if (names.has(probe.item(index))) return true;
    }
    return false;
  },
};

const attributes = (watched: readonly string[]): Reader => ({
  own: (element, last) =>
    new Set(
      watched.filter((name) => {
        const value = element.getAttribute(name);
        return value !== null && value !== last[name];
      }),
    ),
  isOwn: (_element, names, name) => names.has(name),
});

export interface Yielding {
  /**
   * The values for `target` (`root`, `panel:files`): `computed` minus the
   * consumer's, or `undefined` while a started instance hasn't read its
   * element yet.
   */
  values(target: string, computed: Values): Values | undefined;
  /** Reads an element's own values as it becomes the target's. */
  attach(target: string, element: HTMLElement): void;
  /** Forgets an element that stopped being the target's. */
  detach(target: string, element: HTMLElement): void;
}

function createYielding(
  ctx: InteractionContext,
  onChange: (target: string) => void,
  reader: Reader,
): Yielding {
  /** Each target's element, and the consumer's names on it. */
  const read = new Map<
    string,
    { readonly element: HTMLElement; readonly names: ReadonlySet<string> }
  >();
  /** What `values()` last returned, by target, to tell the consumer's apart. */
  const returned = new Map<string, Values>();
  let isStarted = false;
  ctx.effect(() => {
    isStarted = true;
    return () => {
      isStarted = false;
    };
  });

  return {
    values(target, computed) {
      const held = read.get(target);
      if (!held && isStarted) return undefined;
      const result: Record<string, string> = {};
      for (const [name, value] of Object.entries(computed)) {
        if (held && reader.isOwn(held.element, held.names, name, value)) {
          continue;
        }
        result[name] = value;
      }
      returned.set(target, result);
      return result;
    },
    attach(target, element) {
      if (read.get(target)?.element === element) return;
      const names = reader.own(element, returned.get(target) ?? {});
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

/** Inline styles that yield, for any number of targets. */
export const createInlineStyles = (
  ctx: InteractionContext,
  onChange: (target: string) => void,
): Yielding => createYielding(ctx, onChange, STYLES);

/** What a named part takes from `createYieldingPart()`. */
export interface YieldingPart {
  /** `computed` minus the attributes the consumer wrote. */
  attrs(computed: Values): Values;
  /** `computed` minus the properties the consumer set inline. */
  style(computed: Values): Values | undefined;
}

/**
 * Attributes (those in `watched`) and inline styles of one named part that
 * yield. The part is read as the instance starts and as another element takes
 * its place.
 */
export function createYieldingPart(
  ctx: InteractionContext,
  part: string,
  watched: readonly string[],
): YieldingPart {
  // Bumped when the element's own values have been read: a change re-runs
  // `connect()`.
  const version = ctx.state(0);
  const onChange = () => version.set(version.get() + 1);
  const readers = [
    createYielding(ctx, onChange, attributes(watched)),
    createYielding(ctx, onChange, STYLES),
  ] as const;
  const attach = (element: HTMLElement) => {
    for (const each of readers) each.attach(part, element);
  };
  ctx.effect(() => {
    const element = partElement(ctx, part);
    if (element) attach(element);
  });
  partEffect(ctx, part, (element) => {
    attach(element);
    return () => {
      for (const each of readers) each.detach(part, element);
    };
  });
  return {
    attrs: (computed) =>
      (version.get(), readers[0].values(part, computed)) ?? {},
    style: (computed) => (version.get(), readers[1].values(part, computed)),
  };
}
