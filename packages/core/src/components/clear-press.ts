/**
 * What a press on a field's clear button does, shared by TextField's and
 * TagField's `clear` part: it clears, and focus ends in the input, never on
 * the button, which hides once there is nothing left to clear.
 */

import { changeOf } from '../dom';
import type { PressEvent } from '../dom';
import type { ChangeOptions } from '../runtime';

interface ClearPressOptions {
  /** Empties the field. */
  clear(change: ChangeOptions): void;
  /** Focuses the input, unless it has focus. */
  focusInput(): void;
  /**
   * Whether a touch focuses the input too (TextField), or leaves focus where
   * it was, so no virtual keyboard opens (TagField).
   */
  readonly shouldFocusOnTouch: boolean;
}

/** `onPressStart` and `onPress` for `createPress`, or a composed Button. */
export function clearPress(options: ClearPressOptions) {
  const focus = ({ pointerType }: PressEvent) => {
    if (pointerType !== 'touch' || options.shouldFocusOnTouch) {
      options.focusInput();
    }
  };
  return {
    // A pointer press focuses the input as it starts, so a phone's keyboard
    // stays open (React Aria). A key or a screen reader's click moves focus
    // there after clearing (UI SDK).
    onPressStart: (event: PressEvent) => {
      const { pointerType } = event;
      if (pointerType !== 'keyboard' && pointerType !== 'virtual') focus(event);
    },
    onPress: (event: PressEvent) => {
      options.clear(changeOf('clear', event));
      focus(event);
    },
  };
}
