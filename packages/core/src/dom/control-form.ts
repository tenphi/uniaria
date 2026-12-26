/**
 * The events of a control's form, whichever form it has as they come (#666).
 *
 * A form named by a control's `form` attribute may render after it, and the
 * attribute may change: the browser tells nobody. So listeners on the control's
 * root node, one set for all controls there, ask each for its form at that
 * moment. The form a control starts with is listened to as well, since it may
 * move to another root with its controls, and nobody tells that either: React
 * keeps a component as it is. For a form that came later, the control looks
 * again as it gets focus or a click.
 *
 * The listeners hear an event on its way down. On the
 * way down, since a listener that stops the event at the form mustn't keep it
 * from the field (#288), and since `submit` has to come before what the page
 * does with the values.
 */

import { afterDispatch } from './form-reset';

export interface FormListeners {
  /** Once nothing can cancel it any more, as `onFormReset()` has it. */
  reset?(event: Event): void;
  submit?(event: Event): void;
  formdata?(event: FormDataEvent): void;
}

interface Follower {
  readonly control: HTMLElement & { readonly form?: HTMLFormElement | null };
  readonly listeners: FormListeners;
  /** What drops the resets that are still on their way. */
  readonly waiting: Set<() => void>;
}

interface Hearing {
  readonly followers: Set<Follower>;
  stop(): void;
}

const TYPES = ['reset', 'submit', 'formdata'] as const;
/** By root node, and by form. */
const hearings = new WeakMap<Node, Hearing>();
/** Who was told of an event: it passes by a root and a form. */
const told = new WeakMap<Event, Set<Follower>>();

function tell(follower: Follower, event: Event): void {
  const { listeners, waiting } = follower;
  if (event.type !== 'reset') {
    listeners[event.type as 'submit']?.(event);
    return;
  }
  if (!listeners.reset) return;
  const stop = afterDispatch(event, () => {
    waiting.delete(stop);
    if (!event.defaultPrevented) listeners.reset?.(event);
  });
  waiting.add(stop);
}

function hearingOf(node: Node): Hearing {
  const known = hearings.get(node);
  if (known) return known;
  const followers = new Set<Follower>();
  const onEvent = (event: Event) => {
    const errors: unknown[] = [];
    let done = told.get(event);
    if (!done) told.set(event, (done = new Set()));
    for (const follower of [...followers]) {
      if (follower.control.form !== event.target) continue;
      if (done.has(follower)) continue;
      done.add(follower);
      // One field's error keeps the event from no other.
      try {
        tell(follower, event);
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length > 0) throw errors[0];
  };
  for (const type of TYPES) node.addEventListener(type, onEvent, true);
  const hearing: Hearing = {
    followers,
    stop() {
      for (const type of TYPES) node.removeEventListener(type, onEvent, true);
      hearings.delete(node);
    },
  };
  hearings.set(node, hearing);
  return hearing;
}

/** Follows the form of a control, a part's element. Returns the cleanup. */
export function followForm(
  control: HTMLElement,
  listeners: FormListeners,
): () => void {
  const follower: Follower = { control, listeners, waiting: new Set() };
  const places = new Set<Hearing>();
  const join = (node: Node) => {
    const hearing = hearingOf(node);
    places.add(hearing);
    hearing.followers.add(follower);
  };
  const look = () => {
    join(control.getRootNode());
    if (follower.control.form) join(follower.control.form);
  };
  look();
  // Rendered apart, and put in the page later: its root is the page's then.
  if (!control.isConnected) join(control.ownerDocument);
  control.addEventListener('focusin', look);
  control.addEventListener('click', look);
  return () => {
    control.removeEventListener('focusin', look);
    control.removeEventListener('click', look);
    for (const hearing of places) {
      hearing.followers.delete(follower);
      if (hearing.followers.size === 0) hearing.stop();
    }
    for (const stop of follower.waiting) stop();
  };
}
