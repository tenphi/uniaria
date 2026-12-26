/**
 * The events of a control's form, whichever form it has as they come (#666).
 *
 * A form named by a control's `form` attribute may render after it, and the
 * attribute may change: the browser tells nobody. So nobody listens on the
 * form. One set of listeners on the control's root node, on the way down,
 * serves all controls there, and asks each for its form at that moment. On the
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
  /** The events heard, for a control that two roots serve. */
  readonly heard: WeakSet<Event> | null;
}

interface Hearing {
  readonly followers: Set<Follower>;
  stop(): void;
}

const TYPES = ['reset', 'submit', 'formdata'] as const;
const hearings = new WeakMap<Node, Hearing>();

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

function hearingOf(root: Node): Hearing {
  const known = hearings.get(root);
  if (known) return known;
  const followers = new Set<Follower>();
  const onEvent = (event: Event) => {
    const errors: unknown[] = [];
    for (const follower of [...followers]) {
      if (follower.control.form !== event.target) continue;
      if (follower.heard?.has(event)) continue;
      follower.heard?.add(event);
      // One field's error keeps the event from no other.
      try {
        tell(follower, event);
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length > 0) throw errors[0];
  };
  for (const type of TYPES) root.addEventListener(type, onEvent, true);
  const hearing: Hearing = {
    followers,
    stop() {
      for (const type of TYPES) root.removeEventListener(type, onEvent, true);
      hearings.delete(root);
    },
  };
  hearings.set(root, hearing);
  return hearing;
}

/** Follows the form of a control, a part's element. Returns the cleanup. */
export function followForm(
  control: HTMLElement,
  listeners: FormListeners,
): () => void {
  const roots = [hearingOf(control.getRootNode())];
  // Rendered apart, and put in the page later: its root is the page's then.
  const isApart = !control.isConnected;
  if (isApart) roots.push(hearingOf(control.ownerDocument));
  const follower: Follower = {
    control,
    listeners,
    waiting: new Set(),
    heard: isApart ? new WeakSet() : null,
  };
  for (const { followers } of roots) followers.add(follower);
  return () => {
    for (const hearing of roots) {
      hearing.followers.delete(follower);
      if (hearing.followers.size === 0) hearing.stop();
    }
    for (const stop of follower.waiting) stop();
  };
}
