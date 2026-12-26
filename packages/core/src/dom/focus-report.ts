/**
 * Tells a component that focus came in or left, also once it has stopped
 * (#639, #679): `onChange` of `createFocus()` and `createFocusWithin()`.
 *
 * A watcher runs only while the component does. A component that is moved or
 * removed by a handler of its own event stops within that event's batch,
 * before any watcher hears that focus left with it.
 */

import { focusedElementIn, holdsFocus } from './focusable';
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
  /** What `onChange` heard last. */
  let told = false;
  /** From when the component began to stop until it has. */
  let isStopping = false;
  /** It stopped with focus still in it, as `moveBefore()` has it. */
  let isKept = false;
  const tell = (hasStopped: boolean) => {
    if (isFocused() === told) return;
    told = !told;
    onChange?.(told, hasStopped);
  };
  ctx.watch(isFocused, () => tell(false));
  // One that moves as it reports something stops and starts within that batch:
  // what the stop has to tell comes after this.
  ctx.effect(() => {
    if (isStopping) return;
    // One that still has focus as it starts again was told so. Its parts are
    // asked a flush later.
    if (isKept) queueMicrotask(() => (told = isFocused()));
    else told = isFocused();
    isKept = false;
  });
  // Called as a part goes, which can be the first of all of them: reports once
  // the last one is gone, and asks them together. A handler may put the element
  // back, which starts the component again.
  return (elements) => {
    if (!told || isStopping) return;
    isStopping = true;
    const watched = [...elements];
    ctx.afterFlush(() => {
      isStopping = false;
      isKept = watched.some(holdsFocus);
      if (!isKept) tell(true);
    });
  };
}

/**
 * Whether a `focusout` to another element is out of date: a listener that came
 * first has given focus back. A window that loses focus leaves it with its
 * element too, and that one counts: its event names no other element.
 */
export function isFocusBack(event: FocusEvent): boolean {
  return (
    event.relatedTarget !== null &&
    event.target === focusedElementIn(event.target as Element)
  );
}

/**
 * Ends focus once it lands outside of what `isInside()` says, for a focused
 * element that left its place without a `focusout` (Firefox, WebKit). The
 * document sees focus in a shadow root on its host, so the path tells where it
 * is. Returns what stops it.
 */
export function endOnFocusElsewhere(
  ctx: Pick<InteractionContext, 'batch'>,
  document: Document,
  isInside: (node: Element) => boolean,
  end: () => void,
): () => void {
  const onFocusIn = (event: FocusEvent) => {
    const path = event.composedPath() as Element[];
    if (!path.some(isInside)) ctx.batch(end);
  };
  document.addEventListener('focusin', onFocusIn, true);
  return () => document.removeEventListener('focusin', onFocusIn, true);
}
