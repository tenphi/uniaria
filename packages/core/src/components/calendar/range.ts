/**
 * Picking a range in a calendar (Calendar spec, Picking a range): the first
 * end, the preview that follows the pointer or focus, the rules for the
 * other end, and the mouse drag. The value is the calendar's: `onPick` gets
 * the sorted pair once both ends are there, and nothing before.
 *
 * - **The first end is dropped** by Escape, by focus going elsewhere, and
 *   when it can't be picked any more. A press inside the calendar never
 *   counts as leaving, whether or not its target takes focus, and neither
 *   does the window losing focus, since both keep the person at work here.
 * - **A drag begins on the second day it reaches,** so a press that moves
 *   within one day stays a press. It picks what the preview shows.
 *
 * It listens to the page only while a first end is there.
 */

import { daysIn, freeStretch, isUnavailable } from '../../collections/dates';
import type { ISODate, UnavailableDates } from '../../collections/dates';
import { changeOf, createDrag, elementEffect } from '../../dom';
import type {
  DomHandlers,
  DomItemHandlers,
  InteractionContext,
} from '../../dom';
import { focusedElementIn } from '../../dom/focusable';
import { modalityTrackerFor } from '../../dom/modality';
import type { ChangeOptions } from '../../runtime';

/** A range's two ends, the earlier first. */
export type DatePair = readonly [start: ISODate, end: ISODate];

export interface RangeOptions {
  /** Whether the calendar picks ranges now. */
  isActive(): boolean;
  /** The current range, sorted; empty without one, and in another mode. */
  value(): readonly ISODate[];
  /** Whether a date can be an end: free, within the limits, and not off. */
  canPick(date: ISODate): boolean;
  minDays(): number | undefined;
  maxDays(): number | undefined;
  allowsUnavailable(): boolean;
  unavailableDates(): UnavailableDates | undefined;
  /** The calendar's outermost element. */
  root(): HTMLElement | null;
  dayElement(key: string): HTMLElement | null;
  dateAt(key: string): ISODate | null;
  /** The place under a point of the page, or `null`. */
  keyAt(x: number, y: number): string | null;
  /** The day with focus, if one has it. */
  focusedDate(): ISODate | null;
  /** The days' press, which a drag takes over from. */
  pressHandlers(): DomItemHandlers;
  /** The first end was picked by a press or a key. */
  onStart(): void;
  /** Both ends are there. */
  onPick(range: DatePair, change: ChangeOptions): boolean;
  /** A drag was released on a day, which takes focus. */
  onDrop(date: ISODate, change: ChangeOptions): void;
}

export interface RangePicker {
  /** The first end, while the other one is missing. */
  first(): ISODate | null;
  /** The range as it would be if the hovered or focused day were picked. */
  preview(): DatePair | null;
  /** What the days show: the first end or the preview, else the value. */
  shown(): DatePair | null;
  /** Whether `from` to `to`, in either order, keeps the rules. */
  allows(from: ISODate, to: ISODate): boolean;
  /** Whether a press on a date does something now. */
  canPress(date: ISODate): boolean;
  press(date: ISODate, change: ChangeOptions): boolean;
  /** Focus moved to a day: the preview goes to it. */
  aim(date: ISODate | null): void;
  drop(): void;
  readonly dayHandlers: DomItemHandlers;
  readonly rootHandlers: DomHandlers;
}

const sorted = (a: ISODate, b: ISODate): DatePair => (a <= b ? [a, b] : [b, a]);

/** `ctx.memo`, for the few dependencies here. */
type Memo = <const D extends readonly unknown[], T>(
  deps: () => D,
  compute: (...deps: D) => T,
) => () => T;

export function createRangePicker(
  ctx: InteractionContext & { readonly memo: Memo },
  options: RangeOptions,
): RangePicker {
  const first = ctx.state<ISODate | null>(null);
  /** The day the pointer or focus moved to last. */
  const aimed = ctx.state<ISODate | null>(null);

  const drop = () => {
    first.set(null);
    aimed.set(null);
  };

  // One stretch per first end, so every day of a month asks the same one.
  const stretch = ctx.memo(
    () => [first.get(), options.unavailableDates()] as const,
    (from, unavailable) =>
      from === null
        ? null
        : freeStretch(from, (date) => isUnavailable(date, unavailable)),
  );
  const allows = (from: ISODate, to: ISODate): boolean => {
    const [start, end] = sorted(from, to);
    const length = daysIn(start, end);
    if (length < (options.minDays() ?? 1)) return false;
    if (length > (options.maxDays() ?? Infinity)) return false;
    const unavailable = options.unavailableDates();
    if (options.allowsUnavailable() || !unavailable) return true;
    const reaches =
      from === first.get()
        ? stretch()
        : freeStretch(from, (date) => isUnavailable(date, unavailable));
    return reaches!(to);
  };
  const canEnd = (date: ISODate) => {
    const from = first.get();
    return from === null || (options.canPick(date) && allows(from, date));
  };

  const preview = ctx.memo(
    () => {
      const from = first.get();
      const to = aimed.get();
      return [from, from !== null && to !== null && canEnd(to) ? to : null];
    },
    (from, to): DatePair | null => (from && to ? sorted(from, to) : null),
  );
  const shown = (): DatePair | null => {
    const from = first.get();
    if (from !== null) return preview() ?? [from, from];
    const [start, end] = options.value();
    return start !== undefined && end !== undefined ? [start, end] : null;
  };

  // The day can't be an end any more: new limits, or the calendar is off.
  ctx.watch(
    () => {
      const from = first.get();
      return from !== null && !(options.isActive() && options.canPick(from));
    },
    (isLost) => {
      if (isLost) drop();
    },
  );

  elementEffect(
    ctx,
    () => (first.get() === null ? null : options.root()),
    (root) => {
      const document = root.ownerDocument;
      const isOutside = (event: Event) => !event.composedPath().includes(root);
      const leave = () => ctx.batch(drop);
      const onFocusIn = (event: Event) => {
        if (isOutside(event)) leave();
      };
      // A press outside on something that takes no focus leaves too, once
      // it has taken focus from the calendar. One that keeps focus here,
      // as a toolbar's button may, doesn't.
      let timer: ReturnType<typeof setTimeout> | undefined;
      const onMouseDown = (event: Event) => {
        if (!isOutside(event)) return;
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (!root.contains(focusedElementIn(root))) leave();
        });
      };
      document.addEventListener('focusin', onFocusIn, true);
      document.addEventListener('mousedown', onMouseDown, true);
      return () => {
        clearTimeout(timer);
        document.removeEventListener('focusin', onFocusIn, true);
        document.removeEventListener('mousedown', onMouseDown, true);
      };
    },
  );

  const finish = (range: DatePair, change: ChangeOptions): boolean => {
    drop();
    return options.onPick(range, change);
  };

  // The mouse drag. `held` is the place pressed; `reached` the last day the
  // pointer was over, `null` until the drag has left the first one.
  let held: string | null = null;
  let reached: ISODate | null = null;
  /** The drag goes on from an end picked before it. */
  let hadFirst = false;

  /** Where a drag from a day counts from: the end it doesn't move. */
  const fixedEnd = (date: ISODate): ISODate => {
    const [start, end] = options.value();
    if (start === undefined || end === undefined) return date;
    const other = date === start ? end : date === end ? start : date;
    return options.canPick(other) ? other : date;
  };

  const drag = createDrag(ctx, {
    element: () => (held === null ? null : options.dayElement(held)),
    threshold: 3,
    pointerTypes: ['mouse'],
    allowsKeyboard: () => false,
    shouldCancelOnEscape: () => true,
    isDisabled: () => !options.isActive(),
    onDragStart() {
      reached = null;
    },
    onDrag({ x, y, event }) {
      const key = options.keyAt(x, y);
      const date = key === null ? null : options.dateAt(key);
      const press = options.pressHandlers();
      const from = held!;
      if (reached === null) {
        // Still a press. The drag holds the pointer, so the press hears
        // from here whether it is over its day.
        const isOver = key === from;
        const move = isOver ? press.pointerenter : press.pointerleave;
        move?.(event as PointerEvent, from);
        if (isOver || date === null) return;
        press.dragstart?.(event as unknown as DragEvent, from);
        hadFirst = first.get() !== null;
        if (!hadFirst) first.set(fixedEnd(options.dateAt(from)!));
      }
      // Off the days, the last one reached stays.
      if (date === null) return;
      reached = date;
      aimed.set(date);
    },
    onDragEnd({ isCanceled, event }) {
      const date = reached;
      const from = held;
      held = null;
      reached = null;
      if (isCanceled) {
        if (from !== null) {
          options
            .pressHandlers()
            .dragstart?.(event as unknown as DragEvent, from);
        }
        drop();
        return;
      }
      if (date === null) return;
      const range = preview();
      if (range === null) {
        // Nothing to pick there, as for a press on the same day.
        if (!hadFirst) drop();
        return;
      }
      const change = changeOf('drag', event);
      finish(range, change);
      options.onDrop(date, change);
    },
  });

  const canPress = (date: ISODate) => options.canPick(date) && canEnd(date);

  return {
    first: first.get,
    preview,
    shown,
    allows,
    canPress,
    press(date, change) {
      if (!canPress(date)) return false;
      const from = first.get();
      if (from !== null) return finish(sorted(from, date), change);
      first.set(date);
      aimed.set(date);
      options.onStart();
      return true;
    },
    aim(date) {
      if (first.get() !== null) aimed.set(date);
    },
    drop,
    dayHandlers: {
      pointerdown(event, key) {
        const date = options.dateAt(key);
        if (date === null || !canPress(date)) return;
        held = key;
        drag.handlers.pointerdown?.(event);
      },
      // Not `pointerenter`: a day that turns up under a resting mouse, as
      // when a key shows another month, gets one too, and the preview would
      // leave the day the key went to.
      pointermove(event, key) {
        if (first.get() === null || event.pointerType === 'touch') return;
        // A drag holds the pointer on the day it started on.
        if (drag.isDragging()) return;
        const day = options.dayElement(key);
        if (day && modalityTrackerFor(day)?.isRestingMove(event)) return;
        const date = options.dateAt(key);
        // An empty place says nothing about where the range would end.
        if (date !== null) aimed.set(date);
      },
    },
    rootHandlers: {
      pointerleave(event) {
        if (first.get() === null || event.pointerType === 'touch') return;
        if (!drag.isDragging()) aimed.set(options.focusedDate());
      },
      keydown(event) {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        // A select's own list closes on Escape.
        const target = event.composedPath()[0] as Element | undefined;
        if (first.get() === null || target?.localName === 'select') return;
        event.preventDefault();
        drop();
      },
    },
  };
}
