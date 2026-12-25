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
  /** Reads the control; what it returns settles it, when it has to be. */
  read(): Settle | undefined;
}

/**
 * Settles one control, unless it is among those a person `touched` meanwhile.
 * Returns what tells whether an owner still has to answer, if one has.
 */
type Settle = (touched: ReadonlySet<Element>) => (() => boolean) | undefined;

/** A window's controls: shared by copies of UniAria. */
interface Restoring {
  /** The controls to read; none is added once they have been read. */
  followers: Set<Follower> | null;
  /** While what the browser put back is being taken. */
  isSettling: boolean;
}

/**
 * How long an owner has to answer a change, in ms. React rendered later than
 * two nested timeouts in 1 of 600 Backs at a sixth of the speed (#585). One
 * that refuses never answers.
 */
const ANSWER_TIME = 100;

const KEY = Symbol.for('@uniaria/restored');
type Holder = Window & { [KEY]?: Restoring };

/** Runs one follower's part: a consumer's error leaves the others alone. */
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
 * Settles in the order the controls started. An owner that answers with a
 * render gets the time for it before the next control: four fields of one
 * React state object would each write over the last one's change.
 */
function settleAll(
  view: Window,
  restoring: Restoring,
  settles: readonly Settle[],
): void {
  const queue = [...settles];
  const touched = new Set<Element>();
  // An event tells a person's change from one the page's own code made.
  const onChange = (event: Event) => {
    const [target] = event.composedPath();
    if (target) touched.add(target as Element);
  };
  const listen = (method: 'addEventListener' | 'removeEventListener') => {
    for (const type of ['input', 'change']) view[method](type, onChange, true);
  };
  let isListening = false;
  const next = () => {
    while (queue.length > 0) {
      const settle = queue.shift()!;
      restoring.isSettling = true;
      const isAsking = attempt(() => settle(touched));
      restoring.isSettling = false;
      if (!isAsking || queue.length === 0) continue;
      if (!isListening) listen('addEventListener');
      isListening = true;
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
    if (isListening) listen('removeEventListener');
  };
  next();
}

/** The window's followers, while the browser may still restore its values. */
function followersOf(view: Window): Set<Follower> | null {
  const holder = view as Holder;
  if (holder[KEY]) return holder[KEY].followers;
  // A window without a layout (jsdom) has no such method.
  const [navigation] = (view.performance?.getEntriesByType?.('navigation') ??
    []) as PerformanceNavigationTiming[];
  const restoring: Restoring = (holder[KEY] = {
    followers: null,
    isSettling: false,
  });
  if (navigation?.type !== 'back_forward' || navigation.loadEventEnd > 0) {
    return null;
  }
  const followers = (restoring.followers = new Set<Follower>());
  const read = () => {
    if (!restoring.followers) return;
    restoring.followers = null;
    view.removeEventListener('pageshow', read);
    // All of them before the first one settles: one field's change makes its
    // form write the others again, over what the browser had put back.
    settleAll(
      view,
      restoring,
      [...followers].flatMap((each) => attempt(() => each.read()) ?? []),
    );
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
  (view as Holder | null | undefined)?.[KEY]?.isSettling ?? false;

/**
 * Follows the control `element()` returns until the browser has put its
 * values back. What it holds then, when the component didn't write it, is the
 * person's: the component takes it, unless its own value changed meanwhile.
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
): void {
  elementEffect(ctx, element, (control) => {
    const view = control.ownerDocument.defaultView;
    const followers = view && followersOf(view);
    if (!followers) return;
    let written: string | undefined;
    let before: string | undefined;
    let isFollowing = true;
    const follower: Follower = {
      note() {
        written = JSON.stringify(held());
        before = JSON.stringify(value());
      },
      read() {
        const now = held();
        if (written === undefined || JSON.stringify(now) === written) return;
        const hasChanged = JSON.stringify(value()) !== before;
        return (touched) => {
          // Gone, or changed by the person, while another's owner answered.
          if (!isFollowing) return undefined;
          if (hasChanged || [...touched].some((changed) => owns(changed))) {
            ctx.batch(write);
            return undefined;
          }
          // Another field's callback may have changed it since.
          const asked = JSON.stringify(value());
          // One that throws may have set its state before.
          let hasAsked = true;
          attempt(() =>
            ctx.batch(() => {
              hasAsked = take(now);
            }),
          );
          if (!hasAsked || !isControlled()) return undefined;
          const isAsking = () =>
            isFollowing && JSON.stringify(value()) === asked;
          return isAsking() ? isAsking : undefined;
        };
      },
    };
    // Once the binder has written the value.
    ctx.afterFlush(() => attempt(follower.note));
    followers.add(follower);
    return () => {
      isFollowing = false;
      followers.delete(follower);
    };
  });
}
