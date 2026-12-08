/**
 * Button's props, public state and press event, as the approved spec
 * (`packages/core/src/components/button/spec.md`) defines them. The suite is
 * typed against these, not against the definition, so it exists before the
 * implementation does.
 */

export interface ButtonProps {
  isDisabled: boolean;
  isFocusableWhenDisabled: boolean;
  href: string;
  type: 'button' | 'submit' | 'reset';
  elementType: string;
  shouldExcludeFromTabOrder: boolean;
  shouldPreventFocusOnPress: boolean;
  /** Pending while true (spec, Pending; owner, 2026-12-08, #362). */
  isPending: boolean;
  /** What screen readers hear once it has been pending for a second. */
  pendingAnnouncement: string;
  /**
   * The consumer's `press` handler (spec, Pending): a Promise it returns,
   * or passes to `details.waitUntil()`, keeps the button pending. React and
   * Vue pass it as the callback; elements call it from a `press` listener,
   * with the event as its details.
   */
  onPress: (event: PressEvent, details: ActionDetails) => unknown;
}

export interface ButtonState {
  isPressed: boolean;
  isHovered: boolean;
  isFocused: boolean;
  isFocusVisible: boolean;
  isDisabled: boolean;
  isPending: boolean;
}

/**
 * What an action event's handler gets after its detail (change details
 * spec, Action events; owner, 2026-12-08, #362): Button's `press`, Menu's
 * `action`.
 */
export interface ActionDetails {
  readonly source:
    | 'keyboard'
    | 'mouse'
    | 'touch'
    | 'pen'
    | 'virtual'
    | 'programmatic'
    | 'agent';
  readonly event?: Event;
  /** Keeps the action pending until `promise` settles. */
  waitUntil(promise: PromiseLike<unknown>): void;
}

export interface PressEvent {
  type: 'pressstart' | 'pressend' | 'press';
  pointerType: 'mouse' | 'pen' | 'touch' | 'keyboard' | 'virtual';
  target: Element;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  key?: string;
  x: number;
  y: number;
}
