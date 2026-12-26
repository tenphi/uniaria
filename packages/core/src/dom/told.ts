/**
 * A list that the app draws from an event: the tags of a TagField, the files
 * of a FileField. A form can hold it, and a component that stops lets go of its
 * form, so it is compared with what the app was told last, not with what the
 * component held a moment ago (#678):
 *
 * - One that is moved in the page, or hidden for a while, reports nothing if
 *   the list is the same as it runs again.
 * - One that comes back to another list, as in another form, reports it.
 *   Asked a microtask after the start, since React and Vue find a form through
 *   the page only once the component runs.
 */

import type { InteractionContext } from './types';

export function reportList<T>(
  ctx: Pick<InteractionContext, 'watch' | 'effect' | 'batch'>,
  read: () => readonly T[],
  isSame: (a: readonly T[], b: readonly T[]) => boolean,
  report: (now: readonly T[], before: readonly T[]) => void,
): void {
  let told: readonly T[] | undefined;
  let isLive = false;
  const tell = () => {
    const now = read();
    const before = told ?? now;
    told = now;
    if (!isSame(now, before)) report(now, before);
  };
  ctx.effect(() => {
    isLive = true;
    if (told === undefined) tell();
    else {
      queueMicrotask(() => {
        if (isLive) ctx.batch(tell);
      });
    }
    return () => {
      isLive = false;
    };
  });
  ctx.watch(read, tell);
}
