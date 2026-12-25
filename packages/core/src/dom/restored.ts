/**
 * What the browser puts back in a native control after Back, when that comes
 * after the component started (#583).
 *
 * Chromium loads a page that isn't in the back/forward cache again, and
 * restores the values of its form controls a few milliseconds after
 * `DOMContentLoaded`, with no `input` or `change` event. A module script has
 * started the page's components by then. The form would send a value that the
 * component neither shows nor holds, and the component's next write would
 * erase it.
 *
 * So a component that starts before that reads its control once more, two
 * nested timeouts after `DOMContentLoaded`: one, or a frame, is too early
 * (measured, #585). It takes what it finds as it did when it started
 * (`edited.ts`, #518). Only a page that somebody came back to has anything to
 * restore, so in any other nothing listens and nothing waits.
 *
 * What a person changed before the components started and what the browser puts
 * back later are asked for in one line (`askInTurn()`), so an owner that
 * renders its answer gets the time for it before the next field asks (#595).
 */

import type { InteractionContext } from './types';
import { elementEffect, partElement } from './types';

export interface RestoredOptions<Held> {
  /** What the native control holds: plain data, compared as JSON. */
  held(): Held;
  /**
   * What the component writes to it, as plain data too: a change after
   * `DOMContentLoaded` wins over what the control held.
   */
  value(): unknown;
  /** Whether an owner answers a change, which can take a render. */
  isControlled(): boolean;
  /**
   * Takes what the control held as the person's change, with no event.
   * Returns whether it asked for one, so an owner may have to answer.
   */
  take(held: Held): boolean;
  /** Writes the component's value to the control again. */
  write(): void;
  /** Whether a person's `input` or `change` there is one of this value. */
  owns?(control: Element): boolean;
}

interface Follower {
  /** Remembers what the control and the component hold now. */
  note(): void;
  /** Reads the control, and asks for what it holds when it has to. */
  read(): void;
}

/**
 * One field's turn to ask, unless its control is among those a person
 * `touched` meanwhile. Returns what tells whether an owner still has to
 * answer, if one has.
 */
type Turn = (touched: ReadonlySet<Element>) => (() => boolean) | undefined;

/** A window's state: shared by copies of UniAria. */
interface Shared {
  /** The controls to read; none is added once they have been read. */
  followers?: Set<Follower> | null;
  /** The fields whose turn hasn't come. */
  readonly line: Turn[];
  /** Whether an owner has to answer. */
  isWaiting: boolean;
  /** While what the browser put back is being taken. */
  isRestoring: boolean;
}

/**
 * How long an owner has to answer a change, in ms. React rendered later than
 * two nested timeouts in 1 of 600 Backs at a sixth of the speed (#585). One
 * that refuses never answers.
 */
const ANSWER_TIME = 100;

const KEY = Symbol.for('@uniaria/restored');
type Holder = Window & { [KEY]?: Shared };

const sharedOf = (view: Window): Shared =>
  ((view as Holder)[KEY] ??= {
    line: [],
    isWaiting: false,
    isRestoring: false,
  });

/** Runs one field's part: a consumer's error leaves the others alone. */
function attempt<T>(run: () => T): T | undefined {
  try {
    return run();
  } catch (error) {
    setTimeout(() => {
      throw error;
    });
    return undefined;
  }
}

const afterTwoTimeouts = (run: () => void) => setTimeout(() => setTimeout(run));

/**
 * Lets the fields in line ask. One whose owner has to answer gets the time for
 * a render before the next one asks: fields of one React state object would
 * each write over the last one's change.
 */
function runLine(view: Window): void {
  const shared = sharedOf(view);
  if (shared.isWaiting) return;
  const touched = new Set<Element>();
  // An event tells a person's change from one the page's own code made.
  const onChange = (event: Event) => {
    const [target] = event.composedPath();
    if (target) touched.add(target as Element);
  };
  const listen = (method: 'addEventListener' | 'removeEventListener') => {
    for (const type of ['input', 'change']) view[method](type, onChange, true);
  };
  const next = () => {
    while (shared.line.length > 0) {
      const turn = shared.line.shift()!;
      const isAsking = attempt(() => turn(touched));
      if (!isAsking) continue;
      if (!shared.isWaiting) listen('addEventListener');
      shared.isWaiting = true;
      // Not by the clock, which a test may have stopped.
      let isLate = false;
      setTimeout(() => {
        isLate = true;
      }, ANSWER_TIME);
      const look = () =>
        !isLate && attempt(isAsking) ? afterTwoTimeouts(look) : next();
      afterTwoTimeouts(look);
      return;
    }
    if (!shared.isWaiting) return;
    shared.isWaiting = false;
    listen('removeEventListener');
  };
  next();
}

/** The window's followers, while the browser may still restore its values. */
function followersOf(view: Window): Set<Follower> | null {
  const shared = sharedOf(view);
  if (shared.followers !== undefined) return shared.followers;
  shared.followers = null;
  // A window without a layout (jsdom) has no such method.
  const [navigation] = (view.performance?.getEntriesByType?.('navigation') ??
    []) as PerformanceNavigationTiming[];
  if (navigation?.type !== 'back_forward' || navigation.loadEventEnd > 0) {
    return null;
  }
  const followers = (shared.followers = new Set<Follower>());
  const read = () => {
    if (!shared.followers) return;
    shared.followers = null;
    view.removeEventListener('pageshow', read);
    // All of them before the first one asks: one field's change makes its
    // form write the others again, over what the browser had put back.
    for (const each of followers) attempt(() => each.read());
    runLine(view);
  };
  view.addEventListener('pageshow', read);
  // A module script runs while the page is `interactive`, before the event.
  const { readyState } = view.document;
  if (
    readyState === 'loading' ||
    (readyState === 'interactive' &&
      navigation.domContentLoadedEventStart === 0)
  ) {
    // On the window, after the page's own listeners on the document.
    view.addEventListener(
      'DOMContentLoaded',
      () => {
        for (const each of followers) attempt(() => each.note());
        afterTwoTimeouts(read);
      },
      { once: true },
    );
  } else afterTwoTimeouts(read);
  return followers;
}

/**
 * Whether what the browser put back is being taken now: a form announces no
 * error it finds then, since several fields can have one.
 */
export const isSettlingRestored = (view: Window | null | undefined): boolean =>
  (view as Holder | null | undefined)?.[KEY]?.isRestoring ?? false;

/**
 * Follows the control `element()` returns until the browser has put its
 * values back. What it holds then, when the component didn't write it, is the
 * person's: the component takes it, unless its own value changed meanwhile.
 *
 * Returns `askInTurn(control, ask)`, for what the component finds in its control as it
 * starts: `ask` runs at once, or after the fields that wait for an owner. Like
 * `take`, it returns whether it asked for a change.
 */
export function followRestored<Held>(
  ctx: InteractionContext,
  element: () => HTMLElement | null,
  {
    held,
    value,
    isControlled,
    take,
    write,
    owns = (changed) =>
      changed === element() ||
      (partElement(ctx, 'root')?.contains(changed) ?? false),
  }: RestoredOptions<Held>,
): (control: HTMLElement, ask: () => boolean) => void {
  // Strict Mode stops and starts it at once: not gone, then.
  let isGone = false;
  ctx.effect(() => {
    isGone = false;
    return () => {
      isGone = true;
    };
  });
  const turnFor =
    (ask: () => boolean): Turn =>
    (touched) => {
      // Gone, or changed by the person, while another's owner answered.
      if (isGone) return;
      if ([...touched].some((changed) => owns(changed))) {
        ctx.batch(write);
        return;
      }
      // Now: another field's callback may have changed it.
      const before = JSON.stringify(value());
      // One that throws may have set its state before.
      let hasAsked = true;
      attempt(() =>
        ctx.batch(() => {
          hasAsked = ask();
        }),
      );
      if (!hasAsked || !isControlled()) return;
      const isAsking = () => !isGone && JSON.stringify(value()) === before;
      return isAsking() ? isAsking : undefined;
    };

  elementEffect(ctx, element, (control) => {
    const view = control.ownerDocument.defaultView;
    const followers = view && followersOf(view);
    if (!followers) return;
    let written: string | undefined;
    let before: string | undefined;
    const follower: Follower = {
      note() {
        written = JSON.stringify(held());
        before = JSON.stringify(value());
      },
      read() {
        const now = held();
        if (written === undefined || JSON.stringify(now) === written) return;
        const hasChanged = JSON.stringify(value()) !== before;
        const shared = sharedOf(view);
        shared.line.push(
          turnFor(() => {
            if (hasChanged) {
              write();
              return false;
            }
            shared.isRestoring = true;
            try {
              return take(now);
            } finally {
              shared.isRestoring = false;
            }
          }),
        );
      },
    };
    // Once the binder has written the value.
    ctx.afterFlush(() => attempt(follower.note));
    followers.add(follower);
    return () => followers.delete(follower);
  });

  return (control, ask) => {
    const view = control.ownerDocument.defaultView;
    if (!view) return;
    sharedOf(view).line.push(turnFor(ask));
    runLine(view);
  };
}
