/**
 * The box a text field draws around its input (TextField spec, Anatomy): a
 * press on it outside any control focuses the input.
 */

import { partElement } from '../../dom';
import type { InteractionContext } from '../../dom';

/** Elements inside the wrapper that keep their own press. */
const CONTROLS =
  'a[href], button, input, select, textarea, label, [contenteditable], [tabindex]';

/** The wrapper's `mousedown`. */
export const focusFromWrapper =
  (ctx: InteractionContext, isDisabled: () => boolean) =>
  (event: MouseEvent): void => {
    const input = partElement(ctx, 'input');
    const wrapper = partElement(ctx, 'wrapper');
    const target = event.target as Element;
    // A target no longer in the document (a button that removed itself) is
    // left alone, as in UI SDK.
    if (
      !input ||
      !wrapper ||
      event.button !== 0 ||
      !target.isConnected ||
      isDisabled()
    ) {
      return;
    }
    const control = target.closest(CONTROLS);
    if (control && wrapper.contains(control)) return;
    event.preventDefault();
    input.focus();
  };
