/**
 * Tells a component that focus came in or left, also once it has stopped
 * (#639, #679): `onChange` of `createFocus()` and `createFocusWithin()`.
 *
 * A watcher runs only while the component does. A component that is moved or
 * removed by a handler of its own event stops within that event's batch,
 * before any watcher hears that focus left with it.
 */

import { holdsFocus } from './focusable';
import type { InteractionContext } from './types';

/**
 * Focus came in or left. `hasStopped` is true where the component stopped as
 * focus left with its element, moved or removed: report it then, and do
 * nothing else. Not called where the element still has focus as the component
 * stops, as when React unmounts it.
 */
export type FocusChangeHandler = (
  isFocused: boolean,
  hasStopped: boolean,
) => void;

/**
 * Calls `onChange` as `isFocused()` changes. Returns what to call with the
 * watched elements as the component stops.
 */
export function reportFocus(
  ctx: InteractionContext,
  isFocused: () => boolean,
  onChange: FocusChangeHandler | undefined,
): (elements: Iterable<Element>) => void {
  if (!onChange) return () => {};
  /** What `onChange` heard last. */
  let told = false;
  /** The elements watched as the component began to stop, until it has. */
  let stopping: readonly Element[] | null = null;
  const tell = (hasStopped: boolean) => {
    const isIn = isFocused();
    if (isIn === told) return;
    told = isIn;
    onChange(isIn, hasStopped);
  };
  ctx.watch(isFocused, () => tell(false));
  // One that moves as it reports something stops and starts within that batch:
  // what the stop has to tell comes after this.
  ctx.effect(() => {
    if (!stopping) told = isFocused();
  });
  // Called as a part goes, which can be the first of all of them: reports once
  // the last one is gone, and asks them together. A handler may put the element
  // back, which starts the component again.
  return (elements) => {
    if (!told || stopping) return;
    stopping = [...elements];
    ctx.afterFlush(() => {
      const watched = stopping!;
      stopping = null;
      if (!watched.some(holdsFocus)) tell(true);
    });
  };
}
