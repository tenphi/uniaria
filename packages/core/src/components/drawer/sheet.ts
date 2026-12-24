/**
 * A sheet: an element that comes from an edge of the screen, follows a finger
 * or a mouse, and is finished by a spring (Drawer spec, Who moves it, Dragging
 * and scrolling, The release). It knows nothing of Dialog: its owner says
 * whether it shows and is open, and hears when a drag asks to close it.
 *
 * - **It writes `translate`,** measured in px toward the edge: 0 at the place
 *   the consumer's CSS gives it, `out` where nothing of it shows, and between
 *   them its stops, one for each snap point (Snap points).
 *   `--drawer-progress` goes with it, registered where the browser can, so
 *   writing it doesn't restyle everything inside.
 * - **A finger is followed with touch events.** Once the browser scrolls, it
 *   cancels the pointer and `createDrag` hears nothing more, while touches go
 *   on, and preventing the first `touchmove` keeps the whole gesture. The
 *   listeners are on the sheet only, and only while it shows.
 * - **A mouse and a pen** are `createDrag`'s.
 * - **Who gets the finger** is decided by its first move (`ownerOf()`).
 * - **A phone's keyboard** is followed while it is open (`trackViewport()`), for
 *   the consumer's CSS. Once that lifts the sheet above it, sizes count from
 *   the keyboard's top, and a field it would hide is brought into view.
 * - **With two or more stops** its handle is a slider (`slider()`), and focus
 *   that lands past the screen's edge asks for a stop that shows it.
 */

import {
  createDrag,
  isDevelopmentMode,
  isFocusable,
  isRtl,
  partEffect,
  partElement,
  trackViewport,
  warn,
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
const HIDDEN = '--drawer-hidden-size';

/** Why a sheet asks for another snap point. */
export type SnapReason = 'drag' | 'press' | 'step' | 'focus';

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
  /** Where it can rest, as written; at least one. */
  snapPoints(): readonly string[];
  /** The one it rests at, from that list. */
  snapPoint(): string;
  /** Asks for another one; `false` when the change was cancelled. */
  onSnap(point: string, reason: SnapReason, event?: Event): boolean;
}

/** A size it can rest at. */
interface Stop {
  /** The first snap point that comes out at this size. */
  readonly point: string;
  /** How far it reaches from the screen's edge, in px. */
  readonly size: number;
}

/** What the last measure found. */
interface Layout {
  /** By size, the smallest first. */
  readonly stops: readonly Stop[];
  /** The screen along the axis, in px. */
  readonly screen: number;
  /**
   * Whether Up and Down go by the value though it moves sideways, and the
   * handle says that it is vertical. VoiceOver's "more" is then Up. For a
   * horizontal slider it is Right, or Left on a device in a right-to-left
   * language, which would make some drawers smaller (#530). So all but the one
   * at the left edge of a left-to-right page.
   */
  readonly hasUpAndDown: boolean;
}

/** What the handle says as a slider: shares of the screen, in percent. */
export interface SheetSlider {
  readonly now: number;
  readonly min: number;
  readonly max: number;
  /** Whether it says that it is vertical, though it moves sideways. */
  readonly hasUpAndDown: boolean;
}

export interface Sheet {
  isDragging(): boolean;
  /** The handle's values, or `null` with fewer than two sizes to choose. */
  slider(): SheetSlider | null;
  /** For the sheet's part (`mergeHandlers()`). */
  readonly handlers: NonNullable<DomPartProps['on']>;
  readonly handleHandlers: NonNullable<DomPartProps['on']>;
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

const NO_KEYBOARD = { isOpen: false, inset: 0, height: 0, offsetTop: 0 };

/** Sizes a layout can't tell apart. */
const isSame = (one: number, other: number) => Math.abs(one - other) < 0.5;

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
  const layout = ctx.state<Layout | null>(null);
  /**
   * A phone's keyboard: how much of the page's bottom it covers, and what
   * shows above it, `offsetTop` px down a page that iOS has panned.
   */
  let keyboard = NO_KEYBOARD;
  /**
   * From the edge it stands on to its far side, at the place its CSS gives it.
   * That edge is the screen's, or the top of a keyboard it is lifted above.
   */
  let reach = 0;
  /** The same from the screen's edge. */
  let standing = 0;
  /** How far it goes to be out of sight: a handle may hang over its box. */
  let out = 0;
  /** What of `reach` is the gap between it and the edge. */
  let gap = 0;
  /** Where it is going: a stop's offset, or `out`. */
  let goal = 0;
  /** Where it was as a drag began. */
  let origin = 0;
  /** How far the pointer has moved it since, in px toward the edge. */
  let pulled = 0;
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

  const stops = () => layout.get()?.stops ?? [];
  /** What `point` comes out at, in px; never larger than the sheet. */
  const sizeOf = (point: string, screen: number, element: Element): number => {
    const [, amount, unitName] = /^(\d*\.?\d+)(%|px|rem)$/.exec(point) ?? [];
    if (amount === undefined) {
      if (isDevelopmentMode && point !== 'full') {
        warn(
          `drawer: "${point}" is no snap point, so it counts as 'full'. Use ` +
            "'full', or a size such as '50%', '320px' or '20rem'.",
        );
      }
      return reach;
    }
    const unit =
      unitName === '%'
        ? screen / 100
        : unitName === 'rem'
          ? Number.parseFloat(
              getComputedStyle(element.ownerDocument.documentElement).fontSize,
            )
          : 1;
    return Math.min(reach, Number(amount) * unit);
  };
  /** The stop of the snap point it rests at. */
  const current = (): Stop => {
    const point = options.snapPoint();
    const element = root();
    const known = layout.get();
    if (!known || !element) return { point, size: reach };
    const size = sizeOf(point, known.screen, element);
    return (
      known.stops.find((stop) => isSame(stop.size, size)) ?? { point, size }
    );
  };
  const offsetOf = (stop: Stop) => reach - stop.size;
  /** Where it rests while it is open. */
  const home = () => offsetOf(current());
  /** The offset of its largest stop. */
  const top = () => {
    const largest = stops().at(-1);
    return largest ? offsetOf(largest) : 0;
  };
  const valuesOf = (offset: number) => {
    const way = out - top();
    return {
      [axis.isUpright ? 'y' : 'x']: offset * axis.sign,
      [PROGRESS]: way > 0 ? Math.min(1, Math.max(0, (out - offset) / way)) : 1,
    };
  };
  const offset = () =>
    (spring?.value(axis.isUpright ? 'y' : 'x') ?? 0) * axis.sign;

  /** Writes how much of it is past the edge, for the consumer's CSS. */
  const writeHidden = () => {
    const element = root();
    if (!element || !spring) return;
    const hidden = Math.max(0, Math.round(goal - gap));
    // Nothing reads it with one size, and it restyles what is inside.
    if (hidden || element.style.getPropertyValue(HIDDEN)) {
      element.style.setProperty(HIDDEN, `${hidden}px`);
    }
  };

  /** Puts it at `next`, with no move. */
  const place = (next: number) => {
    goal = next;
    spring?.set(valuesOf(next));
    writeHidden();
  };

  /** Sends it to `next`, on at `speed` px/ms toward the edge if it has one. */
  const glide = (next: number, speed?: number) => {
    const element = root();
    if (!spring || !element) return;
    if (!canGlide(element)) {
      place(next);
      return;
    }
    goal = next;
    const way = out - top();
    spring.to(
      valuesOf(next),
      speed === undefined
        ? {}
        : {
            velocity: {
              [axis.isUpright ? 'y' : 'x']: speed * axis.sign,
              [PROGRESS]: way > 0 ? -speed / way : 0,
            },
          },
    );
    void spring.settled.then(() => {
      if (goal === next && options.isOpen() && !dragging.get()) writeHidden();
    });
  };

  /** Where nothing shows of an element that ends at `box`. */
  const distanceOf = (
    box: DOMRect,
    away: number,
    width: number,
    height: number,
  ) =>
    axis.isUpright
      ? axis.sign > 0
        ? height - box.top + away
        : box.bottom - away
      : axis.sign > 0
        ? width - box.left + away
        : box.right - away;

  /**
   * Reads boxes with the sheet where the consumer's CSS puts it. On its way,
   * a box and how far it is moved can't be read together: in WebKit the two may
   * be of two moments. An important declaration wins over the animation, which
   * runs on. The consumer's transitions (`transition: all`) are off as well,
   * or they would play the way there and the way back.
   */
  const inPlace = <Result>(
    element: HTMLElement,
    read: () => Result,
  ): Result => {
    const { style } = element;
    // As a whole: a shorthand with a variable reads back as nothing.
    const own = style.cssText;
    style.setProperty('transition', 'none', 'important');
    style.setProperty('translate', 'none', 'important');
    try {
      return read();
    } finally {
      style.cssText = own;
      style.setProperty('transition', 'none', 'important');
      // Computed once while they are off, so the way back starts none either.
      void getComputedStyle(element).translate;
      style.cssText = own;
    }
  };

  /**
   * Where boxes are measured from: the page's top, except that iOS measures
   * them from the top of what shows while the page is panned
   * (`avoidKeyboard()` meets the same).
   */
  const originOf = (doc: Document): number => {
    if (!keyboard.offsetTop) return 0;
    const probe = doc.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;visibility:hidden';
    doc.body.append(probe);
    const { top } = probe.getBoundingClientRect();
    probe.remove();
    return top;
  };

  const setLayout = (next: Layout | null) => {
    const handle = partElement(ctx, options.handle);
    // With one size the handle loses its tab stop, and focus would be nowhere.
    if (
      (next?.stops.length ?? 0) < 2 &&
      stops().length > 1 &&
      options.isShown() &&
      handle &&
      handle.ownerDocument.activeElement === handle
    ) {
      root()?.focus({ preventScroll: true });
    }
    layout.set(next);
  };

  const measure = (element: HTMLElement) => {
    axis = axisOf(options.side(), element);
    const doc = element.ownerDocument;
    const handle = partElement(ctx, options.handle);
    // Only boxes in there: what else is written meanwhile would be lost.
    const { box, handleBox, away } = inPlace(element, () => ({
      box: element.getBoundingClientRect(),
      handleBox: handle?.getClientRects().length
        ? handle.getBoundingClientRect()
        : null,
      away: axis.isUpright ? originOf(doc) : 0,
    }));
    const { clientWidth, clientHeight } = doc.documentElement;
    standing = Math.max(0, distanceOf(box, away, clientWidth, clientHeight));
    const isLifted =
      options.side() === 'bottom' &&
      keyboard.isOpen &&
      box.bottom - away <= clientHeight - keyboard.inset + 0.5;
    reach = isLifted ? Math.max(0, standing - keyboard.inset) : standing;
    gap = Math.max(0, reach - (axis.isUpright ? box.height : box.width));
    out = handleBox
      ? Math.max(
          standing,
          distanceOf(handleBox, away, clientWidth, clientHeight),
        )
      : standing;
    const screen = isLifted
      ? keyboard.height
      : axis.isUpright
        ? clientHeight
        : clientWidth;
    const found: Stop[] = [];
    for (const point of options.snapPoints()) {
      const size = sizeOf(point, screen, element);
      if (!found.some((stop) => isSame(stop.size, size))) {
        found.push({ point, size });
      }
    }
    found.sort((one, other) => one.size - other.size);
    const hasUpAndDown = !axis.isUpright && (axis.sign > 0 || isRtl(element));
    const before = layout.get();
    if (
      before?.screen !== screen ||
      before.hasUpAndDown !== hasUpAndDown ||
      before.stops.length !== found.length ||
      before.stops.some(
        ({ point, size }, index) =>
          point !== found[index]!.point || size !== found[index]!.size,
      )
    ) {
      setLayout({ stops: found, screen, hasUpAndDown });
    }
  };

  /**
   * Asks for `stop`; `false` when the change was cancelled. An owner may
   * take it later, or never.
   */
  const ask = (stop: Stop, reason: SnapReason, event?: Event): boolean =>
    isSame(stop.size, current().size) ||
    options.onSnap(stop.point, reason, event);

  /**
   * Follows the pointer: `moved` px toward the edge since the drag began. It
   * resists past its largest size, and below its smallest when no drag may close it, but
   * only from where it was caught, so it never jumps under the finger.
   */
  const follow = (moved: number, time: number) => {
    pulled = moved;
    tracker.add(time, moved);
    pull();
  };
  const pull = () => {
    const wanted = origin + pulled;
    const nearest = Math.min(top(), origin);
    const smallest = stops()[0];
    const farthest = options.isDismissable()
      ? Infinity
      : Math.max(smallest ? offsetOf(smallest) : 0, origin);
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
    pulled = 0;
    tracker.reset();
    dragging.set(true);
  };

  /** Sends it out of sight, as large as it is by now. */
  const leave = (speed?: number) => {
    const element = root();
    if (!element) return;
    measure(element);
    if (canGlide(element)) glide(out, speed);
    // Else it closes where it is, and the consumer's CSS fades it.
    else goal = out;
  };

  /** Puts it back if its owner hasn't answered in time. */
  const awaitAnswer = () => {
    answer = setTimeout(() => {
      if (options.isOpen()) ctx.batch(() => glide(home()));
    }, ANSWER);
  };

  /** Lets go of it at `speed`; `event` is what let go. */
  const release = (speed: number, event: Event, mayClose = true) => {
    dragging.set(false);
    const element = root();
    // It may have grown under the finger.
    if (element) measure(element);
    const rest = offset() + projectDistance(speed, THROW);
    const far = (stop: Stop) => Math.abs(offsetOf(stop) - rest);
    const nearest = stops().reduce(
      (best, stop) => (far(stop) < far(best) ? stop : best),
      current(),
    );
    if (
      mayClose &&
      options.isDismissable() &&
      Math.abs(out - rest) <= far(nearest)
    ) {
      leave(speed);
      if (options.onDismiss(event)) awaitAnswer();
      else glide(home());
      return;
    }
    glide(offsetOf(nearest), speed);
    if (!ask(nearest, 'drag', event)) glide(home());
    else if (home() !== goal) awaitAnswer();
  };

  /** Puts it back where the drag began. */
  const putBack = () => {
    dragging.set(false);
    glide(home());
  };

  /** Whether what is under the finger can't scroll on, so the sheet moves. */
  const isAtStart = ({ scrollers = [] }: Gesture, by: number) =>
    // Below its largest size it grows before its content scrolls.
    goal > top() + 0.5 ||
    (by * axis.sign > 0 &&
      !scrollers.some((each) => canScroll(each, axis.isUpright, by)));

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
        place(home());
      } else {
        if (canGlide(element)) spring.set(valuesOf(out));
        glide(home());
      }
      isPlaced = true;
      const stopTouch = followTouch(element);
      return () => {
        stopTouch();
        clearTimeout(answer);
        spring?.cancel();
        spring = null;
        setLayout(null);
        style.removeProperty(HIDDEN);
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

  partEffect(
    ctx,
    part,
    (element) => {
      const view = element.ownerDocument.defaultView!;
      const onResize = () =>
        ctx.batch(() => {
          if (!spring || !options.isOpen()) return;
          const isResting = offset() === goal;
          const before = standing;
          measure(element);
          if (dragging.get()) {
            // It stays under the finger, and the release goes by its new size.
            origin += standing - before;
            pull();
            return;
          }
          const next = home();
          if (isSame(next, goal)) return;
          if (isResting) place(next);
          else glide(next);
        });
      const observer = new view.ResizeObserver(onResize);
      // With its padding: a content box doesn't change with it.
      observer.observe(element, { box: 'border-box' });
      view.addEventListener('resize', onResize);
      let isPressed = false;
      /** What a press focused, until it is let go. */
      let pressed: FocusEvent | null = null;
      let growing: ReturnType<typeof setTimeout> | undefined;
      const onFocusIn = (event: FocusEvent) => {
        // It would move away from the pointer, and there would be no click.
        if (isPressed) pressed = event;
        else growFor(event);
      };
      const onPress = () => {
        isPressed = true;
      };
      const onRelease = () => {
        isPressed = false;
        const event = pressed;
        pressed = null;
        if (!event) return;
        // The click comes right after the release.
        growing = setTimeout(() => {
          if (element.ownerDocument.activeElement === event.target) {
            growFor(event);
          }
        });
      };
      /** What focus asked for last, so a keyboard doesn't ask it again. */
      let asked = '';
      const growFor = (event: FocusEvent) => {
        asked = '';
        grow(event.target as Element, event);
      };
      const grow = (target: Element, event?: Event) => {
        if (stops().length < 2 || !options.isOpen() || target === element) {
          return;
        }
        if (partElement(ctx, options.handle)?.contains(target)) return;
        const needed = depthOf(target, element);
        if (needed <= current().size + 0.5) return;
        const all = stops();
        const stop =
          all.find(({ size }) => size + 0.5 >= needed) ?? all.at(-1)!;
        if (stop.point === asked) return;
        asked = stop.point;
        ctx.batch(() => ask(stop, 'focus', event));
      };
      const stopViewport = trackViewport(element, {
        onChange({ keyboardHeight, keyboardInset: inset, height, offsetTop }) {
          const before = keyboard;
          // Its inset is 0 once iOS has panned the page by all of it.
          const isOpen = keyboardHeight > 0 || inset > 0;
          keyboard = { isOpen, inset, height, offsetTop };
          const isOpening =
            isOpen && (!before.isOpen || height < before.height);
          if (!isOpen) asked = '';
          onResize();
          const target = element.ownerDocument.activeElement;
          if (!isOpening || !target || !element.contains(target)) return;
          if (!isPressed && target !== element) grow(target);
          void spring?.settled.then(() => reveal(target, element));
        },
      });
      element.addEventListener('focusin', onFocusIn);
      element.addEventListener('pointerdown', onPress, true);
      view.addEventListener('pointerup', onRelease, true);
      view.addEventListener('pointercancel', onRelease, true);
      return () => {
        observer.disconnect();
        stopViewport();
        keyboard = NO_KEYBOARD;
        view.removeEventListener('resize', onResize);
        element.removeEventListener('focusin', onFocusIn);
        element.removeEventListener('pointerdown', onPress, true);
        view.removeEventListener('pointerup', onRelease, true);
        view.removeEventListener('pointercancel', onRelease, true);
        clearTimeout(growing);
      };
    },
    () => options.isShown() && isSheet(),
  );
  /**
   * How far into the sheet `target` goes, from its far side: the size that
   * shows it. What scrolls shows it somewhere inside itself.
   */
  const depthOf = (target: Element, element: Element): number => {
    const start = element.getBoundingClientRect();
    const depth = (node: Element) => {
      const box = node.getBoundingClientRect();
      if (axis.isUpright) {
        return axis.sign > 0 ? box.bottom - start.top : start.bottom - box.top;
      }
      return axis.sign > 0 ? box.right - start.left : start.right - box.left;
    };
    return Math.min(
      depth(target),
      ...pathTo(target, element)
        .slice(1)
        .filter((node) => isScroller(node, axis.isUpright))
        .map(depth),
    );
  };

  /** Scrolls a field that has focus above the keyboard, if it is behind it. */
  const reveal = (target: Element, element: Element) => {
    const doc = element.ownerDocument;
    if (!keyboard.isOpen || doc.activeElement !== target) return;
    const edge =
      doc.documentElement.clientHeight - keyboard.inset + originOf(doc);
    for (const node of [...pathTo(target, element).slice(1), element]) {
      if (!isScroller(node, true)) continue;
      const limit = Math.min(edge, node.getBoundingClientRect().bottom);
      const over = target.getBoundingClientRect().bottom - limit;
      // WebKit scrolls by whole pixels, and drops the rest.
      if (over > 0) node.scrollTop += Math.ceil(over);
    }
  };

  const slider = (): SheetSlider | null => {
    const known = layout.get();
    if (!known || known.stops.length < 2) return null;
    const share = (size: number) => Math.round((size / known.screen) * 100);
    return {
      now: share(current().size),
      min: share(known.stops[0]!.size),
      max: share(known.stops.at(-1)!.size),
      hasUpAndDown: known.hasUpAndDown,
    };
  };
  const isSlider = () => slider() !== null;
  /** Where in the list of stops `key` goes from `index`, or `null`. */
  const stepOf = (key: string, index: number): number | null => {
    if (key === 'Home') return 0;
    if (key === 'End') return stops().length - 1;
    const isAcross = key === 'ArrowLeft' || key === 'ArrowRight';
    if (!isAcross && key !== 'ArrowUp' && key !== 'ArrowDown') return null;
    const by = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1;
    if (isAcross !== axis.isUpright) {
      // The sheet's far side moves the way the arrow points.
      return index - by * axis.sign;
    }
    // By the value, where the arrow VoiceOver sends for "more" would make it
    // smaller (#530): Up and Down (`hasUpAndDown`), and Right and Left at the
    // top.
    if (!axis.isUpright) return layout.get()?.hasUpAndDown ? index - by : null;
    if (axis.sign > 0) return null;
    return index + (isRtl(root()) ? -by : by);
  };
  const handleHandlers: NonNullable<DomPartProps['on']> = {
    keydown(event: KeyboardEvent) {
      if (event.defaultPrevented || !isSlider() || !options.isOpen()) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const index = stops().indexOf(current());
      const next = stepOf(event.key, index);
      if (next === null) return;
      event.preventDefault();
      const stop = stops()[next];
      if (stop && !dragging.get()) ctx.batch(() => ask(stop, 'step', event));
    },
    // A drag prevents the click of its release.
    click(event: MouseEvent) {
      if (event.defaultPrevented || !isSlider() || !options.isOpen()) return;
      const all = stops();
      const stop = all[all.indexOf(current()) + 1] ?? all[0]!;
      ctx.batch(() => ask(stop, 'press', event));
    },
  };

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
      glide(home());
      return;
    }
    const wasDragging = dragging.get();
    endDrag();
    // A swipe that closed it is on its way already.
    if (goal !== out || wasDragging) leave();
  });
  /** Goes where it should rest by now. */
  const goHome = () => {
    const element = root();
    if (!spring || !element || !options.isOpen() || dragging.get()) return;
    clearTimeout(answer);
    measure(element);
    if (!isSame(home(), goal)) glide(home());
  };
  ctx.watch(options.snapPoint, goHome);
  ctx.watch(() => options.snapPoints().join(' '), goHome);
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
    place(home());
  });

  return {
    isDragging: () => dragging.get(),
    slider,
    handlers: drag.handlers,
    handleHandlers,
  };
}
