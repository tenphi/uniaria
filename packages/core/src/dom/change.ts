/**
 * The change options a definition passes to `Bindable.set()` (change
 * details spec, Sources): the reason, the DOM event behind the change, and
 * the source worked out from it.
 *
 * A keyboard event is `keyboard`; a pointer or mouse event is its
 * `pointerType`, and a click with no pointer behind it is `virtual`, the
 * click a screen reader sends. A press reports its press event's
 * `pointerType`. Anything else (an `input`, `change` or `focus` event, or
 * none) takes the modality tracker's last input. With neither an event nor
 * an element, the change is `programmatic`.
 */

import { createChangeDetails } from '../runtime';
import type {
  ChangeDetails,
  ChangeOptions,
  ChangeReason,
  ChangeSource,
} from '../runtime';
import { modalityTrackerFor } from './modality';
import type { PointerType, PressEvent } from './press';
import { isVirtualClick } from './virtual-click';

/** UniAria's press event, which carries the pointer type of the press. */
function isPressEvent(event: unknown): event is PressEvent {
  return (
    typeof event === 'object' &&
    event !== null &&
    !('type' in event && 'target' in event && 'timeStamp' in event) &&
    'pointerType' in event
  );
}

function isDomEvent(event: unknown): event is Event {
  return (
    typeof event === 'object' &&
    event !== null &&
    'type' in event &&
    'timeStamp' in event
  );
}

function fromPointerType(pointerType: PointerType | string): ChangeSource {
  switch (pointerType) {
    case 'keyboard':
    case 'virtual':
    case 'touch':
    case 'pen':
      return pointerType;
    default:
      return 'mouse';
  }
}

/** A key event this recent set off the event that follows it. */
const KEY_WINDOW = 50;

/** The source of a change set off by `event`, on or near `element`. */
export function sourceOf(event?: unknown, element?: unknown): ChangeSource {
  if (isPressEvent(event)) return fromPointerType(event.pointerType);
  if (isDomEvent(event)) {
    if ('key' in event && typeof event.key === 'string') return 'keyboard';
    // A wheel event and a drop are mouse events with no click behind them.
    if (event.type === 'wheel' || event.type === 'drop') return 'mouse';
    const { pointerType } = event as Partial<PointerEvent>;
    if (typeof pointerType === 'string' && pointerType !== '') {
      return fromPointerType(pointerType);
    }
    if ('button' in event && 'detail' in event) {
      return isVirtualClick(event as MouseEvent) ? 'virtual' : 'mouse';
    }
  }
  const target =
    (element as Element | null | undefined) ??
    (isDomEvent(event) ? (event.target as Element | null) : null);
  const tracker =
    target && 'ownerDocument' in target ? modalityTrackerFor(target) : null;
  // A click a key set off (Space on a checkbox) has no pointer behind it,
  // and the tracker takes it for a screen reader's. A pointer pressed since
  // the key set the change off itself, however soon after the key. Both
  // times are when the page handled the events: a key's `timeStamp` can be
  // when the OS made it, long before a busy page handles it.
  const now = target?.ownerDocument?.defaultView?.performance.now() ?? Infinity;
  if (
    tracker &&
    tracker.get() !== 'pointer' &&
    now - tracker.lastKeyTime() < KEY_WINDOW
  ) {
    return 'keyboard';
  }
  switch (tracker?.get()) {
    case 'keyboard':
      return 'keyboard';
    case 'virtual':
      return 'virtual';
    case 'pointer':
      return tracker!.isEmulatingMouse() ? 'touch' : 'mouse';
    default:
      return 'programmatic';
  }
}

/**
 * What to pass `Bindable.set()` for a change `reason` set off by `event`, or
 * by the user on `element` when there is no event at hand. A press event
 * gives its pointer type; only a DOM event goes in the details.
 */
export function changeOf(
  reason: ChangeReason,
  event?: unknown,
  element?: unknown,
): ChangeOptions {
  return {
    reason,
    ...(isDomEvent(event) ? { event } : {}),
    source: sourceOf(event, element),
  };
}

/**
 * Asks for a change through a consumer's callback (`onReorder`, `onMove`,
 * …) and returns whether it stands. The callback gets the change's details,
 * and the change is refused only when they are cancelled: by the consumer,
 * or by the owner of a bindable they were passed on to. A controlled value
 * arrives on the owner's next render, after the request, so neither the
 * value read back nor what `Bindable.set()` returns says the change was
 * refused, and the callback's return value is ignored.
 */
export function requestChange(
  options: ChangeOptions,
  ask: (change: ChangeDetails) => unknown,
): boolean {
  let isRefused = false;
  ask(
    createChangeDetails({
      ...options,
      cancel() {
        isRefused = true;
        options.cancel?.();
      },
    }),
  );
  return !isRefused;
}
