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
 * all the definition ever returned for the target is the consumer's: markup
 * a custom element found, or what React or Vue rendered after the part props.
 * An old value of the definition's is still its own (#601): a child may render
 * the props its owner gave it before the last changes, and a page may put
 * saved markup back. The consumer's are left out of the part props from then on, so the
 * binder never writes or removes them.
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

import type { PartProps } from '../runtime';
import type { InteractionContext } from './types';
import { partEffect, partElement } from './types';

type Values = Readonly<Record<string, string>>;

/** Every value a target was given, by name. */
type Given = ReadonlyMap<string, ReadonlySet<string>>;

/** How to read an element's own values, and tell the consumer's apart. */
interface Reader {
  /** `name` as `own()` compares it: a shorthand by its longhands. */
  parts(element: HTMLElement, name: string, value: string): Values;
  /** The consumer's names on `element`: what holds none of `given`. */
  own(element: HTMLElement, given: Given): ReadonlySet<string>;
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
  parts(element, name, value) {
    const probe = probeOf(element);
    probe.setProperty(name, value);
    return Object.fromEntries(
      Array.from(probe, (each) => [each, probe.getPropertyValue(each)]),
    );
  },
  own({ style }, given) {
    const names = new Set<string>();
    for (let index = 0; index < style.length; index++) {
      const name = style.item(index);
      const value = style.getPropertyValue(name);
      // Empty for a shorthand with a `var()`, which only the consumer writes.
      if (value === '' || !given.get(name)?.has(value)) {
        names.add(name);
      }
    }
    // A basis of theirs with no growth is a box of a fixed size, so all of
    // `flex` is theirs: ours has a growth of 0 too before a size in pixels is
    // known, and while a panel is collapsed.
    if (names.has('flex-basis') && style.flexGrow === '0') {
      names.add('flex-grow').add('flex-shrink');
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
  parts: (_element, name, value) => ({ [name]: value }),
  own: (element, given) =>
    new Set(
      watched.filter((name) => {
        const value = element.getAttribute(name);
        return value !== null && !given.get(name)?.has(value);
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
  /**
   * The part's `yieldedStyle`: what the element was rendered with and is the
   * consumer's now, or all the last values until the element is read. Call it
   * after `values()`.
   */
  yielded(target: string): Values | undefined;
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
    {
      readonly element: HTMLElement;
      readonly names: ReadonlySet<string>;
      readonly yielded: Values | undefined;
    }
  >();
  /**
   * What each target was last rendered with, yielded or not, to tell the
   * consumer's apart. It stays as it is while no element is read: what is
   * rendered then is this, not what the values have become.
   */
  const returned = new Map<string, Values>();
  /**
   * Every value each target was given, for good: markup may bring any of them
   * back. A drag adds one per pixel, so each is taken apart once, by the next
   * element that is read, and until then it is in `fresh`.
   */
  const given = new Map<string, Map<string, Set<string>>>();
  const fresh = new Map<string, Map<string, Set<string>>>();
  const add = (
    to: Map<string, Map<string, Set<string>>>,
    target: string,
    values: Values,
  ) => {
    let byName = to.get(target);
    if (!byName) to.set(target, (byName = new Map()));
    for (const [name, value] of Object.entries(values)) {
      const known = byName.get(name);
      if (known) known.add(value);
      else byName.set(name, new Set([value]));
    }
  };
  const remember = (target: string, values: Values) => {
    returned.set(target, values);
    add(fresh, target, values);
  };

  // For good: a stopped instance (StrictMode, a hidden tree) that renders
  // still has elements it rendered before.
  let hasStarted = false;
  ctx.effect(() => {
    hasStarted = true;
  });

  return {
    values(target, computed) {
      const held = read.get(target);
      if (!held && hasStarted) {
        if (!returned.has(target)) remember(target, computed);
        return undefined;
      }
      const result: Record<string, string> = {};
      for (const [name, value] of Object.entries(computed)) {
        if (held && reader.isOwn(held.element, held.names, name, value)) {
          continue;
        }
        result[name] = value;
      }
      remember(target, { ...held?.yielded, ...result });
      return result;
    },
    yielded(target) {
      const held = read.get(target);
      if (held) return held.yielded;
      return hasStarted ? returned.get(target) : undefined;
    },
    attach(target, element) {
      if (read.get(target)?.element === element) return;
      const last = returned.get(target) ?? {};
      for (const [name, values] of fresh.get(target) ?? []) {
        for (const value of values) {
          add(given, target, reader.parts(element, name, value));
        }
      }
      fresh.delete(target);
      const names = reader.own(element, given.get(target) ?? new Map());
      let yielded: Values | undefined;
      for (const [name, value] of Object.entries(last)) {
        if (reader.isOwn(element, names, name, value)) {
          yielded = { ...yielded, [name]: value };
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

/** Inline styles that yield, for any number of targets. */
export const createInlineStyles = (
  ctx: InteractionContext,
  onChange: (target: string) => void,
): Yielding => createYielding(ctx, onChange, STYLES);

/** What a named part takes from `createYieldingPart()`. */
export interface YieldingPart {
  /** `computed` minus the attributes the consumer wrote. */
  attrs(computed: Values): Values;
  /**
   * The part's `style`, `computed` minus the properties the consumer set
   * inline, and its `yieldedStyle`.
   */
  styles(computed: Values): Pick<PartProps, 'style' | 'yieldedStyle'>;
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
    styles: (computed) => {
      version.get();
      const style = readers[1].values(part, computed);
      return { style, yieldedStyle: readers[1].yielded(part) };
    },
  };
}
