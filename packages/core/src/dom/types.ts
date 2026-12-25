/**
 * DOM-typed versions of the runtime's neutral types, for writing definitions
 * and interactions. They are assignable to the runtime's `PartProps`.
 */

import type { Cell } from '../runtime';

/** Handlers keyed by DOM event name, each typed with its event. */
export type DomHandlers = {
  readonly [K in keyof HTMLElementEventMap]?: (
    event: HTMLElementEventMap[K],
  ) => void;
};

/**
 * Handlers for an item part, which also get the item's key. Make them once,
 * in `setup()`, for every item: an interaction's `handlers` are.
 */
export type DomItemHandlers = {
  readonly [K in keyof HTMLElementEventMap]?: (
    event: HTMLElementEventMap[K],
    key: string,
  ) => void;
};

/** Handlers that serve a part, which has no key, and an item part alike. */
export type DomSharedHandlers = {
  readonly [K in keyof HTMLElementEventMap]?: (
    event: HTMLElementEventMap[K],
    key?: string,
  ) => void;
};

export interface DomPartProps {
  readonly attrs: Readonly<Record<string, string | undefined>>;
  readonly on?: DomHandlers;
  readonly style?: Readonly<Record<string, string | undefined>>;
  /** `PartProps.yieldedStyle`. */
  readonly yieldedStyle?: Readonly<Record<string, string>>;
  readonly properties?: Readonly<
    Record<string, string | number | boolean | undefined>
  >;
}

/** An item part's props, for `connectItem()`: its handlers get the key. */
export interface DomItemPartProps extends Omit<DomPartProps, 'on'> {
  readonly on?: DomItemHandlers;
  /** The key its handlers get, when it isn't the item part's own. */
  readonly key?: string;
}

/**
 * An item's props from an interaction's `itemProps(key)`. They name their
 * item, so they work on a part without a key too: the root of a component
 * that is an item of its owner.
 */
export interface DomKeyedPartProps extends DomItemPartProps {
  readonly key: string;
}

/**
 * The part of a definition's `setup()` context that interactions use. Any
 * `SetupContext` satisfies it.
 */
export interface InteractionContext {
  state<T>(initial: T): Cell<T>;
  effect(effect: () => void | (() => void)): void;
  watch<T>(read: () => T, callback: (value: T, previous: T) => void): void;
  element(part: string): unknown;
  batch<T>(fn: () => T): T;
  afterFlush(fn: () => void): void;
}

/**
 * An interaction on item parts: it also finds an item's element, runs
 * effects per item element as each attaches, and has the items whose state
 * it changes written again. Any `SetupContext` satisfies it.
 */
export interface ItemInteractionContext extends InteractionContext {
  itemElement(part: string, key: string): unknown;
  invalidateItems(keys?: Iterable<string>): void;
  watchItems<T>(
    read: () => T,
    keys?: (value: T, previous: T) => Iterable<string>,
  ): void;
  itemEffect(
    part: string,
    effect: (key: string, element: unknown) => void | (() => void),
  ): void;
}

/** The element registered for a part, typed for the DOM. */
export function partElement(
  ctx: Pick<InteractionContext, 'element'>,
  part: string,
): HTMLElement | null {
  return (ctx.element(part) as HTMLElement | null) ?? null;
}

/**
 * Runs `effect` with the part's element while the instance is started (and
 * `isActive()` holds, when given), and again (after the previous cleanup)
 * whenever a different element is attached. A custom element connects before
 * the parser adds its children, so its parts often arrive after `start()`.
 */
export function partEffect(
  ctx: InteractionContext,
  part: string,
  effect: (element: HTMLElement) => void | (() => void),
  isActive?: () => boolean,
): void {
  elementEffect(
    ctx,
    () => (isActive && !isActive() ? null : partElement(ctx, part)),
    effect,
  );
}

/**
 * Runs `effect` with the element `read()` returns while the instance is
 * started, and again (after the previous cleanup) whenever it changes: any
 * element, such as another component's part. It runs once the store has
 * flushed (`ctx.afterFlush`), so the element already carries the state
 * attributes of the change: an overlay shown here is `data-entering` from
 * its first style. The cleanup runs at once on `stop()`.
 */
export function elementEffect(
  ctx: InteractionContext,
  read: () => HTMLElement | null,
  effect: (element: HTMLElement) => void | (() => void),
): void {
  let current: HTMLElement | null = null;
  let cleanup: (() => void) | undefined;
  let isLive = false;
  const run = (element: HTMLElement | null) => {
    if (element === current) return;
    current = element;
    const previous = cleanup;
    cleanup = undefined;
    previous?.();
    const next = element ? effect(element) : undefined;
    if (typeof next === 'function') cleanup = next;
  };
  // Read again when it runs: the element can change twice in one flush.
  const update = () =>
    ctx.afterFlush(() => {
      if (isLive) run(read());
    });
  ctx.effect(() => {
    isLive = true;
    update();
    return () => {
      isLive = false;
      run(null);
    };
  });
  ctx.watch(read, update);
}

/**
 * Has the items written again whose key, or keys, `read()` returned before
 * or returns now, whenever it changes: the hovered item, the item just
 * copied, the selected ones. Without it, state an item shows is written only
 * once something else invalidates the item.
 */
export function followItems(
  ctx: Pick<ItemInteractionContext, 'watchItems'>,
  read: () => string | null | readonly string[],
): void {
  const keysOf = (value: string | null | readonly string[]) =>
    typeof value === 'string' ? [value] : (value ?? []);
  ctx.watchItems(read, (next, previous) => {
    const now = new Set(keysOf(next));
    const before = new Set(keysOf(previous));
    // Those in one of them only: the others show the same as before.
    return [
      ...[...before].filter((key) => !now.has(key)),
      ...[...now].filter((key) => !before.has(key)),
    ];
  });
}

/**
 * Combines the handlers of several interactions on one part: for each event
 * type, every handler runs, in argument order. For item parts, merge them
 * once, in `setup()`: they serve every item.
 */
export function mergeHandlers(...maps: readonly DomHandlers[]): DomHandlers;
export function mergeHandlers(
  ...maps: readonly DomItemHandlers[]
): DomItemHandlers;
export function mergeHandlers(
  ...maps: readonly DomItemHandlers[]
): DomItemHandlers {
  // An item's handlers get its key, a part's nothing more: pass on what came.
  type Handler = (...args: unknown[]) => void;
  const merged: Record<string, Handler> = {};
  for (const map of maps) {
    for (const [type, handler] of Object.entries(map)) {
      if (!handler) continue;
      const next = handler as Handler;
      const previous = merged[type];
      merged[type] = previous
        ? (...args) => {
            previous(...args);
            next(...args);
          }
        : next;
    }
  }
  return merged;
}

/**
 * Item handlers for a single part, which has no key: they get `key`. For an
 * interaction that serves items and one part alike.
 */
export function partHandlers(handlers: DomItemHandlers, key = ''): DomHandlers {
  return Object.fromEntries(
    Object.entries(handlers).map(([type, handler]) => [
      type,
      (event: never) =>
        (handler as (event: never, key: string) => void)(event, key),
    ]),
  );
}

/** Two sets of handlers merged, the same result for the same two sets. */
const mergedPairs = new WeakMap<
  DomItemHandlers,
  WeakMap<DomItemHandlers, DomItemHandlers>
>();

function mergedPair(
  first: DomItemHandlers,
  second: DomItemHandlers,
): DomItemHandlers {
  let bySecond = mergedPairs.get(first);
  if (!bySecond) mergedPairs.set(first, (bySecond = new WeakMap()));
  let merged = bySecond.get(second);
  if (!merged) bySecond.set(second, (merged = mergeHandlers(first, second)));
  return merged;
}

/**
 * Merges the part props of several interactions and the definition's own
 * for one part: `attrs`, both styles and `properties` as spreading them in
 * argument order would, later values winning, and `on` as `mergeHandlers()`
 * does, so every handler runs, in argument order. Handlers made once stay
 * one set, however often they are merged.
 */
export function mergePartProps(
  ...parts: readonly Partial<DomPartProps>[]
): DomPartProps;
export function mergePartProps(
  ...parts: readonly (Partial<DomPartProps> | DomKeyedPartProps)[]
): DomKeyedPartProps;
export function mergePartProps(
  ...parts: readonly Partial<DomItemPartProps>[]
): DomItemPartProps;
export function mergePartProps(
  ...parts: readonly Partial<DomItemPartProps>[]
): DomItemPartProps {
  let attrs: Record<string, string | undefined> = {};
  let style: Record<string, string | undefined> | undefined;
  let yieldedStyle: Record<string, string> | undefined;
  let properties:
    Record<string, string | number | boolean | undefined> | undefined;
  let on: DomItemHandlers | undefined;
  let key: string | undefined;
  for (const part of parts) {
    if (part.attrs) attrs = { ...attrs, ...part.attrs };
    if (part.style) style = { ...style, ...part.style };
    if (part.yieldedStyle) {
      yieldedStyle = { ...yieldedStyle, ...part.yieldedStyle };
    }
    if (part.properties) properties = { ...properties, ...part.properties };
    if (part.on) {
      let next = part.on;
      if (part.key !== undefined) {
        key ??= part.key;
        // An item of two lists: each hears its own key.
        if (part.key !== key) next = partHandlers(next, part.key);
      }
      on = on ? mergedPair(on, next) : next;
    }
  }
  return {
    attrs,
    ...(on ? { on } : {}),
    ...(key === undefined ? {} : { key }),
    ...(style ? { style } : {}),
    ...(yieldedStyle ? { yieldedStyle } : {}),
    ...(properties ? { properties } : {}),
  };
}
