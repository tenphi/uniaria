/*
 * Portions adapted from React Spectrum (useNumberField.ts, useSpinButton.ts,
 * useFormattedTextField.ts, useNumberFieldState.ts):
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR REPRESENTATIONS OF ANY KIND, either express or implied. See
 * the License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * NumberInput, from the composition spec (`../composition.md`, NumberInput):
 * NumberField without Field and without a form value. TextInput composed on
 * a native `<input type="text">`, Button composed twice for the steppers,
 * and `@internationalized/number` to parse and format. Each edit is checked
 * before the browser applies it; the text is committed on blur, on Enter
 * and after a paste that replaces it, and stepped by the arrow and page
 * keys, Home and End, the buttons held down and the wheel. It has no
 * labelling: `labelledBy` points at the label of the behavior around it
 * (NumberField's Field, a slider's), for the input and the buttons' names.
 * Modelled on React Aria's `useNumberField`
 * (`references/react-spectrum/packages/react-aria/src/numberfield/`).
 *
 * A disabled `<fieldset>` around it disables it as `isDisabled` does
 * (Field spec, A disabled fieldset; owner, 2026-12-08, #362): no steps,
 * keys, wheel or agent actions, and `data-disabled`. The input's native
 * `disabled` stays the `isDisabled` prop's: the browser disables it in the
 * set, and enables it again at once.
 */

import { NumberFormatter, NumberParser } from '@internationalized/number';

import {
  announce,
  changeOf,
  clearAnnouncer,
  createFieldsetDisabled,
  createRepeatPress,
  isAndroid,
  isComposing,
  isIOS,
  isIPhone,
  localeOf,
  watchLanguage,
  mergeHandlers,
  partEffect,
  partElement,
} from '../../dom';
import { canonicalLocale } from '../../collections';
import type { DomHandlers, DomPartProps, PressEvent } from '../../dom';
import { onFormReset } from '../../dom/form-reset';
import type { ChangeOptions } from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { NO_ITEM_PARTS, button } from '../button/button';
import { textInput } from '../text-input/text-input';
import { addDecimal, clamp, roundToStepPrecision, snapToStep } from './number';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Elements inside the wrapper that keep their own press. */
const CONTROLS =
  'a[href], button, input, select, textarea, label, [contenteditable], [tabindex]';

/** VoiceOver reads a hyphen-minus next to a currency sign as nothing. */
const MINUS = '−';

type Platform = 'iphone' | 'android' | 'ios' | 'other';
type Direction = 1 | -1;

/** A number prop; `NaN` (an attribute that isn't a number) is unset. */
const numberOr = (value: number | undefined): number | undefined =>
  value === undefined || Number.isNaN(value) ? undefined : value;

/** Format options as a key, so a new object with the same options is equal. */
const optionsKey = (options: Intl.NumberFormatOptions): string =>
  JSON.stringify(
    Object.entries(options)
      .filter(([, value]) => value !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );

/**
 * The text an edit would leave (React Aria's `useFormattedTextField`):
 * `undefined` for an edit that is always allowed, `null` for one whose result
 * can't be known.
 */
function nextText(
  input: HTMLInputElement,
  event: InputEvent,
): string | null | undefined {
  const { value } = input;
  const start = input.selectionStart ?? value.length;
  const end = input.selectionEnd ?? value.length;
  switch (event.inputType) {
    case 'historyUndo':
    case 'historyRedo':
    case 'insertLineBreak':
      return undefined;
    case 'deleteContent':
    case 'deleteByCut':
    case 'deleteByDrag':
      return value.slice(0, start) + value.slice(end);
    case 'deleteContentForward':
      return start === end
        ? value.slice(0, start) + value.slice(end + 1)
        : value.slice(0, start) + value.slice(end);
    case 'deleteContentBackward':
      return start === end
        ? value.slice(0, Math.max(start - 1, 0)) + value.slice(start)
        : value.slice(0, start) + value.slice(end);
    case 'deleteSoftLineBackward':
    case 'deleteHardLineBackward':
      return value.slice(start);
    default:
      // Word and line deletions (Ctrl or Option with Backspace or Delete)
      // leave text the input checks after the edit, as for any other.
      if (event.inputType.startsWith('delete')) return undefined;
      return event.data === null
        ? null
        : value.slice(0, start) + event.data + value.slice(end);
  }
}

export const numberInput = defineBehavior({
  name: 'number-input',
  parts: ['root', 'input', 'increment', 'decrement'],
  props: {
    // `null` when empty. A composer's element may adopt the input's text as
    // the value, which arrives as a string: `committed()` parses it for the
    // locale.
    value: bindable<number | null>(null, { type: 'number' }),
    minValue: prop<number | undefined>(undefined, { type: 'number' }),
    maxValue: prop<number | undefined>(undefined, { type: 'number' }),
    step: prop<number | undefined>(undefined, { type: 'number' }),
    pageStep: prop<number | undefined>(undefined, { type: 'number' }),
    formatOptions: prop<Intl.NumberFormatOptions>({}, { attribute: false }),
    locale: prop<string | undefined>(undefined, { type: 'string' }),
    isWheelDisabled: prop(false),
    isDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    // The buttons' whole names; without them "Increase" and "Decrease"
    // followed by `labelledBy` (NumberField spec, Resolved questions 2).
    incrementLabel: prop<string | undefined>(undefined, { type: 'string' }),
    decrementLabel: prop<string | undefined>(undefined, { type: 'string' }),
    // Without it, "Number field" in English and none in other languages, so
    // a screen reader says its own role word there.
    roleDescription: prop<string | undefined>(undefined, { type: 'string' }),
    // Ids of what names the number: the input's `aria-labelledby`, and the
    // end of the buttons' default names.
    labelledBy: prop<string | undefined>(undefined, { type: 'string' }),
  },
  events: {
    focusChange: event<boolean>(),
  },
  setup(ctx) {
    const { props } = ctx;
    // Its own `isDisabled`, or a disabled fieldset around it (Field spec, A
    // disabled fieldset): the input itself is the browser's, so TextInput
    // takes the prop alone.
    const isInDisabledFieldset = createFieldsetDisabled(
      ctx,
      () => partElement(ctx, 'root') ?? partElement(ctx, 'input'),
    );
    const isDisabled = () => props.isDisabled() || isInDisabledFieldset();
    const isReadOnly = () => props.isReadOnly();
    const min = () => numberOr(props.minValue());
    const max = () => numberOr(props.maxValue());
    const step = () => {
      const value = numberOr(props.step());
      return value !== undefined && value > 0 ? value : undefined;
    };

    // The input's language and the phone it is on, once it is attached. The
    // server formats for `en-US` and writes the keyboard Android would get.
    const inherited = ctx.state('en-US');
    const platform = ctx.state<Platform | undefined>(undefined);
    partEffect(ctx, 'input', (input) => {
      const view = input.ownerDocument.defaultView;
      const read = () => inherited.set(localeOf(input) ?? 'en-US');
      read();
      const stopWatching = watchLanguage(input.ownerDocument, () =>
        ctx.batch(read),
      );
      if (!view) return stopWatching;
      platform.set(
        isIPhone(view)
          ? 'iphone'
          : isAndroid(view)
            ? 'android'
            : isIOS(view)
              ? 'ios'
              : 'other',
      );
      return stopWatching;
    });
    const locale = () => canonicalLocale(props.locale()) ?? inherited.get();

    // Digits typed in another numbering system stay in it (React Aria).
    const typedSystem = ctx.state<string | undefined>(undefined);
    const options = ctx.memo(
      () => [optionsKey(props.formatOptions())] as const,
      (key): Intl.NumberFormatOptions =>
        Object.fromEntries(JSON.parse(key) as [string, unknown][]),
    );
    // A copy each: the parser writes into the options it is given.
    const parser = ctx.memo(
      () => [locale(), options()] as const,
      (tag, formatOptions) => new NumberParser(tag, { ...formatOptions }),
    );
    const formatter = ctx.memo(
      () => [locale(), options(), typedSystem.get()] as const,
      (tag, formatOptions, numberingSystem) =>
        new NumberFormatter(
          tag,
          numberingSystem
            ? { ...formatOptions, numberingSystem }
            : formatOptions,
        ),
    );
    const resolved = ctx.memo(
      () => [formatter()] as const,
      (current) => current.resolvedOptions(),
    );
    const format = (value: number | null) =>
      value === null ? '' : formatter().format(value);
    const isPartial = (text: string) =>
      parser().isValidPartialNumber(text, min(), max());

    /**
     * A value as the field reads it: adopted markup text arrives as a
     * string, parsed here, so it follows the locale the input turns out to
     * have.
     */
    const numberOf = (raw: unknown, current: NumberParser): number | null => {
      const value =
        typeof raw === 'string' ? (raw.trim() ? current.parse(raw) : NaN) : raw;
      return typeof value === 'number' && !Number.isNaN(value) ? value : null;
    };
    // The committed value.
    const committed = ctx.memo(
      () => [props.value.get() as unknown, parser()] as const,
      numberOf,
    );

    // Bumped to write the parts again where the element and the state may
    // differ: after a form reset, and after a value the consumer didn't take.
    const resync = ctx.state(0);
    const writeAgain = () => resync.set(resync.get() + 1);
    /**
     * Reports a new value. A controlled value the consumer didn't take, or a
     * cancelled one, goes back after.
     */
    const report = (value: number | null, change: ChangeOptions) => {
      if (!props.value.set(value, change) || props.value.isControlled()) {
        writeAgain();
      }
    };

    // The text typed since the last commit; without one the input shows the
    // committed value. A new value, locale or format shows it again.
    const draft = ctx.state<string | undefined>(undefined);
    const text = () => draft.get() ?? format(committed());
    ctx.watch(committed, () => draft.set(undefined));
    ctx.watch(options, () => draft.set(undefined));
    ctx.watch(locale, () => {
      ctx.batch(() => {
        draft.set(undefined);
        typedSystem.set(undefined);
      });
    });
    const typed = ctx.memo(
      () => [text(), parser()] as const,
      (current, currentParser) =>
        current.trim() ? currentParser.parse(current) : NaN,
    );

    // A step is `step`, else 1, or 1% for percentages; a page 10 steps.
    const stepSize = () =>
      step() ?? (resolved().style === 'percent' ? 0.01 : 1);
    const pageSize = () => {
      const page = numberOr(props.pageStep());
      return page !== undefined && page > 0
        ? page
        : roundToStepPrecision(stepSize() * 10, stepSize());
    };
    const snap = (value: number) => {
      const size = step();
      return size === undefined
        ? clamp(value, min(), max())
        : snapToStep(value, min(), max(), size);
    };

    /** Whether a step from the typed text would change it (React Aria). */
    const canStep = (direction: Direction) => {
      if (isDisabled() || isReadOnly()) return false;
      const value = typed();
      const bound = direction > 0 ? max() : min();
      if (Number.isNaN(value) || bound === undefined) return true;
      const snapped = snapToStep(value, min(), max(), stepSize());
      if (direction > 0 ? snapped > value : snapped < value) return true;
      const next = addDecimal(value, direction * stepSize());
      return direction > 0 ? next <= bound : next >= bound;
    };

    /** Where a step goes from the typed text (React Aria's `safeNextStep`). */
    const target = (direction: Direction, size: number) => {
      const value = typed();
      const unit = stepSize();
      if (Number.isNaN(value)) {
        const start = (direction > 0 ? min() : max()) ?? 0;
        return snapToStep(start, min(), max(), unit);
      }
      // Off the step, the next step that way comes first.
      const snapped = snapToStep(value, min(), max(), unit);
      if (
        size === unit &&
        (direction > 0 ? snapped > value : snapped < value)
      ) {
        return snapped;
      }
      return snapToStep(
        addDecimal(value, direction * size),
        min(),
        max(),
        unit,
      );
    };

    const say = (message: string) => {
      const document = partElement(ctx, 'input')?.ownerDocument;
      if (!document) return;
      clearAnnouncer('assertive', document);
      announce(message.replace('-', MINUS), { document });
    };

    /**
     * Shows `value` and reports it, for a commit or a step, and announces
     * the new text when it isn't what was typed.
     */
    const settle = (
      value: number | null,
      before: string,
      change: ChangeOptions,
    ) => {
      const after = format(value);
      ctx.batch(() => {
        draft.set(undefined);
        if (!Object.is(value, committed())) report(value, change);
      });
      if (after !== before) say(after);
    };

    /** Commits typed or pasted text (spec → Value, Commit). */
    const commit = (input: string, change: ChangeOptions) => {
      if (!input.trim()) return settle(null, input, change);
      const value = parser().parse(input);
      if (Number.isNaN(value)) return settle(committed(), input, change);
      settle(shown(snap(value)), input, change);
    };
    /**
     * Rounded to the precision the format shows, so the value is what the
     * field displays, and still in range: rounding up past `maxValue` (20
     * typed, a 10.5 maximum, whole numbers shown) takes the last shown value
     * inside it instead.
     */
    const shown = (value: number) => {
      const read = (next: number) => parser().parse(format(next));
      const rounded = read(value);
      const { maximumFractionDigits, style } = resolved();
      const unit =
        10 ** -((maximumFractionDigits ?? 3) + (style === 'percent' ? 2 : 0));
      const low = min();
      const high = max();
      let inside = rounded;
      if (high !== undefined && rounded > high) {
        inside = read(Math.floor(high / unit) * unit);
      } else if (low !== undefined && rounded < low) {
        inside = read(Math.ceil(low / unit) * unit);
      }
      const isInRange =
        (high === undefined || inside <= high) &&
        (low === undefined || inside >= low);
      return isInRange ? inside : value;
    };
    // Untouched text is never judged: a consumer's value stays as given.
    const commitDraft = (event: Event) => {
      const current = draft.get();
      if (current !== undefined) commit(current, changeOf('commit', event));
    };

    const stepBy = (direction: Direction, size: number, event: unknown) => {
      if (!canStep(direction)) return false;
      settle(target(direction, size), text(), changeOf('step', event));
      return true;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isComposing(event)) return;
      if (isDisabled() || isReadOnly()) return;
      // Enter commits and still submits the form.
      if (event.key === 'Enter') return commitDraft(event);
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }
      switch (event.key) {
        case 'ArrowUp':
          stepBy(1, stepSize(), event);
          break;
        case 'ArrowDown':
          stepBy(-1, stepSize(), event);
          break;
        case 'PageUp':
          stepBy(1, pageSize(), event);
          break;
        case 'PageDown':
          stepBy(-1, pageSize(), event);
          break;
        case 'Home': {
          // Without that bound the caret moves, as in any text box.
          const low = min();
          if (low === undefined) return;
          settle(low, text(), changeOf('step', event));
          break;
        }
        case 'End': {
          const high = max();
          if (high === undefined) return;
          settle(
            snapToStep(high, min(), max(), stepSize()),
            text(),
            changeOf('step', event),
          );
          break;
        }
        default:
          return;
      }
      event.preventDefault();
    };

    // TextInput holds the value back mid-composition. An invalid
    // composition is undone at its end: Chromium doesn't let one be
    // cancelled (crbug 1022204).
    let beforeComposition:
      { value: string; start: number | null; end: number | null } | undefined;
    const type = (value: string) => {
      ctx.batch(() => {
        draft.set(value);
        if (value.trim()) {
          typedSystem.set(parser().getNumberingSystem(value));
        }
      });
    };
    const onCompositionStart = (event: CompositionEvent) => {
      const input = event.target as HTMLInputElement;
      beforeComposition = {
        value: input.value,
        start: input.selectionStart,
        end: input.selectionEnd,
      };
    };
    const onCompositionEnd = (event: CompositionEvent) => {
      const input = event.target as HTMLInputElement;
      if (isPartial(input.value)) return type(input.value);
      if (!beforeComposition) return;
      const { value, start, end } = beforeComposition;
      input.value = value;
      input.setSelectionRange(start, end);
      type(value);
      editing.api.revert();
    };

    // A paste over all the text is committed at once, so pasting
    // `$1,234.50` works though its partial steps wouldn't (React Aria).
    const onPaste = (event: ClipboardEvent) => {
      if (event.defaultPrevented) return;
      if (isDisabled() || isReadOnly()) return;
      const input = event.target as HTMLInputElement;
      const selected = (input.selectionEnd ?? 0) - (input.selectionStart ?? 0);
      if (selected !== input.value.length) return;
      event.preventDefault();
      const pasted = event.clipboardData?.getData('text/plain').trim() ?? '';
      if (pasted) typedSystem.set(parser().getNumberingSystem(pasted));
      commit(pasted, changeOf('commit', event));
    };

    // The text, IME, hover and focus on the input. An edit `beforeinput`
    // let through that isn't a partial number (one mid-composition) is put
    // back at once.
    const editing = ctx.use(
      textInput,
      () => ({
        value: text(),
        onValueChange: (value: string) => {
          if (isPartial(value)) type(value);
          else editing.api.revert();
        },
        get isDisabled() {
          return props.isDisabled();
        },
        get isReadOnly() {
          return isReadOnly();
        },
        onFocusChange: (isFocused: boolean) =>
          ctx.emit('focusChange', isFocused),
      }),
      { parts: { root: 'input' } },
    );

    // Each edit is checked before the browser applies it.
    partEffect(ctx, 'input', (element) => {
      const input = element as HTMLInputElement;
      const onBeforeInput = (event: InputEvent) => {
        const next = nextText(input, event);
        if (next === undefined) return;
        if (next === null || !isPartial(next)) event.preventDefault();
      };
      input.addEventListener('beforeinput', onBeforeInput);
      return () => input.removeEventListener('beforeinput', onBeforeInput);
    });

    const isFocusWithin = (input: HTMLElement) => {
      const active = input.ownerDocument.activeElement;
      return (
        active !== null &&
        (active === input ||
          active === partElement(ctx, 'increment') ||
          active === partElement(ctx, 'decrement'))
      );
    };

    // The wheel steps while focus is in the field and the pointer over the
    // input; up increments, as Chromium's number input. React's wheel
    // handlers are passive, so the listener is native.
    partEffect(ctx, 'input', (input) => {
      const onWheel = (event: WheelEvent) => {
        if (props.isWheelDisabled() || isDisabled()) return;
        if (isReadOnly() || !isFocusWithin(input)) return;
        // A pinch zoom, or a mostly horizontal scroll.
        if (event.ctrlKey) return;
        if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
        event.preventDefault();
        stepBy(event.deltaY < 0 ? 1 : -1, stepSize(), event);
      };
      input.addEventListener('wheel', onWheel, { passive: false });
      return () => input.removeEventListener('wheel', onWheel);
    });

    // Press and hold (React Aria's `useSpinButton`): a step at once, then
    // after 400 ms one every 60 ms. A touch steps nothing at once, repeats
    // after 600 ms, and steps once on release if it never repeated. One
    // repeat press serves both buttons, so pressing one stops the other.
    const repeatPress = createRepeatPress(ctx, {
      onStep: (event) =>
        stepBy(
          event.target === partElement(ctx, 'increment') ? 1 : -1,
          stepSize(),
          event,
        ),
    });

    // The input keeps focus, so a phone's keyboard stays open. Otherwise a
    // mouse press focuses the input, and a touch or screen-reader press the
    // button, so no keyboard opens and the reading position stays. A touch
    // focuses only once it presses, as `createPress` focuses on a touch's
    // release, so one that turns into a scroll leaves focus alone.
    const focusOnPress = (event: PressEvent) => {
      const input = partElement(ctx, 'input');
      if (!input || input.ownerDocument.activeElement === input) return;
      if (event.pointerType === 'mouse') input.focus();
      else (event.target as HTMLElement).focus();
    };
    // The stepper held now. It stays enabled until it is released, so a
    // press held to a bound goes on: disabling it would end the press and
    // bring back the context menu and text selection under the finger.
    const held = ctx.state<Direction | null>(null);
    const stepper = (direction: Direction, part: 'increment' | 'decrement') =>
      ctx.use(
        button,
        () => ({
          isDisabled:
            isDisabled() ||
            isReadOnly() ||
            (!canStep(direction) && held.get() !== direction),
          isFocusableWhenDisabled: true,
          shouldExcludeFromTabOrder: true,
          shouldPreventFocusOnPress: true,
          onPressStart: (event: PressEvent) => {
            if (event.pointerType !== 'touch') focusOnPress(event);
            held.set(direction);
            repeatPress.onPressStart(event);
          },
          onPressEnd: (event: PressEvent) => {
            held.set(null);
            repeatPress.onPressEnd(event);
          },
          onPress: (event: PressEvent) => {
            if (event.pointerType === 'touch') focusOnPress(event);
            repeatPress.onPress(event);
          },
        }),
        { parts: { root: part, ...NO_ITEM_PARTS } },
      );
    const increment = stepper(1, 'increment');
    const decrement = stepper(-1, 'decrement');

    // Form reset goes back to the default, as TextInput's does: defaultValue
    // when uncontrolled, even one set after mount, and for a controlled
    // input without one, the value it mounted with. Composed and given its
    // value, the composer resets it and `reset()` does nothing (composition
    // spec, Who resets a form value); the draft goes either way.
    let initial: number | null | undefined;
    partEffect(ctx, 'input', (element) => {
      if (initial === undefined) initial = committed();
      const form = (element as HTMLInputElement).form;
      if (!form) return;
      let resyncTimer: ReturnType<typeof setTimeout> | undefined;
      const onReset = (event: Event) => {
        ctx.batch(() => {
          draft.set(undefined);
          props.value.reset({
            change: changeOf('reset', event),
            fallback: initial,
            readDefault: (raw) => numberOf(raw, parser()),
          });
          if (props.value.isControlled()) writeAgain();
        });
        // The native reset runs after this event and puts back the value
        // attribute, so the text is written again after it.
        clearTimeout(resyncTimer);
        resyncTimer = setTimeout(writeAgain);
      };
      const stopReset = onFormReset(form, onReset);
      return () => {
        stopReset();
        clearTimeout(resyncTimer);
      };
    });

    // The root draws the box around the input and the buttons, so a press
    // on it outside any control focuses the input.
    const focusInput = (event: MouseEvent) => {
      const input = partElement(ctx, 'input');
      const box = partElement(ctx, 'root');
      if (!input || !box || event.button !== 0 || isDisabled()) {
        return;
      }
      const control = (event.target as Element).closest(CONTROLS);
      if (control && box.contains(control)) return;
      event.preventDefault();
      input.focus();
    };

    /** The phone keyboard with what can be typed (spec → Keyboard). */
    const inputMode = () => {
      const low = min();
      const hasNegative = low === undefined || low < 0;
      const hasDecimals = (resolved().maximumFractionDigits ?? 0) > 0;
      switch (platform.get()) {
        case 'iphone':
          // An iPhone's number keyboards have no minus sign.
          return hasNegative ? 'text' : hasDecimals ? 'decimal' : 'numeric';
        case 'android':
        case undefined:
          // Android's numeric keyboard has a minus sign; decimal has none.
          return !hasNegative && hasDecimals ? 'decimal' : 'numeric';
        default:
          return 'numeric';
      }
    };

    return {
      isDisabled,
      increment,
      decrement,
      /**
       * Sets the number as a commit does, snapped and rounded as the field
       * shows it: the agent bridge's path (agent bridge spec, Runtime
       * changes 3). Refused while disabled or read-only.
       */
      setNumber: (value: number | null, change: ChangeOptions): boolean => {
        if (isDisabled() || isReadOnly()) return false;
        const next =
          value === null ? null : parser().parse(format(snap(value)));
        settle(next, text(), change);
        return true;
      },
      /** One step, as a stepper's press: the agent bridge's path. */
      step: (direction: Direction): boolean =>
        stepBy(direction, stepSize(), undefined),
      /** The bounds and step, for the agent bridge. */
      limits: () => ({
        min: min() ?? null,
        max: max() ?? null,
        step: step() ?? null,
      }),
      /** The bounds and step as props give them, for a form's checks. */
      min,
      max,
      stepValue: step,
      /** A raw value read as the input does (a default in markup text). */
      numberOf: (raw: unknown) => numberOf(raw, parser()),
      committed,
      text,
      canStep,
      inputMode,
      isEnglish: () => locale().split('-')[0] === 'en',
      platform: () => platform.get(),
      editing,
      focusInput,
      /** No context menu over a held button. */
      stepperHandlers: repeatPress.handlers,
      handlers: {
        keydown: onKeyDown,
        paste: onPaste,
        focusout: commitDraft,
        compositionstart: onCompositionStart,
        compositionend: onCompositionEnd,
      } satisfies DomHandlers,
    };
  },
  expose({ props, api }) {
    const { isFocused, isFocusVisible, isHovered } = api.editing.state();
    return {
      value: api.committed(),
      canIncrement: api.canStep(1),
      canDecrement: api.canStep(-1),
      isFocused,
      isFocusVisible,
      isHovered,
      isDisabled: api.isDisabled(),
      isReadOnly: props.isReadOnly(),
    };
  },
  connect({ props, ids, api }) {
    const editing = api.editing.connect().root as DomPartProps;
    const { isFocused, isFocusVisible, isHovered } = api.editing.state();
    // On the box and the input, so either can be styled.
    const state = {
      'data-hovered': flag(isHovered),
      'data-focused': flag(isFocused),
      'data-focus-visible': flag(isFocusVisible),
      'data-readonly': flag(props.isReadOnly()),
      'data-disabled': flag(api.isDisabled()),
    };
    const platform = api.platform();
    const isApple = platform === 'iphone' || platform === 'ios';
    const roleDescription =
      props.roleDescription() ?? (api.isEnglish() ? 'Number field' : undefined);
    const labelledBy = props.labelledBy();

    // A name the consumer passes is the whole name, so a translation can put
    // the label anywhere ("Menge erhöhen"). The English default is followed
    // by the label, by reference (NumberField spec, Resolved questions 2).
    const stepper = (
      composed: typeof api.increment,
      id: string,
      label: string | undefined,
      fallback: string,
    ): DomPartProps => {
      const root = composed.connect().root as DomPartProps;
      return {
        ...root,
        attrs: {
          ...root.attrs,
          id,
          'aria-label': label ?? fallback,
          'aria-labelledby':
            label === undefined && labelledBy
              ? `${id} ${labelledBy}`
              : undefined,
          'aria-controls': ids.input,
        },
        on: mergeHandlers(root.on ?? {}, api.stepperHandlers),
      };
    };

    return {
      // The box around the input and the buttons.
      root: {
        attrs: state,
        on: { mousedown: api.focusInput },
      } satisfies DomPartProps,
      input: {
        ...editing,
        attrs: {
          ...editing.attrs,
          ...state,
          // The buttons' `aria-controls` points at it; a composer's Field
          // writes the same id.
          id: ids.input,
          type: 'text',
          inputmode: api.inputMode(),
          autocomplete: 'off',
          autocorrect: 'off',
          spellcheck: 'false',
          'aria-labelledby': labelledBy,
          // Left off on iOS, so VoiceOver reads the required state.
          'aria-roledescription': isApple ? undefined : roleDescription,
        },
        on: mergeHandlers(editing.on ?? {}, api.handlers),
      } satisfies DomPartProps,
      increment: stepper(
        api.increment,
        ids.increment,
        props.incrementLabel(),
        'Increase',
      ),
      decrement: stepper(
        api.decrement,
        ids.decrement,
        props.decrementLabel(),
        'Decrease',
      ),
    };
  },
  // On its own, the agent bridge's number input (agent bridge spec,
  // Components); in a field, the field's entry lists it.
  agent: {
    kind: 'number-input',
    state: {
      value: (state) => state.value,
      min: (_state, api) => api.limits().min,
      max: (_state, api) => api.limits().max,
      step: (_state, api) => api.limits().step,
    },
    actions: {
      setValue: {
        args: ['number'],
        run: (api, [value]) =>
          api.setNumber(value as number, changeOf('action')),
      },
      increment: { run: (api) => api.step(1) },
      decrement: { run: (api) => api.step(-1) },
      clear: { run: (api) => api.setNumber(null, changeOf('clear')) },
    },
  },
});
