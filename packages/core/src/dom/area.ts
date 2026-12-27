/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/direct-manipulation/area.ts):
 * Copyright 2026 Vercel, Inc.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * A value in two dimensions picked on a surface (issue #123): a color's
 * saturation and brightness, a crop's focal point, an XY pad. UI SDK's
 * `createArea`, with React Aria's `useColorArea` for what screen readers
 * get, since no WAI-ARIA pattern covers two axes.
 *
 * - **Pointer.** A press on the area moves the thumb under it, and a drag
 *   follows; Escape and the window losing focus put the value back
 *   exactly, even off the step grid. `pointercancel` (a touch scroll, a
 *   system gesture) and stopping the instance end a press as a release
 *   would. The y axis runs bottom to top, like a chart, and x follows the
 *   reading direction.
 * - **Keyboard** on the thumb's inputs: the arrows step an axis, Shift ten
 *   steps; Page Up and Page Down step y by a tenth of its range; Home and
 *   End take x to its ends (UI SDK, as a native range does).
 * - **Two native range inputs**, one per axis, inside the thumb (React
 *   Aria). Only the one last used is a Tab stop, and the other is hidden
 *   until a key or a swipe changes the value, so a screen reader lists one "2D
 *   slider"; Up and Down move focus to the y input, so its value is the one
 *   read. On iOS and Android both stay, so a swipe reaches each, and a
 *   swipe up or down sets one through its `input` event.
 * - **Commits.** `onCommit` reports the value once a press or drag ends,
 *   once held keys are let go, and after each swipe, as Slider's
 *   `valueCommit` does, and only when it changed. A swipe on a controlled
 *   value commits once the value arrives as asked (`./asked.ts`).
 * - **Before the start.** An input moved in a page the server rendered counts
 *   as a swipe, once for both axes (#728), as Slider's thumbs do (#518).
 */

import type { ChangeDetails, ChangeOptions } from '../runtime';
import { changeOf, requestChange } from './change';
import { createBaseStyle } from './base-style';
import { decimalsOf } from './decimals';
import { createDrag } from './drag';
import { isEdited, isWrittenAt } from './edited';
import { focusFromPress } from './focusable';
import { isRtl } from './locale';
import { createAsked } from './asked';
import { createOwed } from './owed';
import { followForm } from './control-form';
import { isAndroid, isIOS } from './platform';
import { followRestored } from './restored';
import type { DomPartProps, InteractionContext } from './types';
import { mergeHandlers, partEffect, partElement } from './types';

/** A point in an area, in its own units. */
export interface AreaValue {
  readonly x: number;
  readonly y: number;
}

/** One axis's range and step. */
export interface AreaAxis {
  /** 0 by default. */
  readonly min?: number;
  /** 1 by default. */
  readonly max?: number;
  /** 0.01 by default. */
  readonly step?: number;
  /** The axis's name in the default value text: `X` or `Y`. */
  readonly label?: string;
}

export type AreaAxisName = 'x' | 'y';

export interface AreaOptions {
  /** The surface a press picks a point on. */
  readonly area: string;
  /** The `<input type="range">` for the x axis, inside the thumb. */
  readonly xInput: string;
  /** The `<input type="range">` for the y axis, inside the thumb. */
  readonly yInput: string;
  /** The value now, like a bindable's `get()`. */
  value(): AreaValue;
  /**
   * Asks for a new value. A press and a drag put both axes on their steps; a
   * key or a swipe puts its own there and passes the other on as it was, even
   * out of its range. Pass `change` on to
   * a bindable's `set()`.
   * Cancelling it refuses the change: `change.cancel()` here, or the
   * bindable's owner cancelling the details it got. A controlled value
   * that arrives on the next render isn't a refusal.
   */
  onChange(value: AreaValue, change: ChangeDetails): void;
  /** The value a press, a drag, held keys or a swipe ended on, when it changed. */
  onCommit?(value: AreaValue, change: ChangeOptions): void;
  /**
   * A press or held keys begin, before their first change. With `onEnd`, for
   * a value that is more than two numbers, such as a color: `onChange` then
   * comes for every request, also one that leaves both numbers as they are.
   */
  onStart?(change: ChangeOptions): void;
  /**
   * They ended. Taken back, by Escape or a window that lost focus, the value
   * is yours to put back: `onChange` doesn't come for it.
   */
  onEnd?(change: ChangeOptions, isTakenBack: boolean): void;
  /** The x axis, left to right in a left-to-right page. */
  x?(): AreaAxis;
  /** The y axis, bottom to top: a higher value sits higher. */
  y?(): AreaAxis;
  /**
   * The text screen readers hear for one axis, like "Saturation 40%"; the
   * axis's label and its percentage by default. An input says its own
   * axis first, then the other.
   */
  valueText?(value: AreaValue, axis: AreaAxisName): string;
  /** What screen readers call the inputs; "2D slider" by default. */
  roleDescription?(): string;
  isDisabled?(): boolean;
  /** The inputs take focus and are read, but nothing moves the value. */
  isReadOnly?(): boolean;
}

export interface Area {
  /** The area's `role="group"`, state attributes, `--area-x`, `--area-y` and press handlers. */
  areaProps(): DomPartProps;
  /** The thumb's state attributes, `--area-x` and `--area-y`. */
  thumbProps(): DomPartProps;
  /** An input's attributes, value and key handlers. */
  inputProps(axis: AreaAxisName): DomPartProps;
  /** Whether a pointer or held keys are changing the value. */
  isDragging(): boolean;
  /** Where the value sits, from 0 to 1 on each axis, y from the bottom. */
  fractions(): AreaValue;
  /**
   * Sets the value at once, snapped, and returns `false` when nothing
   * changes or the change is cancelled. The reason is `action` by default.
   */
  set(value: AreaValue, change?: ChangeOptions): boolean;
}

/**
 * The inline styles that lay an input invisibly over the thumb, out of
 * the pointer's way, as Slider's, under the consumer's own.
 */
const OVERLAY = createBaseStyle({
  position: 'absolute',
  inset: '0',
  width: '100%',
  height: '100%',
  margin: '0',
  opacity: '0',
  'pointer-events': 'none',
});

/** The axes whose input was moved, and where to. */
type Moved = Partial<Record<AreaAxisName, number>>;

interface Axis {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly label: string;
}

const axisOf = (axis: AreaAxis | undefined, name: string): Axis => {
  const min = Number.isFinite(axis?.min) ? axis!.min! : 0;
  const max = Math.max(min, Number.isFinite(axis?.max) ? axis!.max! : 1);
  const step = axis?.step !== undefined && axis.step > 0 ? axis.step : 0.01;
  return { min, max, step, label: axis?.label ?? name };
};

/**
 * Rounds away float error, to one decimal past those `step` has, `1e-7`'s
 * seven included. A step too fine to scale by keeps the value as it is.
 */
const precise = (value: number, step: number) => {
  const pow = 10 ** (decimalsOf(step) + 1);
  const rounded = Math.round(value * pow) / pow;
  return Number.isFinite(rounded) ? rounded : value;
};

/** The step nearest `value` from the axis's minimum, within its range. */
const onStep = (value: number, axis: Axis) => {
  const clamped = Math.min(axis.max, Math.max(axis.min, value));
  const steps = Math.round((clamped - axis.min) / axis.step);
  let snapped = precise(axis.min + steps * axis.step, axis.step);
  if (snapped > axis.max) snapped = precise(snapped - axis.step, axis.step);
  return snapped;
};

const fractionOf = (value: number, axis: Axis) =>
  axis.max === axis.min
    ? 0
    : Math.min(1, Math.max(0, (value - axis.min) / (axis.max - axis.min)));

const percent = (fraction: number) => `${Math.round(fraction * 1e6) / 1e4}%`;

export function createArea(
  ctx: InteractionContext,
  options: AreaOptions,
): Area {
  const isDragging = ctx.state(false);
  /** The input last used: the Tab stop. */
  const focused = ctx.state<AreaAxisName>('x');
  /** A key or a swipe changed it since focus came in: both inputs show. */
  const hasKeyChange = ctx.state(false);

  const x = () => axisOf(options.x?.(), 'X');
  const y = () => axisOf(options.y?.(), 'Y');
  const isDisabled = () => options.isDisabled?.() ?? false;
  const isReadOnly = () => options.isReadOnly?.() ?? false;
  const isLocked = () => isDisabled() || isReadOnly();
  const input = (axis: AreaAxisName) =>
    partElement(
      ctx,
      axis === 'x' ? options.xInput : options.yInput,
    ) as HTMLInputElement | null;

  /** `next` on its steps; with `axis`, on that one's alone (#641). */
  const snap = (next: AreaValue, axis?: AreaAxisName): AreaValue => ({
    x: axis === 'y' ? next.x : onStep(next.x, x()),
    y: axis === 'x' ? next.y : onStep(next.y, y()),
  });
  const isSame = (a: AreaValue, b: AreaValue) => a.x === b.x && a.y === b.y;

  const waiting = createAsked(ctx, options.value, isSame);
  const numbersOf = (value: AreaValue) => [value.x, value.y];
  const owed = createOwed(ctx, () => numbersOf(options.value()));
  /** What a change of one axis starts from: the other as it was asked for. */
  const baseOf = (axis: AreaAxisName): AreaValue => {
    // A value of its own knows what it asked for itself.
    if (options.onEnd) return options.value();
    const [ofX, ofY] = owed.others(axis === 'x' ? 0 : 1);
    return { x: ofX!, y: ofY! };
  };
  /** Asks for `next` as it is; whether it was a change, and not cancelled. */
  const change = (next: AreaValue, details: ChangeOptions) => {
    if (
      !options.onEnd &&
      isSame(next, options.value()) &&
      !waiting.isOther(next)
    ) {
      return false;
    }
    const isStanding = waiting.ask(next, (hasPending) =>
      requestChange({ ...details, hasPending }, (each) =>
        options.onChange(next, each),
      ),
    );
    if (isStanding) owed.note(numbersOf(next));
    return isStanding;
  };
  /** Commits a gesture: what it reached, then its last value. */
  const commit = (details: ChangeOptions) => {
    options.onEnd?.(details, false);
    waiting.end(() => options.onCommit?.(options.value(), details));
  };

  /** `--area-x` from the inline start and `--area-y` from the top. */
  const placeOf = (value: number, axis: AreaAxisName) =>
    percent(axis === 'x' ? fractionOf(value, x()) : 1 - fractionOf(value, y()));

  /** What a screen reader hears for one axis. */
  const textOf = (value: AreaValue, axis: AreaAxisName) => {
    if (options.valueText) return options.valueText(value, axis);
    const range = axis === 'x' ? x() : y();
    return `${range.label} ${percent(fractionOf(value[axis], range))}`;
  };

  const isMobile = () => {
    const view = partElement(ctx, options.area)?.ownerDocument.defaultView;
    return !!view && (isIOS(view) || isAndroid(view));
  };

  /** Focuses an input as a press or a key does: no scrolling. */
  const focusInput = (axis: AreaAxisName, isPress = false) => {
    focused.set(axis);
    const element = input(axis);
    if (!element || element.ownerDocument.activeElement === element) return;
    if (isPress) focusFromPress(element);
    else element.focus({ preventScroll: true });
  };

  /** Whether keys are held down, which commit on release. */
  let hasKeys = false;
  const endKeys = (event?: Event) => {
    if (!hasKeys) return;
    hasKeys = false;
    isDragging.set(false);
    commit(changeOf('step', event));
  };

  // The pointer: a press moves the thumb under it, and a drag follows.
  let gesture: {
    reason: 'press' | 'drag';
    stop(): void;
  } | null = null;

  /** The value under a point on the area, or `null` without one. */
  const valueAt = (clientX: number, clientY: number): AreaValue | null => {
    const area = partElement(ctx, options.area);
    if (!area) return null;
    const box = area.getBoundingClientRect();
    if (!(box.width > 0) || !(box.height > 0)) return null;
    let fx = (clientX - box.left) / box.width;
    if (isRtl(area)) fx = 1 - fx;
    const fy = 1 - (clientY - box.top) / box.height;
    const ax = x();
    const ay = y();
    return {
      x: ax.min + Math.min(1, Math.max(0, fx)) * (ax.max - ax.min),
      y: ay.min + Math.min(1, Math.max(0, fy)) * (ay.max - ay.min),
    };
  };

  const finish = (isCanceled: boolean, event?: Event) => {
    const current = gesture;
    if (!current) return;
    gesture = null;
    current.stop();
    isDragging.set(false);
    if (isCanceled) {
      const details = changeOf('drag', event);
      const report = () => options.onCommit?.(options.value(), details);
      if (options.onEnd) {
        options.onEnd(details, true);
        waiting.end(report);
      }
      // As it was, even off the step grid, like a color's saturation.
      else waiting.back((start) => change(start, details), report);
      return;
    }
    commit(changeOf(current.reason, event));
  };

  const begin = (event: PointerEvent): boolean => {
    if (isLocked()) return false;
    // A press that missed its release, which no drag ends, ends here.
    if (gesture) finish(false);
    endKeys();
    const pressed = valueAt(event.clientX, event.clientY);
    if (!pressed) return false;
    options.onStart?.(changeOf('press', event));
    change(snap(pressed), changeOf('press', event));
    // A release or the window losing focus before any move never reaches
    // the drag's end.
    const doc = (event.target as Node).ownerDocument ?? document;
    const view = doc.defaultView;
    const onRelease = (release: PointerEvent) => {
      if (release.pointerId !== event.pointerId || drag.isDragging()) return;
      ctx.batch(() => finish(false, release));
    };
    const onBlur = (blur: Event) => {
      if (blur.target !== view || drag.isDragging()) return;
      ctx.batch(() => finish(true, event));
    };
    doc.addEventListener('pointerup', onRelease);
    doc.addEventListener('pointercancel', onRelease);
    view?.addEventListener('blur', onBlur);
    gesture = {
      reason: 'press',
      stop() {
        doc.removeEventListener('pointerup', onRelease);
        doc.removeEventListener('pointercancel', onRelease);
        view?.removeEventListener('blur', onBlur);
      },
    };
    isDragging.set(true);
    focusInput(focused.get(), true);
    return true;
  };

  const drag = createDrag(ctx, {
    part: options.area,
    // Disabled or read-only, a drag in progress ends, as finished.
    isDisabled: isLocked,
    allowsKeyboard: () => false,
    shouldStart: begin,
    onDrag: (detail) => {
      const current = gesture;
      const pressed = valueAt(detail.x, detail.y);
      if (!current || !pressed) return;
      if (change(snap(pressed), changeOf('drag', detail.event))) {
        current.reason = 'drag';
      }
    },
    // The window losing focus puts the value back, as Escape does; the
    // browser's `pointercancel` and a stop keep what the drag reached.
    onDragEnd: (detail) => finish(detail.cause === 'blur', detail.event),
  });

  ctx.watch(isLocked, (locked) => {
    if (!locked) return;
    finish(false);
    endKeys();
  });
  // Stopping ends a press or held keys as finished, as it ends a drag
  // (`createDrag`): a press that never moved would otherwise keep its
  // document listeners and commit on a release after the stop.
  ctx.effect(() => () => {
    finish(false);
    endKeys();
  });

  const writeInputs = () => {
    const value = options.value();
    for (const axis of ['x', 'y'] as const) {
      const each = input(axis);
      if (each) each.value = String(value[axis]);
    }
  };

  /** Takes where a person or the browser left the inputs, with no event. */
  const takeInputs = (moved: Moved) => {
    const next: { x: number; y: number } = { ...options.value() };
    for (const axis of ['x', 'y'] as const) {
      const to = moved[axis];
      if (to !== undefined) next[axis] = snap({ x: to, y: to })[axis];
    }
    const element = input(moved.x === undefined ? 'y' : 'x')!;
    const details = changeOf('input', undefined, element);
    waiting.once(
      () => change(next, details),
      () => options.onCommit?.(options.value(), details),
    );
  };
  const held = (): Moved => {
    const [ofX, ofY] = [input('x'), input('y')];
    return {
      ...(ofX && { x: Number(ofX.value) }),
      ...(ofY && { y: Number(ofY.value) }),
    };
  };
  // Read once, before the binder writes the value over it.
  let isNew = true;
  ctx.effect(() => {
    if (!isNew) return;
    isNew = false;
    const moved = held();
    const area = partElement(ctx, options.area) as HTMLElement | null;
    for (const axis of ['x', 'y'] as const) {
      const each = input(axis);
      if (!each) continue;
      const to = moved[axis]!;
      if (
        // Without its type in the markup, it was a text box until now.
        !Number.isFinite(to) ||
        isWrittenAt(area, `--area-${axis}`, placeOf(to, axis)) ||
        !isEdited(each)
      ) {
        delete moved[axis];
      }
    }
    const first = input('x') ?? input('y');
    if (isLocked() || !first || Object.keys(moved).length === 0) return;
    askInTurn(first, () => takeInputs(moved));
  });
  // Put back by the browser after the start (#583).
  const askInTurn = followRestored(ctx, () => input('x'), {
    held,
    value: options.value,
    // An area can't tell who holds its value: each takes its turn.
    hasOwner: () => true,
    take(moved) {
      if (!isLocked()) takeInputs(moved);
      // What didn't take goes back on the elements.
      writeInputs();
    },
    write: writeInputs,
  });

  // A native reset runs after its event and gives the inputs the middle of
  // their range (#641): the next swipe would start there.
  partEffect(ctx, options.xInput, (element) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onReset = () => {
      owed.clear();
      clearTimeout(timer);
      timer = setTimeout(writeInputs);
    };
    const stopReset = followForm(element, { reset: onReset });
    return () => {
      stopReset();
      clearTimeout(timer);
    };
  });

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || isDisabled()) return;
    if (event.key === 'Escape') {
      if (!gesture) return;
      event.preventDefault();
      finish(true, event);
      drag.cancel();
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const ax = x();
    const ay = y();
    const current = options.value();
    const times = event.shiftKey ? 10 : 1;
    const target = event.target as Element | null;
    let next: AreaValue | undefined;
    let axis: AreaAxisName = 'x';
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const sign =
        (event.key === 'ArrowRight' ? 1 : -1) * (isRtl(target) ? -1 : 1);
      next = { ...current, x: current.x + sign * ax.step * times };
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      axis = 'y';
      const sign = event.key === 'ArrowUp' ? 1 : -1;
      next = { ...current, y: current.y + sign * ay.step * times };
    } else if (event.key === 'PageUp' || event.key === 'PageDown') {
      axis = 'y';
      const sign = event.key === 'PageUp' ? 1 : -1;
      const page = Math.max(ay.step, (ay.max - ay.min) / 10);
      next = { ...current, y: current.y + sign * page };
    } else if (event.key === 'Home' || event.key === 'End') {
      next = { ...current, x: event.key === 'Home' ? ax.min : ax.max };
    }
    if (!next) return;
    // The native range would step too.
    event.preventDefault();
    if (isReadOnly() || gesture) return;
    if (!hasKeys) options.onStart?.(changeOf('step', event));
    hasKeys = true;
    isDragging.set(true);
    hasKeyChange.set(true);
    change(
      snap({ ...baseOf(axis), [axis]: next[axis] }, axis),
      changeOf('step', event),
    );
    focusInput(axis);
  };

  // A phone's screen reader sets an input and fires `input`: the value
  // follows and commits at once (UI SDK's slider).
  const onInput = (axis: AreaAxisName) => (event: Event) => {
    const element = input(axis);
    if (!element || event.target !== element) return;
    const raw = Number(element.value);
    const current = options.value();
    if (!isLocked() && Number.isFinite(raw)) {
      const details = changeOf('input', event, element);
      const asked = snap({ ...baseOf(axis), [axis]: raw }, axis);
      // The value heard next is this axis's alone, as after a key.
      if (!isSame(asked, current)) hasKeyChange.set(true);
      waiting.once(
        () => change(asked, details),
        () => options.onCommit?.(options.value(), details),
      );
    }
    // What didn't take goes back on the element.
    const now = String(options.value()[axis]);
    if (element.value !== now) element.value = now;
  };

  const inputHandlers = (axis: AreaAxisName) =>
    ({
      keydown: onKeyDown,
      keyup: (event: KeyboardEvent) => endKeys(event),
      input: onInput(axis),
      focusin: () => focused.set(axis),
      focusout: (event: FocusEvent) => {
        // Moving to the other input keeps held keys and the shown inputs.
        const next = event.relatedTarget;
        if (next && next === input(axis === 'x' ? 'y' : 'x')) return;
        endKeys(event);
        owed.clear();
        hasKeyChange.set(false);
      },
    }) satisfies DomPartProps['on'];
  const handlers = { x: inputHandlers('x'), y: inputHandlers('y') };
  const areaHandlers = mergeHandlers(drag.handlers, {
    click: () => {
      // Listened to only so WebKit doesn't send a tap here to a nearby
      // clickable element (UI SDK).
    },
  });

  const fractions = (): AreaValue => {
    const value = options.value();
    return { x: fractionOf(value.x, x()), y: fractionOf(value.y, y()) };
  };
  const position = () => {
    const value = options.value();
    return {
      '--area-x': placeOf(value.x, 'x'),
      '--area-y': placeOf(value.y, 'y'),
    };
  };
  const stateAttrs = () => ({
    'data-disabled': isDisabled() ? '' : undefined,
    'data-readonly': isReadOnly() ? '' : undefined,
    'data-dragging': isDragging.get() ? '' : undefined,
  });

  return {
    areaProps: () => ({
      attrs: { role: 'group', ...stateAttrs() },
      style: position(),
      on: areaHandlers,
    }),
    thumbProps: () => ({ attrs: stateAttrs(), style: position() }),
    inputProps(axis) {
      const value = options.value();
      const range = axis === 'x' ? x() : y();
      const other: AreaAxisName = axis === 'x' ? 'y' : 'x';
      const isShown =
        isMobile() || focused.get() === axis || hasKeyChange.get();
      return {
        attrs: {
          type: 'range',
          min: String(range.min),
          max: String(range.max),
          step: String(range.step),
          disabled: isDisabled() ? '' : undefined,
          tabindex: isMobile() || focused.get() === axis ? undefined : '-1',
          'aria-hidden': isShown ? undefined : 'true',
          'aria-roledescription': options.roleDescription?.() ?? '2D slider',
          // A native range ignores `readonly`.
          'aria-readonly': isReadOnly() ? 'true' : undefined,
          // Else the browser puts back what the inputs held after Back, and
          // the area starts at its default (#641).
          autocomplete: 'off',
          'aria-orientation': axis === 'x' ? 'horizontal' : 'vertical',
          // After a key, only the axis it changed; before, both.
          'aria-valuetext': hasKeyChange.get()
            ? textOf(value, axis)
            : `${textOf(value, axis)}, ${textOf(value, other)}`,
          ...stateAttrs(),
        },
        baseStyle: OVERLAY,
        properties: { value: String(value[axis]) },
        on: handlers[axis],
      };
    },
    isDragging: () => isDragging.get(),
    fractions,
    // Not a gesture's, so it commits nothing.
    set: (value, details = { reason: 'action' }) =>
      waiting.once(
        () => change(snap(value), details),
        () => undefined,
      ),
  };
}
