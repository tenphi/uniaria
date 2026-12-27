/**
 * What a search field over a list does besides matching: the delay before a
 * load shows (#126), the count of matches a screen reader hears, and the
 * presses that keep focus in the field. Autocomplete and CommandList share
 * them.
 */

import {
  announce,
  changeOf,
  clearAnnouncer,
  partEffect,
  partElement,
} from '../../dom';
import type { InteractionContext } from '../../dom';
import { followForm } from '../../dom/control-form';
import { resetAsked } from '../../dom/reset-asked';
import type { Bindable } from '../../runtime';

/** Elements in the list or the popup that keep their own press. */
export const CONTROLS =
  'input, textarea, select, button, a[href], [tabindex], [contenteditable]';

/**
 * Milliseconds a load runs before `data-loading` shows, so a fast answer
 * shows no flicker: UI Kit's `loadingDelay` (#126).
 */
export const DEFAULT_LOADING_DELAY = 1000;

/** Elements in the wrapper that keep their own press, as in TextField. */
const WRAPPER_CONTROLS = `${CONTROLS}, label`;

export const defaultOptionCount = (count: number): string =>
  count === 1 ? '1 option available' : `${count} options available`;

interface LoadingProps {
  isLoading(): boolean;
  loadingDelay(): number;
}

/** Whether a load has run long enough to show. */
export function createLoadingDelay(
  ctx: InteractionContext,
  props: LoadingProps,
): () => boolean {
  // Loading (#126): `data-loading` waits for `loadingDelay` and ends with
  // the load, so a fast answer shows no flicker.
  const isLoadingShown = ctx.state(false);
  let loadingTimer: ReturnType<typeof setTimeout> | undefined;
  const followLoading = (isLoading: boolean) => {
    clearTimeout(loadingTimer);
    if (!isLoading) {
      isLoadingShown.set(false);
      return;
    }
    loadingTimer = setTimeout(
      () => {
        isLoadingShown.set(true);
      },
      Math.max(0, props.loadingDelay()),
    );
  };
  ctx.effect(() => {
    followLoading(props.isLoading());
    return () => clearTimeout(loadingTimer);
  });
  ctx.watch(() => props.isLoading(), followLoading);
  return isLoadingShown.get;
}

/** A count nobody should hear, and one that waits for a load to end. */
export const NO_COUNT = -1;
export const LOADING_COUNT = -2;

/** How long a screen reader needs to say what was typed (React Aria's). */
export const TYPING_DELAY = 500;

/**
 * Whether `aria-activedescendant` waits (The highlight while typing), so a
 * screen reader finishes what it is saying before it hears the highlight.
 * `hold()` keeps it back for `delay`, or until `release()` without one.
 */
export function createDescendantHold(
  ctx: InteractionContext,
  isHeldFirst: boolean,
) {
  const isHeld = ctx.state(isHeldFirst);
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Bumped by every call, so one that a later call overtook starts nothing.
  let turn = 0;
  const stop = () => {
    clearTimeout(timer);
    return ++turn;
  };
  const release = () => {
    stop();
    isHeld.set(false);
  };
  return {
    isHeld: isHeld.get,
    release,
    hold(delay?: number) {
      const current = stop();
      isHeld.set(true);
      if (delay === undefined) return;
      // From when the change shows: writing a long list to a slow page
      // takes time, which a screen reader would lose.
      ctx.afterFlush(() => {
        if (current === turn) timer = setTimeout(release, delay);
      });
    },
  };
}

/**
 * Says how many options match, politely (Live announcements). `count` is
 * their number, `NO_COUNT` or `LOADING_COUNT`; `isSaid` says whether a count
 * is said, from the one before it: asked as it would be, so a list that opens
 * just before focus arrives is counted. `sayAgain()` says it though it is the
 * same, for another list.
 */
export function createCountAnnouncement(
  ctx: InteractionContext,
  count: () => number,
  announcement: () => (count: number) => string,
  isSaid: (previous: number) => boolean,
): { sayAgain(): void } {
  // While loading it waits (`LOADING_COUNT`), and once the load ends it is
  // said even unchanged, since it answers what was typed (#126). It is
  // said a task later, and a newer value, loading included, replaces it:
  // React and Vue pass the `isLoading` that typing starts in a render
  // after the input event, which has already opened the list, so the
  // count would be the old items'.
  let countTimer: ReturnType<typeof setTimeout> | undefined;
  ctx.effect(() => () => clearTimeout(countTimer));
  const say = (count: number, previous: number) => {
    clearTimeout(countTimer);
    const document = partElement(ctx, 'input')?.ownerDocument;
    if (count < 0 || !document) return;
    countTimer = setTimeout(() => {
      // Asked only now, never at the change: focus itself can open the list
      // (`popupTrigger: 'focus'`), and an app may open it, then focus the
      // input. At the change, focus isn't in the field yet.
      if (!isSaid(previous)) return;
      clearAnnouncer('polite', document);
      announce(announcement()(count), {
        politeness: 'polite',
        document,
      });
    });
  };
  ctx.watch(count, say);
  return { sayAgain: () => say(count(), 0) };
}

/**
 * Presses that keep focus in the field, or bring it there. Inline, unless
 * `isPopup()`, a mouse or pen press in the list moves focus to the field.
 * `controls` matches what keeps its own press there.
 */
export function createFocusKeeper(
  ctx: InteractionContext,
  isDisabled: () => boolean,
  isPopup: () => boolean,
  controls = CONTROLS,
) {
  let isFocusingFromPress = false;
  /** Focuses the input without scrolling, unless it has focus. */
  const focusInput = () => {
    const input = partElement(ctx, 'input');
    if (!input || input.ownerDocument.activeElement === input) return;
    isFocusingFromPress = true;
    try {
      input.focus({ preventScroll: true });
    } finally {
      isFocusingFromPress = false;
    }
  };

  // The wrapper draws the box around the input, as TextField's: a press
  // on it outside any control focuses the input (#192).
  const onWrapperMouseDown = (mouseEvent: MouseEvent) => {
    const wrapper = partElement(ctx, 'wrapper');
    if (!wrapper || mouseEvent.button !== 0 || isDisabled()) return;
    const control = (mouseEvent.target as Element | null)?.closest(
      WRAPPER_CONTROLS,
    );
    if (control && wrapper.contains(control)) return;
    mouseEvent.preventDefault();
    focusInput();
  };

  /**
   * A press in the popup, or inline in the list, the scroller or the
   * empty part, outside a control of its own, keeps focus where it is:
   * those parts count as no control, though the list and the scroller
   * carry a `tabindex`. Inline, a mouse or pen press then moves focus to
   * the input; a touch doesn't, so no virtual keyboard opens (Focus).
   */
  let pressType = 'mouse';
  const onPointerDown = (pointerEvent: PointerEvent) => {
    pressType = pointerEvent.pointerType;
  };
  // A press reaches each of these parts on its path; the innermost acts.
  const handled = new WeakSet<Event>();
  const onMouseDown = (mouseEvent: MouseEvent) => {
    if (handled.has(mouseEvent) || mouseEvent.button !== 0) return;
    handled.add(mouseEvent);
    const target = mouseEvent.target as Element | null;
    if (!target) return;
    // The parts themselves: React and custom elements listen from the
    // root, so `currentTarget` isn't one, and a focusable element around
    // them (a dialog) is no control of theirs.
    const parts = ['list', 'scroller', isPopup() ? 'popup' : 'empty'].map(
      (name) => partElement(ctx, name),
    );
    const control = target.closest<HTMLElement>(controls);
    if (
      control &&
      !parts.includes(control) &&
      parts.some((part) => part?.contains(control))
    ) {
      return;
    }
    mouseEvent.preventDefault();
    if (!isPopup() && pressType !== 'touch' && !isDisabled()) {
      focusInput();
    }
  };

  return {
    focusInput,
    isFocusingFromPress: () => isFocusingFromPress,
    onWrapperMouseDown,
    /** For the list, the scroller and the empty part, or the popup. */
    pressHandlers: { pointerdown: onPointerDown, mousedown: onMouseDown },
  };
}

/**
 * A form reset puts the text back to its default, or, controlled without
 * one, asks for the text it mounted with, as TextInput's does. `noteAsked` is
 * TextInput's. `onReset` runs first, in the same batch.
 */
export function createTextReset(
  ctx: InteractionContext,
  inputValue: Bindable<string>,
  noteAsked: (text: string) => void,
  onReset?: () => void,
): void {
  let initial: string | undefined;
  partEffect(ctx, 'input', (element) => {
    initial ??= inputValue.get();
    return followForm(element, {
      reset: (resetEvent) =>
        ctx.batch(() => {
          onReset?.();
          resetAsked(
            inputValue,
            { fallback: initial, change: changeOf('reset', resetEvent) },
            noteAsked,
          );
        }),
    });
  });
}
