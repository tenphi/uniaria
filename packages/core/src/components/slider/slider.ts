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
 * Slider, from the approved spec (`./spec.md`): a number, or a range of two,
 * picked by moving thumbs along a track. Each thumb holds a native range
 * input that takes focus and the keys, submits the value and lets a phone's
 * screen reader adjust it; the thumbs and the fill are placed by the
 * consumer from CSS variables the binder writes, so a drag renders nothing.
 * Field gives the group its label, description, error and form binding.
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

import { canonicalLocale } from '../../collections';
import {
  changeOf,
  createDrag,
  createFocus,
  createFocusWithin,
  createHover,
  isRtl,
  localeOf,
  mergeHandlers,
  modalityTrackerFor,
  partEffect,
  partElement,
  watchLanguage,
} from '../../dom';
import type { DomHandlers, DomPartProps, DragDetail } from '../../dom';
import { onFormReset } from '../../dom/form-reset';
import { createPendingCommit } from '../../dom/pending-commit';
import type { ChangeOptions, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { formFieldProps, readFormProps } from '../field/binding';
import {
  labelControl,
  labellingProps,
  validityProps,
} from '../field/labelling';
import { formLink } from '../form/link';
import type { SliderValue } from './values';
import {
  displayOptions,
  isRangeValue,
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

export type { SliderRange, SliderValue } from './values';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter(Boolean).join(' ') || undefined;

/**
 * The inline styles that lay an input invisibly over its thumb, out of the
 * pointer's way (Resolved questions 3). Written only where the consumer
 * set none inline.
 */
const OVERLAY: Readonly<Record<string, string>> = {
  position: 'absolute',
  inset: '0',
  width: '100%',
  height: '100%',
  margin: '0',
  opacity: '0',
  'pointer-events': 'none',
};

const THUMBS = ['thumb', 'endThumb'] as const;
const INPUTS = ['input', 'endInput'] as const;

/** Formatter options as a key that is equal for equal options. */
const optionsKey = (options: Intl.NumberFormatOptions): string =>
  JSON.stringify(
    Object.entries(options ?? {})
      .filter(([, value]) => value !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );

/** A drag in progress, from the press on a thumb or the track. */
interface Gesture {
  /** The dragged thumb; `null` while a press on stacked thumbs waits. */
  index: number | null;
  readonly stack: readonly number[];
  /** How far the press was from its thumb's value, kept as it moves. */
  readonly offset: number;
  /** The values before the press, which Escape puts back. */
  readonly start: readonly number[];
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
  links: [formLink],
  props: {
    // A number for one thumb, a pair for a range: JSON in the attribute
    // (`default-value="[20, 80]"`). Unset, the minimum.
    value: bindable<SliderValue | undefined>(undefined, { type: 'json' }),
    minValue: prop(0),
    maxValue: prop(100),
    step: prop(1),
    pageStep: prop<number | undefined>(undefined, { type: 'number' }),
    minStepsBetweenThumbs: prop(0),
    orientation: prop<'horizontal' | 'vertical'>('horizontal'),
    formatOptions: prop<Intl.NumberFormatOptions>({}, { attribute: false }),
    locale: prop<string | undefined>(undefined, { type: 'string' }),
    startThumbLabel: prop<string | undefined>(undefined, { type: 'string' }),
    endThumbLabel: prop<string | undefined>(undefined, { type: 'string' }),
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
    const isRange = () => isRangeValue(props.value.get());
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
      () => [values(), isRange()] as const,
      (current, isPair) => shapeOf(current, isPair),
    );
    const sameValue = (a: unknown, b: unknown) =>
      sameValues(valuesOf(a, range()), valuesOf(b, range()));

    // The value text, in the input's language once it is attached. The
    // server formats for `en-US`.
    const inherited = ctx.state('en-US');
    partEffect(ctx, 'root', (root) => {
      const read = () => inherited.set(localeOf(root) ?? 'en-US');
      read();
      return watchLanguage(root.ownerDocument, () => ctx.batch(read));
    });
    const locale = () => canonicalLocale(props.locale()) ?? inherited.get();
    const options = ctx.memo(
      () => [optionsKey(props.formatOptions()), range().step] as const,
      (key, step): Intl.NumberFormatOptions => {
        const given = Object.fromEntries(
          JSON.parse(key) as [string, unknown][],
        ) as Intl.NumberFormatOptions;
        const defaults = new Intl.NumberFormat('en-US', given).resolvedOptions()
          .maximumFractionDigits;
        return displayOptions(given, step, defaults ?? 0);
      },
    );
    const formatter = ctx.memo(
      () => [locale(), options()] as const,
      (tag, formatOptions) => new NumberFormatter(tag, formatOptions),
    );
    const format = (value: number) => formatter().format(value);
    /** The output's text: the value, or the range as one ("$20 – $80"). */
    const text = () => {
      const current = values();
      const [low = 0, high = low] = current;
      if (current.length < 2) return format(low);
      // Intl reads equal ends as "~$20".
      if (low === high) return `${format(low)} – ${format(high)}`;
      return formatter().formatRange(low, high);
    };

    const isDragging = ctx.state(false);
    /** The dragged thumb, by the pointer or a held key. */
    const active = ctx.state<number | null>(null);

    const inputElement = (index: number) =>
      partElement(ctx, INPUTS[index] ?? 'input') as HTMLInputElement | null;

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

    /** Asks for new values; whether they took. */
    const setValues = (next: readonly number[], change: ChangeOptions) => {
      if (sameValues(next, values())) return false;
      return props.value.set(shapeOf(next, isRange()), change);
    };
    /**
     * Reports `valueCommit`, with the change's details, when the values
     * differ from where they started.
     */
    const commit = (start: readonly number[], change: ChangeOptions) => {
      if (sameValues(start, values())) return;
      ctx.emit('valueCommit', reported(), change);
    };
    // A change that commits at once waits for a controlled value to arrive.
    const pending = createPendingCommit(ctx, {
      read: values,
      isSame: sameValues,
    });
    /** Asks for `next` and commits it once it took: an adjustment, an action. */
    const changeNow = (
      next: readonly number[],
      change: () => ChangeOptions,
    ): boolean => {
      pending.clear();
      if (sameValues(next, values())) return false;
      const isTaken = setValues(next, change());
      pending.after(next, isTaken, props.value.isControlled(), () =>
        ctx.emit('valueCommit', reported(), change()),
      );
      return isTaken;
    };

    // Keys: each press moves a thumb, and commits once the key comes up or
    // focus leaves, so a held key commits once (UI SDK).
    let keys: {
      start: readonly number[];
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
      commit(held.start, changeOf('step', event ?? held.event));
    };
    const onKeyDown = (index: number) => (event: KeyboardEvent) => {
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
        pending.clear();
        keys = { start: current, thumb: index, event };
        isDragging.set(true);
        active.set(index);
      }
      keys.event = event;
      setValues(
        moveThumb(current, index, target, range()),
        changeOf('step', event),
      );
    };

    // A phone's screen reader sets the input and fires `input`: the value
    // follows and commits at once (UI SDK).
    const onInput = (index: number) => (event: Event) => {
      const input = event.target as HTMLInputElement | null;
      if (!input || input !== inputElement(index)) return;
      const target = Number(input.value);
      if (!isLocked() && Number.isFinite(target)) {
        changeNow(moveThumb(values(), index, target, range()), () =>
          changeOf('input', event, input),
        );
      }
      // What didn't take, read-only or controlled, goes back on the element.
      writeInputs();
    };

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

    /** The thumb whose part holds `target`, if any. */
    const thumbAt = (target: EventTarget | null): number | null => {
      if (!(target instanceof Node)) return null;
      const count = values().length;
      for (let index = count - 1; index >= 0; index--) {
        const thumb = partElement(ctx, THUMBS[index] ?? 'thumb');
        if (thumb?.contains(target)) return index;
      }
      return null;
    };

    /** Focuses a thumb's input as a press does: no ring, no scrolling. */
    const focusThumb = (index: number) => {
      const input = inputElement(index);
      if (input && input.ownerDocument.activeElement !== input) {
        input.focus({ preventScroll: true });
      }
    };

    const finish = (current: Gesture, isCanceled: boolean, event?: Event) => {
      if (gesture !== current) return;
      gesture = null;
      current.stop();
      isDragging.set(false);
      active.set(null);
      if (isCanceled) {
        setValues(current.start, changeOf('drag', event));
        return;
      }
      commit(current.start, changeOf(current.reason, event));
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
      pending.clear();
      const pressed = valueAt(event.clientX, event.clientY);
      if (pressed === null) return false;
      const current = values();
      const pressedThumb = thumbAt(event.target);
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
          setValues(
            moveThumb(current, index, pressed, range()),
            changeOf('press', event),
          );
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
        start: current,
        reason: pressedThumb === null ? 'press' : 'drag',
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
        moveThumb(values(), current.index, target, range()),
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

    // The thumbs drag on touch instead of scrolling, unless the consumer
    // set a `touch-action` of their own.
    for (const part of THUMBS) {
      partEffect(ctx, part, (element) => {
        if (element.style.touchAction !== '') return;
        element.style.touchAction = 'none';
        return () => {
          if (element.style.touchAction === 'none') {
            element.style.removeProperty('touch-action');
          }
        };
      });
    }
    // Each input lies invisibly over its thumb, where the consumer set no
    // inline value of their own.
    for (const part of INPUTS) {
      partEffect(ctx, part, (element) => {
        const written: string[] = [];
        for (const [name, value] of Object.entries(OVERLAY)) {
          if (element.style.getPropertyValue(name) !== '') continue;
          element.style.setProperty(name, value);
          written.push(name);
        }
        return () => {
          for (const name of written) {
            if (element.style.getPropertyValue(name) === OVERLAY[name]) {
              element.style.removeProperty(name);
            }
          }
        };
      });
    }

    const focusWithin = createFocusWithin(ctx, { part: 'root' });
    const focus = INPUTS.map((part) => createFocus(ctx, part));
    const hover = THUMBS.map((part) => createHover(ctx, { part, isDisabled }));
    const focusedThumb = (): 0 | 1 | null =>
      focus[0]?.isFocused() ? 0 : focus[1]?.isFocused() ? 1 : null;

    const inputHandlers = INPUTS.map((_part, index): DomHandlers =>
      mergeHandlers(focus[index]?.handlers ?? {}, {
        keydown: onKeyDown(index),
        keyup: (event) => endKeys(event),
        focusout: (event) => endKeys(event),
        input: onInput(index),
      }),
    );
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
      kind: 'text',
      defaultTrigger: 'change',
      isFocusWithin: focusWithin.isFocusWithin,
      focusTarget: () => inputElement(0),
      submitControls: () =>
        INPUTS.flatMap((part) => {
          const element = partElement(ctx, part);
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
    partEffect(ctx, 'input', (element) => {
      const form = (element as HTMLInputElement).form;
      if (!form) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const onReset = (resetEvent: Event) => {
        ctx.batch(() => {
          props.value.reset({
            change: changeOf('reset', resetEvent),
            fallback: initial,
            isEqual: sameValue,
          });
        });
        // The native reset runs after this event and puts back each
        // input's value attribute, so the values are written again after.
        clearTimeout(timer);
        timer = setTimeout(writeInputs);
      };
      const stopReset = onFormReset(form, onReset);
      return () => {
        stopReset();
        clearTimeout(timer);
      };
    });

    /** The agent bridge's `setValue`: a number, or a pair for a range. */
    const setFromAgent = (value: unknown) => {
      const asked = Array.isArray(value) ? value : [value];
      const current = values();
      if (asked.length !== current.length) return false;
      const next = valuesOf(isRange() ? asked : asked[0], range());
      const isSet = changeNow(next, () => changeOf('action'));
      return isSet || sameValues(next, current);
    };

    return {
      field: labelling,
      range,
      values,
      reported,
      text,
      format,
      isRange,
      isDragging: () => isDragging.get(),
      active: () => active.get(),
      focus,
      hover,
      focusWithin,
      focusedThumb,
      inputHandlers,
      trackHandlers,
      labelHandlers,
      setFromAgent,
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
  connect({ props, ids, api }) {
    const { control, ...parts } = api.field.connect();
    const values = api.values();
    const range = api.range();
    const isPair = values.length > 1;
    const isReadOnly = api.field.api.isReadOnly();
    // Not for a disabled fieldset, which disables the inputs itself (Field
    // spec, A disabled fieldset).
    const isNativelyDisabled = api.field.api.isNativelyDisabled();
    const orientation =
      props.orientation() === 'vertical' ? 'vertical' : 'horizontal';
    const isDragging = api.isDragging();
    const active = api.active();
    const fieldState = parts.root.attrs;
    const state = {
      ...fieldState,
      'data-readonly': flag(isReadOnly),
      'data-orientation': orientation,
      'data-dragging': flag(isDragging),
      'data-focus-within': flag(api.focusWithin.isFocusWithin()),
      'data-focus-visible': flag(api.focusWithin.isFocusVisible()),
    };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    /** A thumb's own states, on it and its input. */
    const thumbState = (index: number) => ({
      'data-dragging': flag(isDragging && active === index),
      'data-hovered': flag(api.hover[index]?.isHovered() ?? false),
      'data-focused': flag(api.focus[index]?.isFocused() ?? false),
      'data-focus-visible': flag(api.focus[index]?.isFocusVisible() ?? false),
    });
    const positions = values.map((value) => `${percentOf(value, range)}%`);
    const labelledBy = control.attrs['aria-labelledby'];
    const inputIds = [ids.input, ...(isPair ? [ids.endInput] : [])];
    const submit = api.field.api.submitAttrs();

    const thumb = (index: number): DomPartProps => ({
      attrs: { ...state, ...thumbState(index) },
      style: { '--slider-position': positions[index] },
      on: api.hover[index]?.handlers,
    });
    const input = (index: number): DomPartProps => {
      const id = index === 0 ? ids.input : ids.endInput;
      const { lower, upper } = thumbBounds(values, index, range);
      const value = values[index] ?? range.min;
      return {
        attrs: {
          type: 'range',
          id,
          min: String(lower),
          max: String(upper),
          step: String(range.step),
          disabled: flag(isNativelyDisabled),
          'aria-orientation': orientation,
          'aria-valuetext': api.format(value),
          // A range's thumb is named for itself, then the label:
          // "Minimum Price".
          'aria-label': isPair
            ? index === 0
              ? (props.startThumbLabel() ?? 'Minimum')
              : (props.endThumbLabel() ?? 'Maximum')
            : undefined,
          'aria-labelledby': isPair ? references(id, labelledBy) : labelledBy,
          'aria-describedby': control.attrs['aria-describedby'],
          'aria-invalid': control.attrs['aria-invalid'],
          'aria-required': control.attrs['aria-required'],
          // A native range ignores `readonly`.
          'aria-readonly': isReadOnly ? 'true' : undefined,
          ...submit,
          ...state,
          ...thumbState(index),
        },
        properties: { value: String(value) },
        on: api.inputHandlers[index],
      };
    };

    return {
      root: {
        attrs: {
          id: control.attrs.id,
          role: 'group',
          'aria-labelledby': labelledBy,
          'aria-describedby': control.attrs['aria-describedby'],
          ...state,
        },
        style: {
          '--slider-start': isPair ? positions[0] : '0%',
          '--slider-end': positions[isPair ? 1 : 0],
        },
      } satisfies DomPartProps,
      label: {
        ...parts.label,
        attrs: { ...parts.label.attrs, for: undefined, ...state },
        on: api.labelHandlers,
      } satisfies DomPartProps,
      output: {
        attrs: {
          for: inputIds.join(' '),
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
      thumb: thumb(0),
      input: input(0),
      endThumb: thumb(1),
      endInput: input(1),
      description: withState(parts.description),
      error: withState(parts.error),
      errorText: withState(parts.errorText),
    };
  },
  // The agent bridge's slider (agent bridge spec, Components): a number, or
  // a pair for a range, refused out of range and moved onto the step.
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
