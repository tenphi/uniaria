/**
 * Interactions made when a person first reaches the component (#457). A page
 * has far more buttons than anyone presses, and a press, its keys, hover and
 * focus are most of what one costs, so Button makes them as the first event
 * comes: until then its handlers are only names (`lazyHandlers`).
 *
 * An interaction may start at any time: `ctx.effect()` and `ctx.watch()` of a
 * started instance run from then on, and `ctx.state()` works everywhere. What
 * must happen before the first event is the definition's, in one
 * `partEffect()`: making the element pressable, starting the input tracker,
 * and making the interactions at once on an element that already has focus.
 */

import { isDevelopmentMode } from '#dev';
import { handlersOf } from '../runtime/record';
import type { DomHandlers, InteractionContext } from './types';

export interface Lazy<T> {
  /** The value, made now if it wasn't. */
  get(): T;
  /** The value if it was made. */
  made(): T | undefined;
}

/** A value made once, when someone first needs it. */
export function lazy<T extends object>(make: () => T): Lazy<T> {
  let value: T | undefined;
  return { get: () => (value ??= make()), made: () => value };
}

/**
 * Handlers for these event types that are read from `read()` as an event
 * comes. Call it once, at module scope: every instance shares the names.
 * `types` lists every type the handlers have; development throws for one
 * left out, which nothing would listen for.
 */
export function lazyHandlers(
  types: readonly (keyof HTMLElementEventMap)[],
): (ctx: InteractionContext, read: () => DomHandlers) => DomHandlers {
  const handlers = handlersOf(types);
  return (ctx, read) => {
    const checked = () => {
      const made = read();
      const missing = (
        Object.keys(made) as (keyof HTMLElementEventMap)[]
      ).filter((type) => !types.includes(type));
      if (missing.length > 0) {
        throw new Error(
          `[uniaria] lazyHandlers() doesn't list "${missing.join('", "')}".`,
        );
      }
      return made;
    };
    return handlers(isDevelopmentMode ? checked : read, ctx.batch);
  };
}
