/**
 * A form reset, handled once nothing can cancel it any more (#293).
 *
 * Any listener on the `reset` event's path may cancel it, the consumer's
 * on an ancestor of the form included, and React's `onReset`, which it
 * hears at the root container. So a field doesn't read `defaultPrevented`
 * at the form, where those listeners haven't run yet: its handler runs as
 * the event reaches the end of its path (the window, or the shadow root it
 * stays in), after every listener there but before the browser's own
 * reset, as before. When a listener stops the event on its way (#288), the
 * handler runs in the next task instead, after the browser's reset.
 */

/** Where the reset is heard, and which ones it handles. */
export interface FormResetOptions {
  /**
   * Hear it on its way down, for a form known only at the reset (a group
   * whose controls may name another form).
   */
  readonly capture?: boolean;
  /** Handles only the resets this accepts as they are heard. */
  readonly accepts?: (event: Event) => boolean;
}

/**
 * Calls `handler` for each reset heard on `target` that no listener
 * cancels, once the event's dispatch is over. The returned cleanup stops
 * listening and drops a reset still waiting.
 */
export function onFormReset(
  target: EventTarget,
  handler: (event: Event) => void,
  options: FormResetOptions = {},
): () => void {
  const { capture = false, accepts } = options;
  const waiting = new Set<() => void>();
  const onReset = (event: Event) => {
    if (accepts && !accepts(event)) return;
    const stop = afterDispatch(event, () => {
      waiting.delete(stop);
      if (!event.defaultPrevented) handler(event);
    });
    waiting.add(stop);
  };
  target.addEventListener('reset', onReset, capture);
  return () => {
    target.removeEventListener('reset', onReset, capture);
    for (const stop of waiting) stop();
    waiting.clear();
  };
}

/**
 * Calls `callback` once, when `event`, being dispatched now, reaches the
 * end of its path, or in the next task if it never does. Returns what
 * drops the call.
 */
export function afterDispatch(event: Event, callback: () => void): () => void {
  const path = event.composedPath();
  const last = path[path.length - 1];
  // Added now, it runs after the listeners already there, as the event
  // bubbles through. A listener on the node the event is at now wouldn't
  // run in this dispatch; the timer covers that.
  const onLast = (lastEvent: Event) => {
    if (lastEvent === event) finish();
  };
  const stop = () => {
    last?.removeEventListener(event.type, onLast);
    clearTimeout(timer);
  };
  const finish = () => {
    stop();
    callback();
  };
  last?.addEventListener(event.type, onLast);
  const timer = setTimeout(finish);
  return stop;
}
