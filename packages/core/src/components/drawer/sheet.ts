/**
 * A sheet: an element that comes from an edge of the screen, follows a finger
 * or a mouse, and is finished by a spring (Drawer spec, Who moves it, Dragging
 * and scrolling, The release). It knows nothing of Dialog: its owner says
 * whether it shows and is open, and hears when a drag asks to close it.
 *
 * - **It writes `translate`,** measured in px toward the edge: 0 at the place
 *   the consumer's CSS gives it, `reach` where nothing of it shows.
 *   `--drawer-progress` goes with it, registered where the browser can, so
 *   writing it doesn't restyle everything inside.
 * - **A finger is followed with touch events.** Once the browser scrolls, it
 *   cancels the pointer and `createDrag` hears nothing more, while touches go
 *   on, and preventing the first `touchmove` keeps the whole gesture. The
 *   listeners are on the sheet only, and only while it shows.
 * - **A mouse and a pen** are `createDrag`'s.
 * - **Who gets the finger** is decided by its first move (`ownerOf()`).
 */

import {
  createDrag,
  isFocusable,
  isRtl,
  partEffect,
  partElement,
} from '../../dom';
import { prefersReducedMotion } from '../../dom/motion';
import { isOnText } from '../../dom/on-text';
import type { DomPartProps, InteractionContext } from '../../dom';
import {
  createVelocityTracker,
  projectDistance,
  rubberBand,
} from '../../gesture/gesture';
import { createSpring } from '../../motion';
import type { ElementSpring, SpringOptions } from '../../motion';

/** The edge a sheet comes from; `none` for no edge: it isn't a sheet then. */
export type SheetSide = 'bottom' | 'top' | 'start' | 'end' | 'none';

/** How far a finger and a mouse move before a drag, in px. */
const TOUCH_SLOP = 8;
const MOUSE_SLOP = 4;

/** The share of its speed a thrown sheet keeps each ms (UI SDK). */
const THROW = 0.99;

/** How far it stretches past where it may go: at most 24 px (UI SDK). */
const BAND = [24, 1.9] as const;

/** How long the owner has to answer a drag that asked to close it, in ms. */
const ANSWER = 600;

const PROGRESS = '--drawer-progress';

export interface SheetOptions {
  readonly part: string;
  /** The bar that always drags. */
  readonly handle: string;
  /** Shown: open, or closed and still leaving. */
  isShown(): boolean;
  isOpen(): boolean;
  side(): SheetSide;
  spring(): SpringOptions | null;
  isDragDisabled(): boolean;
  /** Whether a drag may close it. */
  isDismissable(): boolean;
  /** A drag asks to close it; `false` when the change was cancelled. */
  onDismiss(event: Event): boolean;
}

export interface Sheet {
  isDragging(): boolean;
  /** For the sheet's part (`mergeHandlers()`). */
  readonly handlers: NonNullable<DomPartProps['on']>;
}

interface Axis {
  readonly isUpright: boolean;
  /** The sign of a movement toward the edge. */
  readonly sign: 1 | -1;
}

const axisOf = (side: SheetSide, element: Element): Axis => {
  if (side === 'bottom' || side === 'top') {
    return { isUpright: true, sign: side === 'bottom' ? 1 : -1 };
  }
  return {
    isUpright: false,
    sign: (side === 'end') === isRtl(element) ? -1 : 1,
  };
};

/** Windows whose document has the progress variable registered. */
const registered = new WeakSet<Window>();

/** Registers the progress as a number that isn't inherited, once per page. */
function registerProgress(view: Window & typeof globalThis): void {
  if (registered.has(view)) return;
  registered.add(view);
  try {
    view.CSS?.registerProperty?.({
      name: PROGRESS,
      syntax: '<number>',
      inherits: false,
      initialValue: '0',
    });
  } catch {
    // Registered already, by another copy of UniAria or by the page.
  }
}

/** An area that scrolls along the axis, inside the sheet or the sheet itself. */
interface Scroller {
  readonly element: Element;
  /**
   * It starts at its end and scrolls from 0 down to a negative offset, as a
   * chat laid out with `column-reverse`, or a row in a right-to-left page.
   */
  readonly isReversed: boolean;
}

function isReversed(element: Element, isUpright: boolean): boolean {
  const { display, flexDirection } = getComputedStyle(element);
  const isFlexReversed = (direction: string) =>
    display.endsWith('flex') && flexDirection === direction;
  return isUpright
    ? isFlexReversed('column-reverse')
    : isFlexReversed('row-reverse') !== isRtl(element);
}

/** Whether it can scroll the way a finger moves by `by` px. */
function canScroll(
  { element, isReversed }: Scroller,
  isUpright: boolean,
  by: number,
): boolean {
  const [offset, max] = isUpright
    ? [element.scrollTop, element.scrollHeight - element.clientHeight]
    : [element.scrollLeft, element.scrollWidth - element.clientWidth];
  const at = offset + (isReversed ? max : 0);
  return by > 0 ? at > 0.5 : at < max - 1;
}

function isScroller(element: Element, isUpright: boolean): boolean {
  const room = isUpright
    ? element.scrollHeight - element.clientHeight
    : element.scrollWidth - element.clientWidth;
  if (room < 1) return false;
  const style = getComputedStyle(element);
  return /auto|scroll/.test(isUpright ? style.overflowY : style.overflowX);
}

/** Whether `touch-action` leaves the browser the axis. */
const allowsPan = (action: string, isUpright: boolean) =>
  action === 'auto' ||
  action === 'manipulation' ||
  action.includes(isUpright ? 'pan-y' : 'pan-x');

/** From `target` up to `root`, which is left out. */
function pathTo(target: Element, root: Element): Element[] {
  const path: Element[] = [];
  for (
    let node: Element | null = target;
    node && node !== root;
    node = node.parentElement
  ) {
    path.push(node);
  }
  return path;
}

/**
 * Whether a press or a touch is on the backdrop: it is on the dialog itself
 * then, outside its box. A part that hangs over the edge, as a handle above
 * the panel, is not the backdrop.
 */
function isOnBackdrop(
  element: Element,
  target: EventTarget | null,
  { clientX, clientY }: { clientX: number; clientY: number },
): boolean {
  if (target !== element) return false;
  const box = element.getBoundingClientRect();
  return (
    clientX < box.left ||
    clientX > box.right ||
    clientY < box.top ||
    clientY > box.bottom
  );
}

/** Whether `target` is in a popup or a dialog opened over the sheet. */
const isInPopup = (path: readonly Element[]) =>
  path.some((node) => node.localName === 'dialog' || node.matches('[popover]'));

/** Whether a finger on `target` moves its caret or its selection. */
function isSelecting(target: Element): boolean {
  const doc = target.ownerDocument;
  const active = doc.activeElement;
  if (
    active?.contains(target) &&
    active.matches('input, textarea, [contenteditable]')
  ) {
    return true;
  }
  const selection = doc.defaultView?.getSelection();
  return (
    !!selection &&
    !selection.isCollapsed &&
    selection.containsNode(target, true)
  );
}

/** A finger on the sheet. */
interface Gesture {
  readonly id: number;
  readonly target: Element;
  readonly isOnHandle: boolean;
  readonly startX: number;
  readonly startY: number;
  /** Who has the finger, once its first move decided. */
  owner?: 'sheet' | 'content' | 'other';
  /** What scrolls under the finger, read once, at its first move. */
  scrollers?: readonly Scroller[];
  /** Where the finger was along the axis at the last move. */
  last: number;
  /** Where along the axis the sheet began to follow it. */
  from: number;
}

export function createSheet(
  ctx: InteractionContext,
  options: SheetOptions,
): Sheet {
  const { part } = options;
  const dragging = ctx.state(false);
  const tracker = createVelocityTracker();
  let spring: ElementSpring | null = null;
  let axis: Axis = { isUpright: true, sign: 1 };
  /** How far it goes to be out of sight. */
  let reach = 0;
  /** Where it is going: 0 or `reach`. */
  let goal = 0;
  /** Where it was as a drag began. */
  let origin = 0;
  let answer: ReturnType<typeof setTimeout> | undefined;
  /** It has been put somewhere since it was shown. */
  let isPlaced = false;
  /** Forgets the finger on it, whatever it does next. */
  let dropFinger: (() => void) | undefined;

  const root = () => partElement(ctx, part);
  const isSheet = () => options.side() !== 'none';
  const canDrag = () =>
    options.isOpen() && spring !== null && !options.isDragDisabled();
  const canGlide = (element: Element) =>
    options.spring() !== null && !prefersReducedMotion(element);

  const valuesOf = (offset: number) => ({
    [axis.isUpright ? 'y' : 'x']: offset * axis.sign,
    [PROGRESS]: reach ? Math.min(1, Math.max(0, 1 - offset / reach)) : 1,
  });
  const offset = () =>
    (spring?.value(axis.isUpright ? 'y' : 'x') ?? 0) * axis.sign;

  /** Sends it to `next`, on at `speed` px/ms toward the edge if it has one. */
  const glide = (next: number, speed?: number) => {
    const element = root();
    if (!spring || !element) return;
    goal = next;
    if (canGlide(element)) {
      spring.to(
        valuesOf(next),
        speed === undefined
          ? {}
          : {
              velocity: {
                [axis.isUpright ? 'y' : 'x']: speed * axis.sign,
                [PROGRESS]: reach ? -speed / reach : 0,
              },
            },
      );
    } else if (next === 0) {
      spring.set(valuesOf(0));
    }
    // Else it closes where it is, and the consumer's CSS fades it.
  };

  const measure = (element: HTMLElement) => {
    axis = axisOf(options.side(), element);
    const box = element.getBoundingClientRect();
    const { clientWidth, clientHeight } = element.ownerDocument.documentElement;
    const away = offset() * axis.sign;
    const distance = axis.isUpright
      ? axis.sign > 0
        ? clientHeight - box.top + away
        : box.bottom - away
      : axis.sign > 0
        ? clientWidth - box.left + away
        : box.right - away;
    reach = Math.max(0, distance);
  };

  /**
   * Follows the pointer: `moved` px toward the edge since the drag began. It
   * resists past its place, and toward the edge when no drag may close it, but
   * only from where it was caught, so it never jumps under the finger.
   */
  const follow = (moved: number, time: number) => {
    const wanted = origin + moved;
    tracker.add(time, wanted);
    const nearest = Math.min(0, origin);
    const farthest = options.isDismissable() ? Infinity : Math.max(0, origin);
    const allowed = Math.min(farthest, Math.max(nearest, wanted));
    const past = wanted - allowed;
    spring?.set(
      valuesOf(allowed + Math.sign(past) * rubberBand(Math.abs(past), ...BAND)),
    );
  };

  const begin = () => {
    clearTimeout(answer);
    const element = root();
    if (element) measure(element);
    origin = offset();
    tracker.reset();
    dragging.set(true);
  };

  /** Sends it out of sight, as large as it is by now. */
  const leave = (speed?: number) => {
    const element = root();
    if (element) measure(element);
    glide(reach, speed);
  };

  /** Lets go of it at `speed`; `event` is what let go. */
  const release = (speed: number, event: Event, mayClose = true) => {
    dragging.set(false);
    const rest = offset() + projectDistance(speed, THROW);
    if (!mayClose || !options.isDismissable() || rest < reach / 2) {
      glide(0, speed);
      return;
    }
    leave(speed);
    if (!options.onDismiss(event)) {
      glide(0);
      return;
    }
    // A late owner answers while it glides; one that doesn't gets it back.
    answer = setTimeout(() => {
      if (options.isOpen()) ctx.batch(() => glide(0));
    }, ANSWER);
  };

  /** Puts it back where the drag began. */
  const putBack = () => {
    dragging.set(false);
    glide(0);
  };

  /** Whether what is under the finger can't scroll on, so the sheet moves. */
  const isAtStart = ({ scrollers = [] }: Gesture, by: number) =>
    by * axis.sign > 0 &&
    !scrollers.some((each) => canScroll(each, axis.isUpright, by));

  /** Who gets a finger whose first move is `by` px along the axis. */
  const ownerOf = (gesture: Gesture, by: number): Gesture['owner'] => {
    if (gesture.isOnHandle) return 'sheet';
    const element = root()!;
    const path = pathTo(gesture.target, element);
    const { isUpright } = axis;
    if (
      path.some(
        (node) =>
          !allowsPan(getComputedStyle(node).touchAction, isUpright) ||
          node.matches('input[type="range"]'),
      ) ||
      isSelecting(gesture.target)
    ) {
      return 'other';
    }
    gesture.scrollers = [...path, element]
      .filter((node) => isScroller(node, isUpright))
      .map((node) => ({
        element: node,
        isReversed: isReversed(node, isUpright),
      }));
    return gesture.scrollers.length === 0 || isAtStart(gesture, by)
      ? 'sheet'
      : 'content';
  };

  const drag = createDrag(ctx, {
    part,
    pointerTypes: ['mouse', 'pen'],
    threshold: MOUSE_SLOP,
    allowsKeyboard: () => false,
    shouldFocus: () => false,
    shouldCancelOnEscape: () => true,
    isDisabled: () => !canDrag(),
    shouldStart(event) {
      const element = root();
      const target = event.target as Element;
      if (!element || event.defaultPrevented) return false;
      if (isOnBackdrop(element, target, event)) return false;
      if (partElement(ctx, options.handle)?.contains(target)) return true;
      const path = pathTo(target, element);
      return (
        !isInPopup(path) &&
        !path.some(isFocusable) &&
        !isOnText(target, event.clientX, event.clientY)
      );
    },
    onDragStart: begin,
    onDrag(detail) {
      const moved = axis.isUpright ? detail.offsetY : detail.offsetX;
      const toward = moved * axis.sign;
      follow(
        toward - Math.sign(toward) * Math.min(Math.abs(toward), MOUSE_SLOP),
        detail.event.timeStamp,
      );
    },
    onDragEnd({ isCanceled, event }) {
      if (isCanceled) putBack();
      else release(tracker.velocity(event.timeStamp), event);
    },
  });

  /** Follows fingers on `element`; returns what stops it. */
  const followTouch = (element: HTMLElement) => {
    const view = element.ownerDocument.defaultView!;
    let gesture: Gesture | null = null;
    /** A finger caught it on its way and hasn't dragged it yet. */
    let isHeld = false;
    /** Lets it go on to where it was going. */
    const letGoOn = () => {
      if (!isHeld) return;
      isHeld = false;
      glide(goal);
    };
    const along = (touch: Touch) =>
      axis.isUpright ? touch.clientY : touch.clientX;
    const find = (event: TouchEvent) =>
      [...event.changedTouches].find(
        (touch) => touch.identifier === gesture?.id,
      );

    dropFinger = () => {
      gesture = null;
      isHeld = false;
    };

    const onStart = (event: TouchEvent) => {
      if (event.touches.length > 1) {
        // Two fingers are the browser's, to zoom.
        if (gesture?.owner === 'sheet' && dragging.get()) {
          ctx.batch(() => release(0, event, false));
        }
        gesture = null;
        letGoOn();
        return;
      }
      const touch = event.changedTouches[0];
      const target = event.target as Element;
      if (!touch || !canDrag() || isOnBackdrop(element, target, touch)) return;
      const isOnHandle =
        partElement(ctx, options.handle)?.contains(target) ?? false;
      // A finger moves a zoomed page around, except from the handle.
      const isZoomed = (view.visualViewport?.scale ?? 1) > 1.01;
      if (isInPopup(pathTo(target, element)) || (isZoomed && !isOnHandle)) {
        return;
      }
      const at = along(touch);
      gesture = {
        id: touch.identifier,
        target,
        isOnHandle,
        startX: touch.clientX,
        startY: touch.clientY,
        last: at,
        from: at,
      };
      if (offset() !== goal) {
        isHeld = true;
        spring?.stop();
      }
    };

    const onMove = (event: TouchEvent) => {
      const touch = find(event);
      if (!gesture || !touch) return;
      const at = along(touch);
      const dx = touch.clientX - gesture.startX;
      const dy = touch.clientY - gesture.startY;
      if (!gesture.owner) {
        const [by, across] = axis.isUpright ? [dy, dx] : [dx, dy];
        if (by === 0 && across === 0) return;
        gesture.owner =
          Math.abs(across) > Math.abs(by) ? 'other' : ownerOf(gesture, by);
      } else if (gesture.owner === 'content') {
        const by = at - gesture.last;
        // The content is back at its start: the drawer goes on from here.
        if (by !== 0 && isAtStart(gesture, by)) {
          gesture.owner = 'sheet';
          gesture.from = at;
          ctx.batch(begin);
        }
      }
      gesture.last = at;
      if (gesture.owner !== 'sheet') {
        letGoOn();
        return;
      }
      if (event.cancelable) event.preventDefault();
      if (!dragging.get()) {
        const by = at - gesture.from;
        if (Math.abs(by) < TOUCH_SLOP) return;
        gesture.from += Math.sign(by) * TOUCH_SLOP;
        // Ends the press the drag began with, as a native drag does.
        gesture.target.dispatchEvent(
          new view.Event('dragstart', { bubbles: true, cancelable: true }),
        );
        isHeld = false;
        ctx.batch(begin);
      }
      follow((at - gesture.from) * axis.sign, event.timeStamp);
    };

    const onEnd = (event: TouchEvent) => {
      if (!find(event)) return;
      const isOurs = gesture?.owner === 'sheet' && dragging.get();
      gesture = null;
      if (!isOurs) {
        letGoOn();
        return;
      }
      ctx.batch(() => {
        if (event.type === 'touchcancel') putBack();
        else release(tracker.velocity(event.timeStamp), event);
      });
    };

    element.addEventListener('touchstart', onStart, { passive: true });
    element.addEventListener('touchmove', onMove, { passive: false });
    element.addEventListener('touchend', onEnd);
    element.addEventListener('touchcancel', onEnd);
    return () => {
      element.removeEventListener('touchstart', onStart);
      element.removeEventListener('touchmove', onMove);
      element.removeEventListener('touchend', onEnd);
      element.removeEventListener('touchcancel', onEnd);
      dropFinger?.();
      dropFinger = undefined;
      dragging.set(false);
    };
  };

  partEffect(
    ctx,
    part,
    (element) => {
      registerProgress(
        element.ownerDocument.defaultView as Window & typeof globalThis,
      );
      const { style } = element;
      const hasOwnOverscroll = style.overscrollBehavior !== '';
      if (!hasOwnOverscroll) style.overscrollBehavior = 'contain';
      // Read at each move, so a change while it is open counts from the next.
      spring = createSpring(element, {
        get response() {
          return options.spring()?.response ?? 1;
        },
        get dampingRatio() {
          return options.spring()?.dampingRatio ?? 1;
        },
      });
      measure(element);
      if (isPlaced) {
        spring.set(valuesOf(0));
      } else {
        spring.set(valuesOf(canGlide(element) ? reach : 0));
        glide(0);
      }
      isPlaced = true;
      const stopTouch = followTouch(element);
      return () => {
        stopTouch();
        clearTimeout(answer);
        spring?.cancel();
        spring = null;
        if (!hasOwnOverscroll) style.removeProperty('overscroll-behavior');
      };
    },
    () => options.isShown() && isSheet(),
  );
  // Shown without an edge, it is at its place when it gets one.
  partEffect(
    ctx,
    part,
    () => {
      isPlaced = true;
      return () => {
        isPlaced = false;
      };
    },
    options.isShown,
  );
  partEffect(
    ctx,
    options.handle,
    (handle) => {
      if (handle.style.touchAction !== '') return;
      handle.style.touchAction = 'none';
      return () => handle.style.removeProperty('touch-action');
    },
    () => options.isShown() && isSheet(),
  );

  /** Ends a drag that something other than its pointer ended. */
  const endDrag = () => {
    dropFinger?.();
    drag.cancel();
    dragging.set(false);
  };
  ctx.watch(options.isOpen, (isOpen) => {
    clearTimeout(answer);
    if (!spring) return;
    if (isOpen) {
      glide(0);
      return;
    }
    const wasDragging = dragging.get();
    endDrag();
    // A swipe that closed it is on its way already.
    if (goal !== reach || wasDragging) leave();
  });
  ctx.watch(options.isDragDisabled, (isDisabled) => {
    if (!isDisabled || !spring || !options.isOpen()) return;
    const isMoved = dragging.get();
    endDrag();
    if (isMoved || offset() !== goal) glide(goal);
  });
  ctx.watch(options.side, () => {
    endDrag();
    const element = root();
    if (!spring || !element || !isSheet()) return;
    spring.set({ x: 0, y: 0 });
    measure(element);
    spring.set(valuesOf(0));
    goal = 0;
  });

  return { isDragging: () => dragging.get(), handlers: drag.handlers };
}
