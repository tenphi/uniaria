/**
 * What the browser puts back in a native control after Back, when that comes
 * after the component started (#583).
 *
 * A page that isn't in the back/forward cache is loaded again. Chromium then
 * restores the values of its form controls in a task between `load` and
 * `pageshow`, with no `input` or `change` event (measured), long after a
 * module script started the page's components. The form would then send a
 * value that the component neither shows nor holds.
 *
 * So a component that starts before the page has loaded reads its control
 * once more, on the first `pageshow`, as it read it when it started
 * (`edited.ts`, #518). One that starts later adds no listener.
 */

import type { InteractionContext } from './types';
import { elementEffect } from './types';

export interface RestoredOptions<Held> {
  /** What the native control holds: plain data, compared as JSON. */
  held(): Held;
  /** The component's value, plain data too: a change since the start wins. */
  value(): unknown;
  /** Takes what the control held as the person's change, with no event. */
  take(held: Held): void;
  /** Writes the component's value to the control again. */
  write(): void;
}

/** Whether `pageshow` is still to come for the page. */
function isPageLoading(view: Window): boolean {
  if (view.document.readyState !== 'complete') return true;
  // `complete` comes before `load`, and a `load` listener may start the
  // component: the browser restores its values after that.
  const [navigation] = view.performance.getEntriesByType(
    'navigation',
  ) as PerformanceNavigationTiming[];
  return navigation?.loadEventEnd === 0;
}

/** Reads its control, and returns what settles it when it must. */
type Reader = () => (() => void) | undefined;

const KEY = Symbol.for('@uniaria/restored');

/**
 * Runs `reader` once the browser has put its values back. Every control is
 * read before the first one settles: one field's change makes its form, or
 * its group, write the others again, over what the browser had put back.
 * The readers sit on the window, so copies of UniAria share them; capture
 * listeners don't do, since Chromium runs a window's `pageshow` listeners in
 * the order they were added (measured).
 */
function onRestored(view: Window, reader: Reader): () => void {
  const holder = view as Window & { [KEY]?: Set<Reader> };
  let readers = holder[KEY];
  if (!readers) {
    const all = (readers = holder[KEY] = new Set<Reader>());
    view.addEventListener(
      'pageshow',
      () => {
        delete holder[KEY];
        for (const settle of [...all].map((read) => read())) {
          try {
            settle?.();
          } catch (error) {
            // The consumer's callback threw: the other controls go on.
            setTimeout(() => {
              throw error;
            });
          }
        }
      },
      { once: true },
    );
  }
  readers.add(reader);
  return () => readers.delete(reader);
}

/**
 * Follows the control `element()` returns through the end of the page's
 * loading. What it holds then, when the component didn't write it, is the
 * browser's: the component takes it, unless its value changed meanwhile.
 */
export function followRestored<Held>(
  ctx: InteractionContext,
  element: () => HTMLElement | null,
  { held, value, take, write }: RestoredOptions<Held>,
): void {
  elementEffect(ctx, element, (control) => {
    const view = control.ownerDocument.defaultView;
    if (!view || !isPageLoading(view)) return;
    let written: string | undefined;
    let before: string | undefined;
    // Once the binder has written the value.
    ctx.afterFlush(() => {
      written = JSON.stringify(held());
      before = JSON.stringify(value());
    });
    return onRestored(view, () => {
      const now = held();
      if (written === undefined || JSON.stringify(now) === written) return;
      const hasChanged = JSON.stringify(value()) !== before;
      return () => ctx.batch(hasChanged ? write : () => take(now));
    });
  });
}
