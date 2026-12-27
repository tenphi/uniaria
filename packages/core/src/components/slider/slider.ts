/*
 * Portions adapted from UI SDK (packages/core/src/components/slider/):
 * Copyright 2026 Vercel, Inc.
 * Portions adapted from React Spectrum (react-aria slider/useSlider.ts,
 * slider/useSliderThumb.ts):
 * Copyright 2020 Adobe. All rights reserved.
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
 * Slider, from the approved spec (`./spec.md`): a number, or an array of
 * any length, picked by moving thumbs along a track. Each thumb holds a
 * native range input that takes focus and the keys, submits the value and
 * lets a phone's screen reader adjust it; the thumbs and the fill are placed
 * by the consumer from CSS variables the binder writes, so a drag renders
 * nothing. Field gives the group its label, description, error and form
 * binding.
 *
 * One thumb and a pair render on named parts (`thumb` and `input`,
 * `endThumb` and `endInput`); any number renders on the indexed item parts
 * keyed by index (Thumbs by index, owner, 2026-12-08, #362). A thumb takes
 * its named part's element when one is attached, else its indexed one's, so
 * focus, hover and every handler go by the thumb's index. Item props are
 * cached, so a watch of what they hold invalidates them.
 *
 * React Aria's `useSlider` and `useSliderThumb` are the reference, with UI
 * SDK's additions: `valueCommit`, read-only, the gap between thumbs, Escape
 * during a drag and a press on stacked thumbs. `createDrag` captures the
 * pointer on the track, so a drag goes on outside it. Escape and the window
 * losing focus put the values back where the press found them; the
 * browser's `pointercancel` and a stop commit what a press, a drag or a
 * held key reached.
 */

import { NumberFormatter } from '@internationalized/number';

import {
  changeOf,
  createDrag,
  createFocusWithin,
  elementEffect,
  isDevelopmentMode,
  isRtl,
  mergeHandlers,
  modalityTrackerFor,
  partEffect,
  partElement,
  warn,
} from '../../dom';
import type { DomHandlers, DomPartProps, DragDetail } from '../../dom';
import { isEdited, isWrittenAt } from '../../dom/edited';
import { createBaseStyle } from '../../dom/base-style';
import { followRestored } from '../../dom/restored';
import { focusedElementIn, focusFromPress } from '../../dom/focusable';
import { followForm } from '../../dom/control-form';
import { createAsked } from '../../dom/asked';
import { createOwed } from '../../dom/owed';
import { resetAsked } from '../../dom/reset-asked';
import type { ChangeOptions, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, itemId, prop } from '../../runtime';
import { formFieldProps, readFormProps } from '../field/binding';
import {
  labelControl,
  labellingProps,
  validityProps,
} from '../field/labelling';
import { formLink } from '../form/link';
import { createValueFormat } from '../value-format';
import type { SliderValue } from './values';
import {
  displayOptions,
  isArrayValue,
  keyTarget,
  moveThumb,
  pageStepOf,
  percentOf,
  rangeOf,
  sameValues,
  shapeOf,
  snapped,
  thumbBounds,
  thumbForDirection,
  thumbForPress,
  stackAt,
  valuesOf,
} from './values';

export type { SliderRange, SliderValue, SliderValueOf } from './values';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter(Boolean).join(' ') || undefined;

/**
 * The inline styles that lay an input invisibly over its thumb, out of the
 * pointer's way (Resolved questions 3), under the consumer's own.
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

/** The named parts of thumbs 0 and 1; any thumb also has indexed parts. */
const THUMBS = ['thumb', 'endThumb'] as const;
const INPUTS = ['input', 'endInput'] as const;

/** Whether two values given are equal, arrays by what they hold. */
const isSameGiven = (a: SliderValue, b: SliderValue): boolean =>
  String(a) === String(b);

/** Whether a value given is numbers only, so it can be given back. */
const isSliderValue = (value: unknown): value is SliderValue =>
  (isArrayValue(value) ? (value as unknown[]) : [value]).every(Number.isFinite);

/** An indexed part's key as a thumb's index; -1 for any other key. */
const indexOfKey = (key: string): number =>
  /^(0|[1-9]\d*)$/.test(key) ? Number(key) : -1;

/** The node the pointer entered: React builds enter from `pointerout`. */
const enteredNode = (event: PointerEvent): Node | null =>
  (event.type === 'pointerout'
    ? event.relatedTarget
    : event.target) as Node | null;

/** What `getValueText` gets beside the value. */
export interface SliderTextDetails {
  /** The value as `formatOptions` and the language write it: "$20". */
  readonly formatted: string;
  /** The thumb's index, from 0. */
  readonly index: number;
}

/** Writes the text for a thumb's value. */
export type SliderText = (value: number, details: SliderTextDetails) => string;

/**
 * A component whose value is more than the slider's number, such as
 * ColorSlider's color (`api.follow()`). It hears of every request, also of one
 * that leaves the number as it is, and commits and puts back its own value.
 */
export interface SliderFollower {
  /** A press, a drag or a held key begins, before its first request. */
  onStart(change: ChangeOptions): void;
  /** It ended. Taken back, by Escape or a window that lost focus. */
  onEnd(change: ChangeOptions, isTakenBack: boolean): void;
}

/** A drag in progress, from the press on a thumb or the track. */
interface Gesture {
  /** The dragged thumb; `null` while a press on stacked thumbs waits. */
  index: number | null;
  readonly stack: readonly number[];
  /** How far the press was from its thumb's value, kept as it moves. */
  readonly offset: number;
  readonly reason: 'drag' | 'press';
  readonly pointerId: number;
  /** Removes the listeners for a release that comes before any move. */
  stop(): void;
}

export const slider = defineBehavior({
  name: 'slider',
  parts: [
    'root',
    'label',
    'output',
    'track',
    'fill',
    'thumb',
    'input',
    'endThumb',
    'endInput',
    'description',
    'error',
    'errorText',
  ],
  // Any number of thumbs, keyed by index (Thumbs by index).
  itemParts: ['indexedThumb', 'indexedInput'],
  links: [formLink],
  props: {
    // A number for one thumb, an array for one thumb per entry: JSON in the
    // attribute (`default-value="[20, 80]"`). Unset, the minimum.
    value: bindable<SliderValue | undefined>(undefined, { type: 'json' }),
    minValue: prop(0),
    maxValue: prop(100),
    step: prop(1),
    pageStep: prop<number | undefined>(undefined, { type: 'number' }),
    minStepsBetweenThumbs: prop(0),
    orientation: prop<'horizontal' | 'vertical'>('horizontal'),
    formatOptions: prop<Intl.NumberFormatOptions>({}, { attribute: false }),
    getValueText: prop<SliderText | undefined>(undefined, {
      attribute: false,
    }),
    locale: prop<string | undefined>(undefined, { type: 'string' }),
    startThumbLabel: prop<string | undefined>(undefined, { type: 'string' }),
    endThumbLabel: prop<string | undefined>(undefined, { type: 'string' }),
    // Each thumb's name by index, JSON in the attribute (Resolved
    // questions 8).
    thumbLabels: prop<readonly string[] | undefined>(undefined, {
      type: 'json',
    }),
    isDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    ...validityProps,
    ...labellingProps('span'),
    ...formFieldProps,
  },
  events: {
    valueCommit: event<SliderValue>({ hasDetails: true }),
  },
  setup(ctx) {
    const { props } = ctx;
    // A label press focuses the first thumb itself: Safari doesn't focus a
    // range input from a label, and `for` would let VoiceOver on iOS
    // override the thumbs' names (React Aria).
    const labelling = labelControl(ctx, { control: 'root' });
    const field = labelling.api;
    const isDisabled = () => field.isDisabled();
    const isReadOnly = () => field.isReadOnly();
    const isLocked = () => isDisabled() || isReadOnly();

    const range = ctx.memo(
      () =>
        [
          props.minValue(),
          props.maxValue(),
          props.step(),
          props.minStepsBetweenThumbs(),
        ] as const,
      rangeOf,
    );
    const isArray = () => isArrayValue(props.value.get());
    // The kept values, the same array while they are the same numbers, so a
    // selector of the value renders only when it changes.
    let kept: readonly number[] = [];
    const values = ctx.memo(
      () => [props.value.get() as unknown, range()] as const,
      (raw, current) => {
        const next = valuesOf(raw, current);
        if (sameValues(next, kept)) return kept;
        kept = next;
        return next;
      },
    );
    const reported = ctx.memo(
      () => [values(), isArray()] as const,
      (current, isList) => shapeOf(current, isList),
    );
    const sameValue = (a: unknown, b: unknown) =>
      sameValues(valuesOf(a, range()), valuesOf(b, range()));

    // The value text, in the slider's language once it is attached.
    const formatter = createValueFormat(ctx, {
      locale: props.locale,
      formatOptions: props.formatOptions,
      forStep: {
        step: () => range().step,
        adjust: (given, step) =>
          displayOptions(
            given,
            step,
            // It keeps Intl's objects, which are slow to make.
            new NumberFormatter('en-US', given).resolvedOptions()
              .maximumFractionDigits ?? 0,
          ),
      },
    });
    const format = (value: number, index: number): string => {
      const formatted = formatter().format(value);
      // The end input's props are made for one thumb too.
      const write = index < values().length ? props.getValueText() : undefined;
      return write?.(value, { formatted, index }) ?? formatted;
    };
    /**
     * The output's text: the value, a pair as one range ("$20 – $80"), or
     * three and more joined by " – " (UI SDK; Resolved questions 14), as a
     * pair with texts of the consumer's is.
     */
    const text = () => {
      const current = values();
      const [low = 0, high = low] = current;
      // Intl reads equal ends as "~$20".
      if (current.length !== 2 || low === high || props.getValueText()) {
        return current.map(format).join(' – ');
      }
      return formatter().formatRange(low, high);
    };

    const isDragging = ctx.state(false);
    /** The dragged thumb, by the pointer or a held key. */
    const active = ctx.state<number | null>(null);
    /** The thumb whose input has focus. */
    const focused = ctx.state<number | null>(null);
    /** The thumb the pointer is over. */
    const hovered = ctx.state<number | null>(null);
    /** A thumb the value has, else `null`: the count can drop under one. */
    const ofValue = (index: number | null) =>
      index !== null && index < values().length ? index : null;
    const focusedThumb = () => ofValue(focused.get());
    const hoveredThumb = () => ofValue(hovered.get());

    /** A thumb's element: its named part's when attached, else its indexed. */
    const thumbElement = (index: number): HTMLElement | null => {
      const named = THUMBS[index];
      return (
        (named ? partElement(ctx, named) : null) ??
        (ctx.itemElement('indexedThumb', String(index)) as HTMLElement | null)
      );
    };
    const inputElement = (index: number): HTMLInputElement | null => {
      const named = INPUTS[index];
      return ((named ? partElement(ctx, named) : null) ??
        ctx.itemElement(
          'indexedInput',
          String(index),
        )) as HTMLInputElement | null;
    };
    /**
     * A thumb's input id: the named inputs' for thumbs 0 and 1, whichever
     * part renders them, then one made from the slider's id.
     */
    const inputId = (index: number): string =>
      index === 0
        ? ctx.ids.input
        : index === 1
          ? ctx.ids.endInput
          : itemId(ctx.ids.root, 'input', String(index));

    /**
     * Writes each input's bounds, then its value, from the state: after a
     * native form reset, and after an adjustment that didn't take. A native
     * range clamps a value to the bounds it has (UI SDK).
     */
    const writeInputs = () => {
      const current = values();
      current.forEach((value, index) => {
        const input = inputElement(index);
        if (!input) return;
        const { lower, upper } = thumbBounds(current, index, range());
        if (input.min !== String(lower)) input.min = String(lower);
        if (input.max !== String(upper)) input.max = String(upper);
        if (input.value !== String(value)) input.value = String(value);
      });
    };

    let follower: SliderFollower | undefined;
    /** The value as it was given, which Escape puts back, also off its step. */
    const given = (): SliderValue => {
      const value: unknown = props.value.get();
      return isSliderValue(value) ? value : reported();
    };
    const asked = createAsked(ctx, given, isSameGiven);
    const owed = createOwed(ctx, values);
    /** The values with one thumb moved, the others as they were asked for. */
    const moved = (index: number, target: number) =>
      moveThumb(owed.others(index), index, target, range());
    /** Asks for a value as it is; whether it took. */
    const setValue = (next: SliderValue, change: ChangeOptions): boolean => {
      let isTaken = false;
      const isStanding = asked.ask(next, (hasPending) => {
        let isCanceled = false;
        isTaken = props.value.set(next, {
          ...change,
          hasPending: hasPending || follower !== undefined,
          cancel() {
            isCanceled = true;
            change.cancel?.();
          },
        });
        return !isCanceled;
      });
      if (isStanding) owed.note(valuesOf(next, range()));
      return isTaken;
    };
    /** A form's reset asked for `value`: a change counts from it (#716). */
    const noteReset = (value: SliderValue | undefined) => {
      if (value === undefined) return;
      // It commits nothing.
      asked.once(
        () => asked.ask(value, () => true),
        () => undefined,
      );
      owed.note(valuesOf(value, range()));
    };
    /** Whether `next` isn't what shows and was asked for last. */
    const isChange = (next: readonly number[]) =>
      follower !== undefined ||
      !sameValues(next, values()) ||
      asked.isOther(shapeOf(next, isArray()));
    /** Asks for new values; whether they took. */
    const setValues = (next: readonly number[], change: ChangeOptions) =>
      isChange(next) && setValue(shapeOf(next, isArray()), change);
    /** Commits a gesture: what it reached, then its last value. */
    const commit = (change: ChangeOptions) => {
      follower?.onEnd(change, false);
      asked.end(() => ctx.emit('valueCommit', reported(), change));
    };
    /** Asks for `next` and commits it once it took: an adjustment, an action. */
    const changeNow = (
      next: readonly number[],
      change: () => ChangeOptions,
    ): boolean =>
      asked.once(
        () => setValues(next, change()),
        () => ctx.emit('valueCommit', reported(), change()),
      );

    // Keys: each press moves a thumb, and commits once the key comes up or
    // focus leaves, so a held key commits once (UI SDK).
    let keys: {
      thumb: number;
      /** The last key, for a commit no key event ends. */
      event: KeyboardEvent;
    } | null = null;
    const endKeys = (event?: Event) => {
      const held = keys;
      if (!held) return;
      keys = null;
      isDragging.set(false);
      active.set(null);
      commit(changeOf('step', event ?? held.event));
    };
    const onKeyDown = (index: number, event: KeyboardEvent) => {
      if (event.defaultPrevented || isDisabled()) return;
      if (event.key === 'Escape') {
        if (gesture) escape(event);
        return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      // Not `currentTarget`: listeners are delegated from the root.
      const input = inputElement(index);
      const current = values();
      const value = current[index];
      if (value === undefined) return;
      const target = keyTarget(
        event.key,
        {
          shiftKey: event.shiftKey,
          isRtl: isRtl(input ?? partElement(ctx, 'root')),
          orientation: props.orientation(),
          pageStep: pageStepOf(range(), props.pageStep()),
        },
        value,
        thumbBounds(current, index, range()),
        range(),
      );
      if (target === null) return;
      // The native range would step too.
      event.preventDefault();
      if (isReadOnly() || gesture) return;
      if (!keys) {
        follower?.onStart(changeOf('step', event));
        keys = { thumb: index, event };
        isDragging.set(true);
        active.set(index);
      }
      keys.event = event;
      setValues(moved(index, target), changeOf('step', event));
    };

    // A phone's screen reader sets the input and fires `input`: the value
    // follows and commits at once (UI SDK).
    const onInput = (index: number, event: Event) => {
      const input = event.target as HTMLInputElement | null;
      if (!input || input !== inputElement(index)) return;
      const target = Number(input.value);
      if (!isLocked() && Number.isFinite(target)) {
        changeNow(moved(index, target), () => changeOf('input', event, input));
      }
      // What didn't take, read-only or controlled, goes back on the element.
      writeInputs();
    };

    /** Takes where a person or the browser left the inputs, with no event. */
    const takeInputs = (targets: readonly (number | null)[]) => {
      let next = values();
      let moved: HTMLInputElement | null = null;
      targets.forEach((target, index) => {
        if (target === null) return;
        next = moveThumb(next, index, target, range());
        moved = inputElement(index);
      });
      if (moved === null) return;
      const input: HTMLInputElement = moved;
      changeNow(next, () => changeOf('input', undefined, input));
    };
    const inputNumbers = () =>
      values().map((_value, index) => {
        const input = inputElement(index);
        return input ? Number(input.value) : null;
      });
    const positionOf = (value: number | undefined) =>
      value === undefined ? undefined : `${percentOf(value, range())}%`;

    // An input moved before the instance started, in a page the server
    // rendered, or restored by the browser: read once, before the binder
    // writes the value over it, and counts as an adjustment (#518).
    let isNew = true;
    ctx.effect(() => {
      if (!isNew) return;
      isNew = false;
      if (isLocked()) return;
      const moved = inputNumbers().map((target, index) =>
        target !== null &&
        Number.isFinite(target) &&
        !isWrittenAt(
          thumbElement(index),
          '--slider-position',
          positionOf(target),
        ) &&
        isEdited(inputElement(index)!)
          ? target
          : null,
      );
      if (moved.every((target) => target === null)) return;
      askInTurn(inputElement(0)!, () => {
        takeInputs(moved);
      });
    });
    // Put back by the browser after the start (#583).
    const askInTurn = followRestored(ctx, () => inputElement(0), {
      held: inputNumbers,
      value: values,
      hasOwner: () => labelling.api.hasOwner(),
      take: (targets) => {
        // What didn't take goes back on the elements.
        if (!isLocked()) takeInputs(targets);
        writeInputs();
      },
      write: writeInputs,
    });

    // The pointer: one drag on the track, from a press on a thumb, which
    // keeps its offset, or on the track, which moves the nearest thumb.
    let gesture: Gesture | null = null;

    /** The value under a point, before snapping; `null` without a track. */
    const valueAt = (x: number, y: number): number | null => {
      const track = partElement(ctx, 'track');
      if (!track) return null;
      const box = track.getBoundingClientRect();
      const { min, max } = range();
      const isVertical = props.orientation() === 'vertical';
      const size = isVertical ? box.height : box.width;
      if (!(size > 0)) return null;
      const fraction = isVertical
        ? (box.bottom - y) / box.height
        : isRtl(track)
          ? (box.right - x) / box.width
          : (x - box.left) / box.width;
      return min + fraction * (max - min);
    };

    /** The thumb whose element holds `target`, the last on top, if any. */
    const thumbAt = (target: EventTarget | null): number | null => {
      if (!(target instanceof Node)) return null;
      for (let index = values().length - 1; index >= 0; index--) {
        if (thumbElement(index)?.contains(target)) return index;
      }
      return null;
    };

    /** Focuses a thumb's input as a press does: no ring, no scrolling. */
    const focusThumb = (index: number) => {
      const input = inputElement(index);
      if (input && input.ownerDocument.activeElement !== input) {
        focusFromPress(input);
      }
    };

    const finish = (current: Gesture, isCanceled: boolean, event?: Event) => {
      if (gesture !== current) return;
      gesture = null;
      current.stop();
      isDragging.set(false);
      active.set(null);
      if (isCanceled) {
        const change = changeOf('drag', event);
        const report = () => ctx.emit('valueCommit', reported(), change);
        if (follower) {
          // It puts back a value of its own, whatever the number did.
          follower.onEnd(change, true);
          asked.end(report);
        } else asked.back((start) => setValue(start, change), report);
        return;
      }
      commit(changeOf(current.reason, event));
    };

    /** Escape during a pointer drag puts the values back (UI SDK). */
    const escape = (event: KeyboardEvent) => {
      const current = gesture;
      if (!current) return;
      event.preventDefault();
      // The drag ends with the gesture gone, so it commits nothing.
      finish(current, true, event);
      drag.cancel();
    };

    /** A press starts a gesture; `false` leaves it alone. */
    const begin = (event: PointerEvent): boolean => {
      if (isReadOnly()) return false;
      // A press that missed its release, which no drag ends, ends here.
      if (gesture) finish(gesture, false);
      // A key still held commits what it moved: the pointer takes over.
      endKeys();
      const pressed = valueAt(event.clientX, event.clientY);
      if (pressed === null) return false;
      const current = values();
      const pressedThumb = thumbAt(event.target);
      const reason = pressedThumb === null ? 'press' : 'drag';
      follower?.onStart(changeOf(reason, event));
      let index: number | null;
      let stack: number[];
      let offset = 0;
      if (pressedThumb !== null) {
        stack = stackAt(current, pressedThumb);
        index = stack.length > 1 ? null : pressedThumb;
        offset = pressed - (current[pressedThumb] ?? pressed);
      } else {
        ({ index, stack } = thumbForPress(current, pressed));
        if (index !== null) {
          setValues(moved(index, pressed), changeOf('press', event));
        }
      }
      // A release before any move never reaches the drag's end: it is
      // heard here, after the drag's own listeners when it did start. So is
      // the window losing focus, which puts the values back, as Escape does.
      const doc = (event.target as Node).ownerDocument ?? document;
      const view = doc.defaultView;
      const onRelease = (release: PointerEvent) => {
        if (release.pointerId !== event.pointerId || drag.isDragging()) return;
        const current = gesture;
        if (current) ctx.batch(() => finish(current, false, release));
      };
      const onBlur = (blur: Event) => {
        if (blur.target !== view || drag.isDragging()) return;
        const current = gesture;
        if (current) ctx.batch(() => finish(current, true, event));
      };
      doc.addEventListener('pointerup', onRelease);
      doc.addEventListener('pointercancel', onRelease);
      view?.addEventListener('blur', onBlur);
      gesture = {
        index,
        stack,
        offset,
        reason,
        pointerId: event.pointerId,
        stop() {
          doc.removeEventListener('pointerup', onRelease);
          doc.removeEventListener('pointercancel', onRelease);
          view?.removeEventListener('blur', onBlur);
        },
      };
      isDragging.set(true);
      active.set(index);
      focusThumb(index ?? stack[0] ?? 0);
      return true;
    };

    const move = (detail: DragDetail) => {
      const current = gesture;
      if (!current) return;
      const pressed = valueAt(detail.x, detail.y);
      if (pressed === null) return;
      const target = pressed - current.offset;
      if (current.index === null) {
        // Stacked thumbs: the first move's direction picks one, so thumbs
        // at a bound can always be pulled apart (UI SDK).
        const at = values()[current.stack[0] ?? 0] ?? target;
        const direction = Math.sign(snapped(target, range()) - at);
        if (direction === 0) return;
        current.index = thumbForDirection(current.stack, direction);
        active.set(current.index);
        focusThumb(current.index);
      }
      setValues(
        moved(current.index, target),
        changeOf(current.reason, detail.event),
      );
    };

    const drag = createDrag(ctx, {
      part: 'track',
      // Disabled or read-only, a drag in progress ends, as finished.
      isDisabled: isLocked,
      allowsKeyboard: () => false,
      shouldStart: begin,
      onDrag: move,
      onDragEnd: (detail) => {
        const current = gesture;
        if (!current) return;
        // The window losing focus puts the values back, as Escape does
        // (Escape is the slider's own, and puts them back before). The
        // browser's `pointercancel` and a stop keep what the drag reached.
        finish(current, detail.cause === 'blur', detail.event);
      },
    });

    // Disabling it or making it read-only ends a drag or a held key, as
    // finished, even a press that never moved.
    ctx.watch(isLocked, (locked) => {
      if (!locked) return;
      if (gesture) finish(gesture, false);
      endKeys();
    });
    // Stopping ends a press or held keys as finished, as `createArea` does:
    // a press that never moved would otherwise keep its document listeners
    // and commit on a release after the stop. A drag that started ends
    // through `createDrag`'s own stop, with its last event.
    ctx.effect(() => () => {
      if (gesture && !drag.isDragging()) finish(gesture, false);
      endKeys();
    });

    // Hover, by the thumb's index, as `createHover` does for one part:
    // mouse and pen only, not the mouse iOS emulates after a tap, never
    // while disabled, and ended by a `pointerover` outside the thumb, since
    // a thumb that moves or goes away under a still pointer gets no leave.
    let stopHover: (() => void) | undefined;
    const endHover = () => {
      stopHover?.();
      stopHover = undefined;
      hovered.set(null);
    };
    const startHover = (index: number, event: PointerEvent) => {
      const element = thumbElement(index);
      if (
        !element?.contains(enteredNode(event)) ||
        event.pointerType === 'touch' ||
        hovered.get() === index ||
        isDisabled()
      ) {
        return;
      }
      if (
        event.pointerType === 'mouse' &&
        modalityTrackerFor(element)?.isEmulatingMouse()
      ) {
        return;
      }
      endHover();
      hovered.set(index);
      const doc = element.ownerDocument;
      const onPointerOver = (over: PointerEvent) => {
        if (!element.contains(over.target as Node | null)) ctx.batch(endHover);
      };
      doc.addEventListener('pointerover', onPointerOver, true);
      stopHover = () =>
        doc.removeEventListener('pointerover', onPointerOver, true);
    };
    ctx.watch(isDisabled, (disabled) => {
      if (disabled) endHover();
    });
    ctx.effect(() => endHover);

    // Inline styles a behavior needs, where the consumer set none of their
    // own: the thumbs drag on touch instead of scrolling, and each input
    // lies invisibly over its thumb.
    const onThumb = (index: number, element: HTMLElement) => {
      // Started early, so it has seen a tap before iOS's emulated mouse.
      modalityTrackerFor(element);
      const shouldWriteTouchAction = element.style.touchAction === '';
      if (shouldWriteTouchAction) element.style.touchAction = 'none';
      return () => {
        if (shouldWriteTouchAction && element.style.touchAction === 'none') {
          element.style.removeProperty('touch-action');
        }
        if (hovered.get() === index) endHover();
      };
    };
    const onInputElement = (index: number, element: HTMLElement) => {
      // Focused already (autofocus), it never hears its `focusin`.
      if (focusedElementIn(element) === element) focused.set(index);
      return () => {
        // An input that goes away with focus gets no `focusout`.
        if (focused.get() === index) focused.set(null);
      };
    };
    // A thumb rendered by both its named part and its indexed one gets
    // its props, and its input id, twice: render one set or the other.
    let hasWarnedTwice = false;
    const checkTwice = (index: number) => {
      if (hasWarnedTwice || !isDevelopmentMode) return;
      const key = String(index);
      const isTwice = (named: string | undefined, indexed: string) =>
        named !== undefined &&
        partElement(ctx, named) !== null &&
        ctx.itemElement(indexed, key) != null;
      if (
        !isTwice(THUMBS[index], 'indexedThumb') &&
        !isTwice(INPUTS[index], 'indexedInput')
      ) {
        return;
      }
      hasWarnedTwice = true;
      warn(
        `slider: thumb ${index} is rendered by its named parts and its ` +
          `indexed ones (key "${key}"), which give it the same props and ` +
          'input id. Render one set or the other.',
      );
    };
    THUMBS.forEach((part, index) =>
      partEffect(ctx, part, (element) => {
        checkTwice(index);
        return onThumb(index, element);
      }),
    );
    INPUTS.forEach((part, index) =>
      partEffect(ctx, part, (element) => {
        checkTwice(index);
        return onInputElement(index, element);
      }),
    );
    // An indexed part whose key has no value is left alone: its styles,
    // its focus and its hover come and go with the count.
    interface Indexed {
      readonly index: number;
      start(): () => void;
      stop?(): void;
    }
    const indexedParts = new Set<Indexed>();
    const follow = (entry: Indexed, count: number) => {
      if (entry.index < count) {
        entry.stop ??= entry.start();
      } else if (entry.stop) {
        const { stop } = entry;
        entry.stop = undefined;
        stop();
      }
    };
    const indexedEffect = (
      part: 'indexedThumb' | 'indexedInput',
      run: (index: number, element: HTMLElement) => () => void,
    ) =>
      ctx.itemEffect(part, (key, element) => {
        const index = indexOfKey(key);
        if (index === -1) return undefined;
        checkTwice(index);
        const entry: Indexed = {
          index,
          start: () => run(index, element as HTMLElement),
        };
        indexedParts.add(entry);
        follow(entry, values().length);
        return () => {
          indexedParts.delete(entry);
          entry.stop?.();
        };
      });
    indexedEffect('indexedThumb', onThumb);
    indexedEffect('indexedInput', onInputElement);
    ctx.watch(
      () => values().length,
      (count) => {
        for (const entry of indexedParts) follow(entry, count);
      },
    );

    const focusWithin = createFocusWithin(ctx, { part: 'root' });
    ctx.watch(focusWithin.isFocusWithin, (isIn) => {
      if (!isIn) owed.clear();
    });

    // Handlers per thumb, made once, so a part's handlers keep their
    // identity whichever part renders the thumb.
    const thumbHandlerCache = new Map<number, DomHandlers>();
    const thumbHandlers = (index: number): DomHandlers => {
      let handlers = thumbHandlerCache.get(index);
      if (handlers) return handlers;
      handlers = {
        pointerenter: (event) => startHover(index, event),
        pointerleave: (event) => {
          if (
            hovered.get() === index &&
            thumbElement(index)?.contains(event.target as Node | null)
          ) {
            endHover();
          }
        },
      };
      thumbHandlerCache.set(index, handlers);
      return handlers;
    };
    const inputHandlerCache = new Map<number, DomHandlers>();
    const inputHandlers = (index: number): DomHandlers => {
      let handlers = inputHandlerCache.get(index);
      if (handlers) return handlers;
      handlers = {
        focusin: (event) => {
          if (event.target === inputElement(index)) focused.set(index);
        },
        focusout: (event) => {
          if (event.target === inputElement(index) && focused.get() === index) {
            focused.set(null);
          }
          endKeys(event);
        },
        keydown: (event) => onKeyDown(index, event),
        keyup: (event) => endKeys(event),
        input: (event) => onInput(index, event),
      };
      inputHandlerCache.set(index, handlers);
      return handlers;
    };
    const trackHandlers = mergeHandlers(drag.handlers, {
      click: () => {
        // Listened to only so WebKit doesn't send a tap here, on an element
        // that ignores clicks, to a nearby clickable one (UI SDK).
      },
    });
    // A press on the label focuses the first thumb, with a focus ring, as
    // a keyboard user expects from a label.
    const labelHandlers: DomHandlers = {
      click: () => {
        const input = inputElement(0);
        if (!input || isDisabled()) return;
        modalityTrackerFor(input)?.set('keyboard');
        input.focus();
      },
    };

    // In a form, the form holds the value (Form spec, Field binds).
    field.bindValue({
      value: props.value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      toField: (value) =>
        typeof value === 'number' || Array.isArray(value)
          ? (value as SliderValue)
          : undefined,
      // Without a default it shows its minimum, so its form holds that: a
      // required slider nobody moved isn't empty.
      markupDefault: () => range().min,
      kind: 'text',
      defaultTrigger: 'change',
      isFocusWithin: focusWithin.isFocusWithin,
      holdsFocus: focusWithin.holdsFocus,
      focusTarget: () => inputElement(0),
      submitControls: () =>
        values().flatMap((_value, index) => {
          const element = inputElement(index);
          return element ? [element] : [];
        }),
      isControlSubmitted: false,
    });

    // Form reset goes back to the default, as every field's does: the
    // value it mounted with, for a controlled one without a default. It
    // reports `valueChange` and no commit (UI SDK).
    let initial: SliderValue | undefined;
    ctx.effect(() => {
      initial ??= reported();
    });
    elementEffect(
      ctx,
      () => inputElement(0),
      (element) => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const onReset = (resetEvent: Event) => {
          owed.clear();
          ctx.batch(() => {
            resetAsked(
              props.value,
              {
                change: changeOf('reset', resetEvent),
                fallback: initial,
                isEqual: sameValue,
              },
              noteReset,
            );
          });
          // The native reset runs after this event and puts back each
          // input's value attribute, so the values are written again after.
          clearTimeout(timer);
          timer = setTimeout(writeInputs);
        };
        const stopReset = followForm(element, { reset: onReset });
        return () => {
          stopReset();
          clearTimeout(timer);
        };
      },
    );

    /** The agent bridge's `setValue`: a number, or one number per thumb. */
    const setFromAgent = (value: unknown) => {
      const asked = Array.isArray(value) ? value : [value];
      const current = values();
      if (asked.length !== current.length) return false;
      const next = valuesOf(isArray() ? asked : asked[0], range());
      const isSet = changeNow(next, () => changeOf('action'));
      return isSet || sameValues(next, current);
    };

    // Part props. Named and indexed parts of one thumb get the same props;
    // connect() writes the named ones, connectItem() the indexed ones.
    const orientation = () =>
      props.orientation() === 'vertical' ? 'vertical' : 'horizontal';
    /** Field's parts, and the state attributes every part carries. */
    const shared = () => {
      const { control, ...parts } = labelling.connect();
      const state = {
        ...parts.root.attrs,
        'data-readonly': flag(isReadOnly()),
        'data-orientation': orientation(),
        'data-dragging': flag(isDragging.get()),
        'data-focus-within': flag(focusWithin.isFocusWithin()),
        'data-focus-visible': flag(focusWithin.isFocusVisible()),
      };
      return { control, parts, state };
    };
    /** A thumb's own states, on it and its input. */
    const thumbState = (index: number) => {
      const isFocused = focusedThumb() === index;
      return {
        'data-dragging': flag(isDragging.get() && active.get() === index),
        'data-hovered': flag(hoveredThumb() === index),
        'data-focused': flag(isFocused),
        // Only the inputs take focus inside, so the root's focus ring is
        // the focused thumb's.
        'data-focus-visible': flag(isFocused && focusWithin.isFocusVisible()),
      };
    };
    /**
     * A thumb's name, before the label (Resolved questions 8): its
     * `thumbLabels` entry, else a pair's start or end label.
     */
    const thumbName = (index: number, count: number): string | undefined => {
      // A list only: the attribute's JSON can be a string, whose
      // characters aren't names.
      const labels = props.thumbLabels();
      const given = Array.isArray(labels) ? labels[index] : undefined;
      if (typeof given === 'string' && given !== '') return given;
      if (count !== 2) return undefined;
      return index === 0
        ? (props.startThumbLabel() ?? 'Minimum')
        : (props.endThumbLabel() ?? 'Maximum');
    };
    // Each takes what `shared()` returned, so connect() computes it once.
    type Shared = ReturnType<typeof shared>;
    const thumbProps = (
      index: number,
      { state }: Shared = shared(),
    ): DomPartProps => ({
      attrs: { ...state, ...thumbState(index) },
      style: { '--slider-position': positionOf(values()[index]) },
      on: thumbHandlers(index),
    });
    const inputProps = (
      index: number,
      { control, state }: Shared = shared(),
    ): DomPartProps => {
      const current = values();
      const { lower, upper } = thumbBounds(current, index, range());
      const value = current[index] ?? range().min;
      const id = inputId(index);
      const name = thumbName(index, current.length);
      const labelledBy = control.attrs['aria-labelledby'];
      return {
        attrs: {
          type: 'range',
          id,
          min: String(lower),
          max: String(upper),
          step: String(range().step),
          // Not for a disabled fieldset, which disables the inputs itself
          // (Field spec, A disabled fieldset).
          disabled: flag(field.isNativelyDisabled()),
          'aria-orientation': orientation(),
          'aria-valuetext': format(value, index),
          // A named thumb is named for itself, then the label: "Minimum
          // Price".
          'aria-label': name,
          'aria-labelledby':
            name === undefined ? labelledBy : references(id, labelledBy),
          'aria-describedby': control.attrs['aria-describedby'],
          'aria-invalid': control.attrs['aria-invalid'],
          'aria-required': control.attrs['aria-required'],
          // A native range ignores `readonly`.
          'aria-readonly': isReadOnly() ? 'true' : undefined,
          ...field.submitAttrs(),
          ...state,
          ...thumbState(index),
        },
        baseStyle: OVERLAY,
        properties: { value: String(value) },
        on: inputHandlers(index),
      };
    };
    /** An indexed part's props; a key with no value is left alone. */
    const itemProps = (part: string, key: string): DomPartProps => {
      const index = indexOfKey(key);
      if (index === -1 || index >= values().length) return { attrs: {} };
      return part === 'indexedInput' ? inputProps(index) : thumbProps(index);
    };

    // Item props are cached: the state they read is watched, and a change
    // writes every indexed part again, since a slider has a few (Splitter).
    // The attributes they copy from Field and the state are one string.
    const attrsKey = (attrs: Readonly<Record<string, string | undefined>>) =>
      Object.entries(attrs)
        .map(([name, value]) => (value === undefined ? '' : `${name}=${value}`))
        .join('\n');
    const itemState = ctx.memo(
      () => {
        const { control, state } = shared();
        return [
          values(),
          range(),
          formatter(),
          props.getValueText(),
          active.get(),
          focusedThumb(),
          hoveredThumb(),
          attrsKey({ ...control.attrs, ...state, ...field.submitAttrs() }),
          field.isNativelyDisabled(),
          props.thumbLabels(),
          props.startThumbLabel(),
          props.endThumbLabel(),
          ctx.ids.root,
          ctx.ids.input,
          ctx.ids.endInput,
        ] as const;
      },
      (...state) => state,
    );
    ctx.watchItems(() => (indexedParts.size === 0 ? null : itemState()));

    // Three thumbs or more without names read alike, as the label alone
    // (Resolved questions 8).
    if (isDevelopmentMode) {
      const isUnnamed = () => {
        const count = values().length;
        if (count < 3) return false;
        for (let index = 0; index < count; index++) {
          if (thumbName(index, count) === undefined) return true;
        }
        return false;
      };
      let hasWarned = false;
      const check = () => {
        if (hasWarned || !isUnnamed()) return;
        hasWarned = true;
        warn(
          `slider: ${values().length} thumbs without a name in thumbLabels ` +
            "read alike, as the slider's label alone. Give each thumb a " +
            'name in thumbLabels.',
        );
      };
      ctx.effect(check);
      ctx.watch(isUnnamed, check);
    }

    return {
      field: labelling,
      range,
      values,
      reported,
      text,
      format,
      /** The value alone, without `getValueText`. */
      formatter,
      isArray,
      inputId,
      isDragging: () => isDragging.get(),
      focusWithin,
      focusedThumb,
      shared,
      thumbProps,
      inputProps,
      itemProps,
      trackHandlers,
      labelHandlers,
      setFromAgent,
      follow(next: SliderFollower) {
        follower = next;
      },
    };
  },
  expose({ props, api }) {
    return {
      value: api.reported(),
      isDragging: api.isDragging(),
      focusedThumb: api.focusedThumb(),
      isDisabled: api.field.api.isDisabled(),
      isReadOnly: api.field.api.isReadOnly(),
      isRequired: props.isRequired(),
      isInvalid: api.field.api.isInvalid(),
      isErrorShown: api.field.api.isErrorShown(),
    };
  },
  connect({ api }) {
    const common = api.shared();
    const { control, parts, state } = common;
    const values = api.values();
    const range = api.range();
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    const positions = values.map((value) => `${percentOf(value, range)}%`);
    const last = positions.length - 1;
    const labelledBy = control.attrs['aria-labelledby'];

    return {
      root: {
        attrs: {
          id: control.attrs.id,
          role: 'group',
          'aria-labelledby': labelledBy,
          'aria-describedby': control.attrs['aria-describedby'],
          ...state,
        },
        // Each thumb's position by index too, so a style can place what
        // lies between two thumbs (Resolved questions 11).
        style: {
          '--slider-start': last > 0 ? positions[0] : '0%',
          '--slider-end': positions[last],
          ...Object.fromEntries(
            positions.map((position, index) => [
              `--slider-position-${index}`,
              position,
            ]),
          ),
        },
      } satisfies DomPartProps,
      label: {
        ...parts.label,
        attrs: { ...parts.label.attrs, for: undefined, ...state },
        on: api.labelHandlers,
      } satisfies DomPartProps,
      output: {
        attrs: {
          for: values.map((_value, index) => api.inputId(index)).join(' '),
          'aria-live': 'off',
          ...state,
        },
        properties: { textContent: api.text() },
      },
      track: {
        attrs: state,
        on: api.trackHandlers,
      } satisfies DomPartProps,
      fill: { attrs: state },
      thumb: api.thumbProps(0, common),
      input: api.inputProps(0, common),
      endThumb: api.thumbProps(1, common),
      endInput: api.inputProps(1, common),
      description: withState(parts.description),
      error: withState(parts.error),
      errorText: withState(parts.errorText),
    };
  },
  connectItem({ api }, part, key) {
    return api.itemProps(part, key);
  },
  // The agent bridge's slider (agent bridge spec, Components): a number, or
  // one number per thumb, refused out of range and moved onto the step.
  agent: {
    kind: 'slider',
    state: {
      value: (state) => state.value,
      min: (_state, api) => api.range().min,
      max: (_state, api) => api.range().max,
      step: (_state, api) => api.range().step,
    },
    actions: {
      setValue: {
        args: ['number'],
        run: (api, [value]) => api.setFromAgent(value),
      },
    },
  },
});
