/**
 * Waiting for the next frame on a page that may get none. A tab in the
 * background renders no frames, and WebKit on a loaded machine can hold them
 * back for a second while keys and timers go on (#538). So whatever changes
 * state, or resolves something, waits with `afterFrame()`: otherwise a closed
 * dialog stays modal, and an AI agent that works in a tab nobody looks at
 * can't reach the page behind it (#543). What only moves something on screen
 * waits for the frame itself.
 */

/** How long to wait for a frame before going on without one. */
const FRAME_WAIT = 100;

/** Calls `then` once: in the next frame, or a moment later without one. */
export function afterFrame(view: Window, then: () => void): void {
  const run = () => {
    view.cancelAnimationFrame(frame);
    view.clearTimeout(timer);
    then();
  };
  const frame = view.requestAnimationFrame(run);
  const timer = view.setTimeout(run, FRAME_WAIT);
}
