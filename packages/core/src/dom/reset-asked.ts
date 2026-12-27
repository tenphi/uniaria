/**
 * A form's reset asks a controlled value's owner like any other change, and the
 * answer may come late (#716). A field that keeps what is typed until its owner
 * has answered has to know of it, or the reset's answer takes away what was
 * typed right after.
 */

import type { Bindable, ResetOptions } from '../runtime';

/**
 * Resets `value`, and calls `note` with what was reported: not where nothing
 * was, nor where the owner cancelled it. An uncontrolled value, or an owner that
 * answers at once, has it already as `note` runs.
 */
export function resetAsked<T>(
  value: Bindable<T>,
  options: ResetOptions<T>,
  note: (asked: T) => void,
): void {
  let isAsked = false;
  const { change } = options;
  const next = value.reset({
    ...options,
    beforeReport(reported) {
      isAsked = true;
      options.beforeReport?.(reported);
    },
    change: {
      ...change,
      cancel() {
        isAsked = false;
        change?.cancel?.();
      },
    },
  });
  if (isAsked) note(next);
}
