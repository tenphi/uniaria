/**
 * Attributes a part gives as a hint, such as OneTimeCodeField's `inputmode`
 * or its wrapper's `dir`, which yield to the consumer's own.
 *
 * Whose an attribute is gets read as the part's element reaches the
 * definition, before the binder writes to it: an instance's effects run in
 * `start()`, before the binder starts, and an element that comes later gets
 * none of these until it is read. A value that differs from the one last
 * given is the consumer's: markup a custom element found, or what React or
 * Vue rendered after the part props. The binder never writes or removes it.
 */

import type { InteractionContext } from './types';
import { partEffect, partElement } from './types';

type Attributes = Readonly<Record<string, string>>;

/** Returns what takes the part's attributes and leaves the consumer's out. */
export function createOwnAttributes(
  ctx: InteractionContext,
  part: string,
  watched: readonly string[],
): (computed: Attributes) => Attributes {
  // Bumped when an element has been read: a change re-runs `connect()`.
  const version = ctx.state(0);
  let held: Element | null = null;
  let theirs: ReadonlySet<string> = new Set();
  let last: Attributes = {};
  let isStarted = false;
  const read = (element: Element) => {
    if (held === element) return;
    held = element;
    theirs = new Set(
      watched.filter((name) => {
        const value = element.getAttribute(name);
        return value !== null && value !== last[name];
      }),
    );
    version.set(version.get() + 1);
  };
  ctx.effect(() => {
    isStarted = true;
    const element = partElement(ctx, part);
    if (element) read(element);
    return () => {
      isStarted = false;
    };
  });
  partEffect(ctx, part, (element) => {
    read(element);
    return () => {
      if (held !== element) return;
      held = null;
      theirs = new Set();
      version.set(version.get() + 1);
    };
  });
  return (computed) => {
    version.get();
    if (!held && isStarted) return {};
    last = Object.fromEntries(
      Object.entries(computed).filter(([name]) => !theirs.has(name)),
    );
    return last;
  };
}
