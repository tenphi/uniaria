/**
 * DatePicker, from the approved spec (`./spec.md`) and the Dates spec
 * (`../dates.md`): a date typed in segments, with a button that opens a
 * calendar. Field, DateInput, Calendar and Popover composed: each keeps its
 * own behavior, and DatePicker adds what is between them.
 *
 * - **Two ways to be open** (`from`). From the button, or with Alt + Arrow
 *   Down, the popover is modal and focus moves into the calendar. From the
 *   field (`shouldOpenOnPress`) it isn't modal, and focus stays in the
 *   segment. Popover reads which one live, so one turns into the other while
 *   it is open. A consumer that controls `isOpen` may answer late: the way
 *   that was asked for is kept until then.
 * - **Each opening starts over:** the value's month, and focus on its day.
 *   A date typed while it is open shows its month.
 * - **A pick closes it,** also one of the date that is there already, which
 *   changes no value (`calendar.api.onPicked()`). Focus goes back once a
 *   consumer that controls the value has rendered it, so a screen reader
 *   reads the button with its new date.
 * - **Closed, the days aren't written.** The items of one instance are
 *   written together, so each digit typed would work out 42 days nobody
 *   sees. They keep what they had, which is nothing before the first
 *   opening.
 * - **A range** is two DateInputs on this one instance, which `join()` makes
 *   one row: the end's places count on from the start's. The value is a pair,
 *   with `null` for an end that is missing. The calendar gets it only while
 *   it is a range a person could pick from there: whole, and in order.
 * - **With a time,** the calendar picks the days alone, and each end fills in
 *   its own (`fillDay()`), keeping the time that was typed.
 */

import type { UnavailableDates } from '../../collections';
import { daysIn } from '../../collections/dates';
import type { ISODate, ISOMonth } from '../../collections/dates';
import {
  changeOf,
  createFocusWithin,
  createHover,
  createItemHover,
  followItems,
  isComposing,
  isDevelopmentMode,
  mergeHandlers,
  partEffect,
  partElement,
  restoreFocus,
  warn,
} from '../../dom';
import type { DomItemPartProps, DomPartProps, PositionArea } from '../../dom';
import { deepActiveElement } from '../../dom/shadow';
import { focusedElementIn, isFocusable } from '../../dom/focusable';
import { createPlainItemPress } from '../../dom/press';
import type {
  ChangeDetails,
  ChangeOptions,
  Composed,
  ItemPartProps,
  PartProps,
} from '../../runtime';
import { bindable, defineBehavior, prop } from '../../runtime';
import { NO_ITEM_PARTS, button } from '../button/button';
import { calendar } from '../calendar/calendar';
import type { CalendarValue } from '../calendar/calendar';
import type { WeekdayFormat } from '../calendar/names';
import { dateInput } from '../date-input/date-input';
import type { DateProblem, Request, SegmentTexts } from '../date-input/control';
import { followForm } from '../date-input/form-events';
import type { Granularity, HourCycle } from '../date-input/segments';
import { formFieldProps, readFormProps } from '../field/binding';
import type { field as fieldDefinition } from '../field/field';
import {
  labelControl,
  labellingProps,
  nativelyDisabled,
  validityProps,
} from '../field/labelling';
import { checkDate } from '../form/constraints';
import { formLink } from '../form/link';
import type { Issue } from '../form/messages';
import type { Name } from '../form/values';
import { passProps } from '../pass-props';
import { popover } from '../popover/popover';

/** How it was opened: a modal dialog with focus in it, or under the field. */
type From = 'dialog' | 'field';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter(Boolean).join(' ') || undefined;

/** How long an opening the consumer controls is waited for, in ms. */
const WAIT = 1000;

/** Why the value can't be accepted, under a form's message names. */
export type DatePickerProblem =
  DateProblem | 'rangeReversed' | 'tooShort' | 'tooLong';

/**
 * A date, with a time when `granularity` asks for one; a range's two ends,
 * start first, with `null` for a missing one; or `null` for none.
 */
export type DatePickerValue =
  string | readonly [start: string | null, end: string | null] | null;

/** One date, or a range of two. */
export type DatePickerSelectionMode = 'single' | 'range';

/** The value a picker reports in the mode `M`, so what your state holds. */
export type DatePickerValueOf<M extends DatePickerSelectionMode> =
  M extends 'range'
    ? readonly [start: string | null, end: string | null] | null
    : string | null;

type Pair = readonly [start: string | null, end: string | null];

/**
 * A range or a date to pick with one press, or a function of today. `null`
 * is no date, and empties the picker; `undefined` can't be picked now.
 */
export interface DatePreset {
  readonly key: string;
  readonly value:
    DatePickerValue | ((today: ISODate) => DatePickerValue | undefined);
}

const NONE: Pair = [null, null];

/** A preset's value for no date: `null`, or a pair of them. */
const isNone = (raw: unknown): boolean =>
  raw === null ||
  (Array.isArray(raw) &&
    raw.length === 2 &&
    raw.every((date) => date === null));

/** An index per end of a range; a single date has the first alone. */
type End = 0 | 1;

const dayOf = (value: string): ISODate => value.slice(0, 10);
/** `14:30` and `14:30:00` are one time. */
const inFull = (value: string) => (value.length === 16 ? `${value}:00` : value);
const isSame = (a: string | null, b: string | null) =>
  a === b || (a !== null && b !== null && inFull(a) === inFull(b));
const isSamePair = (a: Pair, b: Pair) =>
  isSame(a[0], b[0]) && isSame(a[1], b[1]);

/** A value as a pair. A list in an attribute is JSON, as Calendar's. */
function pairOf(raw: unknown, isRange: boolean): Pair {
  if (typeof raw === 'string' && raw.trim().startsWith('[')) {
    try {
      return pairOf(JSON.parse(raw), isRange);
    } catch {
      return NONE;
    }
  }
  const text = (value: unknown) =>
    typeof value === 'string' && value !== '' ? value : null;
  if (!isRange) return [text(raw), null];
  return Array.isArray(raw) ? [text(raw[0]), text(raw[1])] : NONE;
}

/** English, since a script can't read the browser's or there is none. */
const MESSAGES: Partial<Record<DatePickerProblem, string>> = {
  badInput: 'Enter a valid date',
  unavailable: "This date isn't available",
  rangeReversed: 'The end date must not be before the start date',
};

/** What a press on the box leaves alone: its buttons, and what is inside. */
const CONTROLS = 'a[href], button, select, textarea, [contenteditable]';

/** Events that write in a segment, before DateInput handles them. */
const TYPING = ['beforeinput', 'input', 'paste', 'cut', 'compositionend'];

const NOTHING: ItemPartProps = { attrs: {} };

/** What each end submits through. */
const HIDDEN = ['hiddenInput', 'endHiddenInput'] as const;

/** The most places a date with a time has (DateInput). */
const PLACES = 7;

export const datePicker = defineBehavior({
  name: 'date-picker',
  parts: [
    'root',
    'label',
    'wrapper',
    'startInput',
    'endInput',
    'hiddenInput',
    'endHiddenInput',
    'clear',
    'trigger',
    'popover',
    'arrow',
    'close',
    'calendar',
    'heading',
    'previous',
    'next',
    'monthSelect',
    'yearSelect',
    'description',
    'error',
    'errorText',
  ],
  itemParts: [
    'segment',
    'separator',
    'grid',
    'gridHeading',
    'weekday',
    'week',
    'day',
    'dayNumber',
    'preset',
  ],
  links: [formLink],
  props: {
    selectionMode: prop<DatePickerSelectionMode>('single'),
    // A date as plain text in the attribute, a range as JSON.
    value: bindable<DatePickerValue>(null, { type: 'string' }),
    isOpen: bindable(false),
    shouldOpenOnPress: prop(false),
    // Unset: yes, but not with a time, which is still to be typed.
    shouldCloseOnSelect: prop<boolean | undefined>(undefined, {
      type: 'boolean',
    }),
    granularity: prop<Granularity>('day'),
    hourCycle: prop<HourCycle | undefined>(undefined, { type: 'number' }),
    // One time, or JSON for a range's two.
    defaultTime: prop<string | readonly [string, string]>('00:00', {
      type: 'string',
    }),
    presets: prop<readonly DatePreset[]>([], { attribute: false }),
    minValue: prop<string | undefined>(undefined, { type: 'string' }),
    maxValue: prop<string | undefined>(undefined, { type: 'string' }),
    unavailableDates: prop<UnavailableDates | undefined>(undefined, {
      type: 'json',
    }),
    locale: prop<string | undefined>(undefined, { type: 'string' }),
    buttonLabel: prop('Choose date'),
    startLabel: prop('Start date'),
    endLabel: prop('End date'),
    clearLabel: prop('Clear'),
    // DateInput's.
    segmentLabels: prop<SegmentTexts>({}, { attribute: false }),
    segmentPlaceholders: prop<SegmentTexts>({}, { attribute: false }),
    emptyLabel: prop('Empty'),
    // Calendar's.
    month: bindable<ISOMonth | undefined>(undefined, { type: 'string' }),
    visibleMonths: prop(1),
    shouldPageByMonth: prop(false),
    minDays: prop<number | undefined>(undefined, { type: 'number' }),
    maxDays: prop<number | undefined>(undefined, { type: 'number' }),
    allowsUnavailableInRange: prop(false),
    allowsEmpty: prop(false),
    weekStartsOn: prop<number | undefined>(undefined, { type: 'number' }),
    weekdayFormat: prop<WeekdayFormat>('short'),
    hasAdjacentDays: prop(false),
    hasFixedWeeks: prop(false),
    today: prop<ISODate | undefined>(undefined, { type: 'string' }),
    timeZone: prop<string | undefined>(undefined, { type: 'string' }),
    previousLabel: prop('Previous'),
    nextLabel: prop('Next'),
    monthLabel: prop('Month'),
    yearLabel: prop('Year'),
    rangeEndPrompt: prop('Choose the end date'),
    selectedLabel: prop('selected'),
    // Popover's.
    positionArea: prop<PositionArea>('block-end span-inline-end'),
    positionTryFallbacks: prop('flip-block, flip-inline'),
    shouldCloseOnInteractOutside: prop<
      ((target: Element) => boolean) | undefined
    >(undefined, { attribute: false }),
    shouldBlockOutsidePress: prop<boolean | ((target: Element) => boolean)>(
      true,
    ),
    isDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    ...validityProps,
    // A group can't be labelled natively.
    ...labellingProps('span'),
    ...formFieldProps,
    // The element reads the name from the hidden input's (Form spec).
    name: prop<Name | undefined>(undefined, {
      type: 'string',
      adopt: { part: 'hiddenInput', attribute: 'name' },
    }),
  },
  actions: ['open', 'close', 'clear', 'previous', 'next', 'showDate'],
  setup(ctx) {
    const { props } = ctx;
    const { isOpen } = props;
    // The field's own, or its form's, once Field is composed below.
    const formed: { field?: Composed<typeof fieldDefinition>['api'] } = {};
    const isDisabled = () => formed.field?.isDisabled() ?? props.isDisabled();
    const isReadOnly = () => formed.field?.isReadOnly() ?? props.isReadOnly();
    const labelId = () =>
      references(
        formed.field?.isRendered('label') ? ctx.ids.label : undefined,
        props.labelledBy(),
      );
    const triggerElement = () => partElement(ctx, 'trigger');
    const popup = () => partElement(ctx, 'popover');
    /** The box around the segments and the button. */
    const box = () => partElement(ctx, 'wrapper');
    /** The element with focus inside `element`, if any. */
    const focusIn = (element: HTMLElement | null): HTMLElement | null => {
      const focused = element && (focusedElementIn(element) as HTMLElement);
      return focused && element.contains(focused) ? focused : null;
    };

    const isRange = () => props.selectionMode() === 'range';
    const hasTime = () => props.granularity() !== 'day';

    // The same pair while it is the same, so its readers change with it.
    let kept: Pair = NONE;
    const given = ctx.memo(
      () => [props.value.get() as unknown, isRange()] as const,
      (raw, isPair): Pair => {
        const next = pairOf(raw, isPair);
        if (next[0] !== kept[0] || next[1] !== kept[1]) kept = next;
        return kept;
      },
    );
    /** A pair as the value: a single date alone, and no date at all `null`. */
    const valueOf = (pair: Pair): DatePickerValue =>
      !isRange() ? pair[0] : pair[0] === null && pair[1] === null ? null : pair;

    /**
     * Writes a value about to be reported to the hidden inputs, since the
     * binder writes parts only after the event: a `valueChange` listener's
     * `FormData` has it, as a native field's has in its `change`.
     */
    const writeHidden = (value: DatePickerValue) => {
      const pair = pairOf(value, isRange());
      for (const [end, part] of HIDDEN.entries()) {
        const hidden = partElement(ctx, part) as HTMLInputElement | null;
        if (hidden) hidden.value = pair[end] ?? '';
      }
    };
    /** Reports a pair. `null` when it is cancelled, else whether it's taken. */
    const setPair = (pair: Pair, change: ChangeOptions): boolean | null => {
      owed = null;
      let isCanceled = false;
      const next = valueOf(pair);
      writeHidden(next);
      const isTaken = props.value.set(next, {
        ...change,
        cancel() {
          isCanceled = true;
          change.cancel?.();
        },
      });
      // A value that wasn't taken goes back.
      writeHidden(props.value.get());
      return isCanceled ? null : isTaken;
    };
    /**
     * The value once a consumer that controls it has answered: an end asked
     * for a moment ago counts, so a change of the other doesn't undo it.
     */
    const latest = (): Pair => {
      const read = (end: End) => {
        const asked = ends[end].latest();
        return asked === undefined ? given()[end] : asked;
      };
      return isRange() ? [read(0), read(1)] : [read(0), null];
    };
    /**
     * A change back to the value while the consumer still answers another.
     * Reported once it has: now, it would be no change at all (DateInput).
     */
    let owed: { readonly pair: Pair; readonly change: ChangeOptions } | null =
      null;
    /**
     * Sets both ends at once: a pick, a preset, clear or an agent. What was
     * typed halfway gives way, but for the ends in `isHalf`, which wait for
     * the rest of their time. `isShown` shows the pair before it is taken.
     */
    const replace = (
      pair: Pair,
      change: ChangeOptions,
      { isHalf = [false, false], isShown = false } = {},
    ) => {
      let isTaken: boolean | null = false;
      if (!isSamePair(pair, latest())) {
        if (Object.is(valueOf(pair), props.value.get())) {
          owed = { pair, change };
        } else isTaken = setPair(pair, change);
      }
      for (const end of [0, 1] as const) {
        if (isTaken === null || (isTaken && !isHalf[end])) ends[end].forget();
        else ends[end].expect(pair[end], change, isShown || isHalf[end]);
      }
    };

    /** The segments of one end; of a single date, the first has them all. */
    const inputFor = (end: End) =>
      ctx.use(
        dateInput,
        passProps(
          props,
          [
            'granularity',
            'hourCycle',
            'minValue',
            'maxValue',
            'unavailableDates',
            'locale',
            'segmentLabels',
            'segmentPlaceholders',
            'emptyLabel',
            'isRequired',
          ],
          {
            get value() {
              return given()[end];
            },
            onValueChange: (value: string | null, details: ChangeDetails) => {
              lastTyped = end;
              const [start, last] = latest();
              setPair(end === 0 ? [value, last] : [start, value], details);
            },
            get isDisabled() {
              return isDisabled();
            },
            get isReadOnly() {
              return isReadOnly();
            },
            get isInvalid() {
              return isEndInvalid(end);
            },
            get labelledBy() {
              return labelId();
            },
            get describedBy() {
              const { field } = formed;
              return references(
                field?.isRendered('description')
                  ? ctx.ids.description
                  : undefined,
                field?.isErrorShown() && field.isRendered('error')
                  ? ctx.ids.error
                  : undefined,
                props.describedBy(),
              );
            },
          },
        ),
        { parts: { root: end === 0 ? 'startInput' : 'endInput' } },
      );
    /** For each end, the change of the other one that a value answers. */
    let answered: readonly (Request | undefined)[] = [];
    /** Whether the value answers a change at all, for the calendar. */
    let isAnswer = false;
    // Before the ends hear of the value, which count their answers then.
    ctx.watch(given, (pair, previous) => {
      const due = ends.map((each) => each.due());
      isAnswer = due.some((each) => each !== undefined);
      // At once, it answers the last change: one of the other date, if any,
      // was met in silence.
      const isFresh = ends.map((each) => each.isFresh());
      if (isFresh[0] !== isFresh[1]) due[isFresh[0] ? 1 : 0] = undefined;
      answered = ([0, 1] as const).map((end) => {
        const other = end === 0 ? 1 : 0;
        const [own, its] = [due[end], due[other]];
        // Both wait: the older one's, unless its own date stays as it was. A
        // preset's change is one, of both ends.
        const isOwn =
          own &&
          its &&
          (own.turn < its.turn ||
            own.change === its.change ||
            pair[other] === previous[other]);
        return isOwn ? undefined : its;
      });
    });
    /** The end typed in last: the calendar shows its month. */
    let lastTyped: End = 0;
    const input = inputFor(0);
    const endInput = inputFor(1);
    const ends = [input.api, endInput.api] as const;
    const segmentsOf = (): HTMLInputElement[] => {
      const found: HTMLInputElement[] = [];
      for (let key = 0; key < 2 * PLACES; key++) {
        const element = ctx.itemElement('segment', String(key));
        if (element) found.push(element as HTMLInputElement);
      }
      return found;
    };
    /** The end's first place: after a date's three, or seven with a time. */
    const endPlace = () => (hasTime() ? PLACES : 3);
    for (const end of [0, 1] as const) {
      ends[end].join({
        first: () => (end === 0 ? 0 : endPlace()),
        places: () =>
          end === 0
            ? isRange()
              ? endPlace()
              : PLACES
            : isRange()
              ? PLACES
              : 0,
        onLeave: (direction) =>
          isRange() && direction > 0 === (end === 0)
            ? ends[end === 0 ? 1 : 0].focusEdge(direction)
            : false,
        segments: segmentsOf,
        today: () => days.api.today(),
        answered: () => answered[end],
      });
    }

    /** The time a picked day gets while none is typed. */
    const defaultTimeOf = (end: End): string => {
      let time: unknown = props.defaultTime();
      if (typeof time === 'string' && time.trim().startsWith('[')) {
        try {
          time = JSON.parse(time);
        } catch {
          return '00:00';
        }
      }
      return String(Array.isArray(time) ? (time[end] ?? '00:00') : time);
    };

    // What is wrong.
    /** Why two whole ends make no range; the order counts the time. */
    const rangeProblemOf = (
      start: string,
      end: string,
    ): DatePickerProblem | null => {
      if (inFull(start) > inFull(end)) return 'rangeReversed';
      const length = daysIn(dayOf(start), dayOf(end));
      if (length < (props.minDays() ?? 1)) return 'tooShort';
      if (length > (props.maxDays() ?? Infinity)) return 'tooLong';
      return days.api.allowsRange(dayOf(start), dayOf(end))
        ? null
        : 'unavailable';
    };
    /** Why a whole value couldn't be picked: a preset's, or an agent's. */
    const problemOf = ([start, end]: Pair): DatePickerProblem | null => {
      if (start === null || !input.api.isValue(start)) return 'badInput';
      const first = input.api.problemOf(start);
      if (first !== null || !isRange()) return first;
      if (end === null || !input.api.isValue(end)) return 'badInput';
      return input.api.problemOf(end) ?? rangeProblemOf(start, end);
    };
    /** What is wrong with one end alone. */
    const ownProblem = (end: End): DateProblem | null => {
      const own = ends[end].problem();
      if (own !== null || !isRange()) return own;
      const isMissing = ends[end].value() === null;
      const other = ends[end === 0 ? 1 : 0];
      return isMissing && (other.value() !== null || other.problem() !== null)
        ? 'badInput'
        : null;
    };
    /** What is wrong with both together. */
    const rangeProblem = (): DatePickerProblem | null => {
      const [start, end] = given();
      return isRange() &&
        start !== null &&
        end !== null &&
        ownProblem(0) === null &&
        ownProblem(1) === null
        ? rangeProblemOf(start, end)
        : null;
    };
    const problem = (): DatePickerProblem | null => {
      if (!isRange()) return ownProblem(0);
      const own = [ownProblem(0), ownProblem(1)];
      return own.includes('badInput')
        ? 'badInput'
        : (own[0] ?? own[1] ?? rangeProblem());
    };
    /** Whether an end shows as invalid: the one at fault, else both. */
    const isEndInvalid = (end: End): boolean => {
      if (!(formed.field?.isInvalid() ?? props.isInvalid())) return false;
      const isAtFault = (each: End) => {
        const own = ownProblem(each);
        // Outside a form, half a date isn't shown as invalid.
        return own !== null && (own !== 'badInput' || formed.field?.isBound());
      };
      return !isRange() || isAtFault(end) || !(isAtFault(0) || isAtFault(1));
    };
    /** The first segment to fill, of the end that needs it. */
    const focusTarget = (): HTMLElement | null => {
      const isNext = isRange() && ownProblem(0) === null && ownProblem(1);
      return ends[isNext ? 1 : 0].focusTarget();
    };

    /** The days the calendar shows as picked. */
    const pickedDays = ctx.memo(
      () => [given(), isRange()] as const,
      ([start, end], isPair): CalendarValue => {
        const isGood = (value: string | null): value is string =>
          value !== null && input.api.isValue(value);
        if (!isPair) return isGood(start) ? dayOf(start) : null;
        return isGood(start) && isGood(end) && inFull(start) <= inFull(end)
          ? [dayOf(start), dayOf(end)]
          : null;
      },
    );
    /** A pick filled the segments in, and what was typed stays with it. */
    let hasFilled = false;
    const pickDays = (picked: CalendarValue, details: ChangeDetails) => {
      const [start, end] = (Array.isArray(picked)
        ? picked
        : [picked, null]) as unknown as Pair;
      const fill = (end: End, day: string | null) =>
        day === null ? null : ends[end].fillDay(day, defaultTimeOf(end));
      hasFilled = true;
      const next: Pair = [fill(0, start), fill(1, end)];
      // A whole one shows the value there is, taken or not. A half typed
      // time waits for the rest.
      replace(next, details, {
        isHalf: [
          next[0] === null && start !== null,
          next[1] === null && end !== null,
        ],
      });
    };

    // Its label and messages are the picker's, and so is its form.
    const days = ctx.use(
      calendar,
      passProps(
        props,
        [
          'selectionMode',
          'unavailableDates',
          'minDays',
          'maxDays',
          'allowsUnavailableInRange',
          'rangeEndPrompt',
          'locale',
          'visibleMonths',
          'shouldPageByMonth',
          'allowsEmpty',
          'weekStartsOn',
          'weekdayFormat',
          'hasAdjacentDays',
          'hasFixedWeeks',
          'today',
          'timeZone',
          'previousLabel',
          'nextLabel',
          'monthLabel',
          'yearLabel',
          'selectedLabel',
        ],
        {
          get value(): CalendarValue {
            return pickedDays();
          },
          onValueChange: pickDays,
          // Days alone: the time is typed.
          get minValue() {
            return props.minValue()?.slice(0, 10);
          },
          get maxValue() {
            return props.maxValue()?.slice(0, 10);
          },
          get month() {
            return props.month.get();
          },
          onMonthChange: (
            month: ISOMonth | undefined,
            details: ChangeDetails,
          ) => {
            props.month.set(month, details);
          },
          get isDisabled() {
            return isDisabled();
          },
          get isReadOnly() {
            return isReadOnly();
          },
        },
      ),
      {
        parts: {
          root: 'calendar',
          label: null,
          description: null,
          error: null,
          errorText: null,
        },
      },
    );

    // A range half picked stays as a change made before it is answered (#737).
    days.api.answersOf(() => isAnswer);

    // Opening and closing.
    const from = ctx.state<From>('dialog');
    /** Forgets the way asked for, when nothing opened. */
    let timer: ReturnType<typeof setTimeout> | undefined;
    ctx.effect(() => () => clearTimeout(timer));
    /** What had focus in the box last: where it goes back to. */
    let origin: HTMLElement | null = null;
    /** Why it was last asked to close. */
    let closeReason: ChangeDetails['reason'] | null = null;

    const open = (way: From, change?: ChangeOptions): void => {
      if (isDisabled()) return;
      origin = focusIn(box()) ?? origin;
      // Taken before focus leaves the segments: the month shown and the day
      // that gets focus are the ones of the date as it ends up.
      if (way === 'dialog') {
        for (const each of ends) each.settle(change?.event as Event);
      }
      if (isOpen.get()) {
        // Alt + Arrow Down while it is open under the field: focus moves in.
        if (way === 'dialog') from.set(way);
        return;
      }
      from.set(way);
      isOpen.set(true, change);
      if (isOpen.get()) return;
      clearTimeout(timer);
      if (isOpen.isControlled()) {
        timer = setTimeout(() => {
          if (!isOpen.get()) ctx.batch(() => from.set('dialog'));
        }, WAIT);
      } else from.set('dialog');
    };
    const close = (change?: ChangeOptions): void => {
      closeReason = change?.reason ?? null;
      isOpen.set(false, change);
    };
    const isUnderField = () => from.get() === 'field';

    /** The start's day, else the end's. */
    const firstDay = (): ISODate | null => {
      const date = ends[0].value() ?? ends[1].value();
      return date === null ? null : dayOf(date);
    };
    /** Shows the value's month, else the first one given, else today's. */
    const startOver = () =>
      days.api.restart(firstDay(), props.month.getDefault());
    // Before Popover's, so it runs first in a flush: focus is back in the box
    // before Popover hides the calendar.
    ctx.effect(() => {
      if (isOpen.get()) startOver();
    });
    ctx.watch(isOpen.get, (isNowOpen) => {
      clearTimeout(timer);
      if (isNowOpen) {
        closeReason = null;
        startOver();
        return;
      }
      from.set('dialog');
      const reason = closeReason;
      const root = popup();
      if (!root || !focusIn(root)) return;
      // Once a consumer that controls the value has rendered it: React and
      // Vue do as the event ends.
      ctx.afterFlush(() =>
        queueMicrotask(() => {
          // Or lost, where the calendar went with the closing.
          const active = deepActiveElement(root.ownerDocument);
          const isLost = !active || active === root.ownerDocument.body;
          if (isOpen.get() || !(isLost || focusIn(root))) return;
          const target = [origin, triggerElement(), focusTarget()]
            // The origin may be gone, or disabled.
            .find((element) => element?.isConnected && isFocusable(element));
          if (!target) return;
          restoreFocus(target, { preventScroll: reason === 'scroll' });
        }),
      );
    });

    const layer = ctx.use(
      popover,
      passProps(props, ['positionArea', 'positionTryFallbacks'], {
        get isOpen() {
          return isOpen.get();
        },
        onOpenChange: (next: boolean, details: ChangeDetails) => {
          if (next) open('dialog', details);
          // Focus that goes back to a segment hasn't left: `focusWithin`
          // below says when it has.
          else if (details.reason !== 'blur') close(details);
        },
        get isNonModal() {
          return isUnderField();
        },
        // The day takes focus, below.
        shouldFocusOnOpen: false,
        get isDisabled() {
          return isDisabled();
        },
        get labelledBy() {
          return labelId();
        },
        get shouldBlockOutsidePress() {
          return props.shouldBlockOutsidePress();
        },
        shouldCloseOnInteractOutside: (target: Element) =>
          // A press on the field it is open under goes on typing there.
          !(
            isUnderField() &&
            (box()?.contains(target) ||
              partElement(ctx, 'label')?.contains(target))
          ) && props.shouldCloseOnInteractOutside()?.(target) !== false,
      }),
      {
        parts: {
          root: 'popover',
          anchor: 'wrapper',
          title: null,
          description: null,
          triggerLabel: null,
          triggerDescription: null,
          triggerFrame: null,
          triggerExtras: null,
        },
      },
    );
    // Tab past the calendar goes on after the button, not after the segment
    // it was opened from.
    layer.api.tabOutFrom(triggerElement);

    // Focus goes to the day once the popover is shown, and when it turns
    // modal while it is open.
    partEffect(
      ctx,
      'popover',
      (root) => {
        if (focusIn(root)) return;
        (days.api.focusTarget() ?? root).focus();
      },
      () => isOpen.get() && layer.api.isShown() && !isUnderField(),
    );

    // A calendar rendered only while the popover is open comes a moment after
    // that: the day takes the focus the popover has until then.
    ctx.watch(
      () =>
        isOpen.get() && layer.api.isShown() && !isUnderField()
          ? days.api.focusTarget()
          : null,
      (day, before) => {
        if (!day || before) return;
        ctx.afterFlush(() => {
          const root = popup();
          if (root && focusedElementIn(root) === root) day.focus();
        });
      },
    );

    // On the field or in the popover, which count as one.
    const focusWithin = createFocusWithin(ctx, {
      part: ['wrapper', 'startInput', 'endInput', 'popover'],
      isDisabled,
    });
    ctx.watch(focusWithin.isFocusWithin, (isIn) => {
      if (isIn) return;
      if (isOpen.get()) {
        // A window that loses focus keeps the element that has it.
        const isKept = focusIn(box()) ?? focusIn(popup());
        if (isUnderField() && !isKept) close(changeOf('blur'));
      } else origin = null;
    });
    ctx.watch(isDisabled, (isOff) => {
      if (isOff && isOpen.get()) close();
    });

    days.api.onPicked(() => {
      // The date that is there already: what was typed gives way to it.
      if (!hasFilled) replace(given(), changeOf('option'));
      hasFilled = false;
      if (props.shouldCloseOnSelect() ?? !hasTime()) {
        close(changeOf('option', undefined, partElement(ctx, 'calendar')));
      }
    });
    ctx.watch(given, (pair) => {
      const late = owed;
      owed = null;
      // Another value than one asked for is the consumer's own.
      if (!late || isSamePair(pair, late.pair)) return;
      if (isSamePair(latest(), late.pair)) {
        const isTaken = setPair(late.pair, late.change);
        for (const end of [0, 1] as const) {
          if (isTaken === false)
            ends[end].expect(late.pair[end], late.change, true);
          else ends[end].forget();
        }
      }
    });
    // A date typed, or set from outside, shows its month.
    ctx.watch(given, (pair) => {
      const date = pair[isRange() ? lastTyped : 0] ?? firstDay();
      if (date !== null && isOpen.get() && !focusIn(popup())) {
        days.api.showDate(dayOf(date));
      }
    });

    // Clear.
    const isEmpty = () =>
      ends.every((each) => each.value() === null && !each.isPartial());
    /** Empties every segment, and drops a range's first end. */
    const clearAll = (change: ChangeOptions): boolean => {
      if (isDisabled() || isReadOnly()) return false;
      days.api.dropRange();
      replace(NONE, change);
      return true;
    };
    const clear = ctx.use(
      button,
      () => ({
        isDisabled: isDisabled(),
        onPress: (event: unknown) => {
          clearAll(changeOf('clear', event));
          ctx.afterFlush(() => ends[0].focusTarget()?.focus());
        },
      }),
      { parts: { root: 'clear', ...NO_ITEM_PARTS } },
    );

    // Presets.
    const presets = ctx.memo(
      () =>
        [
          props.presets(),
          days.api.today(),
          isRange(),
          props.granularity(),
          props.defaultTime(),
        ] as const,
      (list, today, ..._rest) =>
        new Map(
          (list ?? []).map(({ key, value }): [string, Pair | null] => {
            const raw = typeof value === 'function' ? value(today) : value;
            if (isNone(raw)) return [key, NONE];
            const pair = pairOf(raw, isRange());
            // Half a range, or no date at all, is nothing to pick.
            if (pair[0] === null || (isRange() && pair[1] === null)) {
              return [key, null];
            }
            // A day alone gets the time a picked one would.
            const withTime = (date: string | null, end: End) =>
              date !== null && hasTime() && date.length === 10
                ? `${date}T${defaultTimeOf(end)}`
                : date;
            return [key, [withTime(pair[0], 0), withTime(pair[1], 1)]];
          }),
        ),
    );
    /** Whether a preset can't be picked: a person couldn't pick it either. */
    const isPresetOff = (key: string) => {
      const pair = presets().get(key);
      if (isDisabled() || isReadOnly() || !pair) return true;
      return pair !== NONE && problemOf(pair) !== null;
    };
    const presetPress = createPlainItemPress(ctx, {
      part: 'preset',
      isDisabled: isPresetOff,
      onPress(key, event) {
        const pair = presets().get(key);
        if (!pair || isPresetOff(key)) return;
        const change = changeOf('option', event);
        days.api.dropRange();
        replace(pair, change);
        // Nothing is left to type, a time included.
        if (props.shouldCloseOnSelect() !== false) close(change);
        else if (pair[0] !== null) days.api.showDate(dayOf(pair[0]));
      },
    });
    const presetHover = createItemHover(ctx, {
      part: 'preset',
      isDisabled: isPresetOff,
      presses: [presetPress],
    });
    const presetHandlers = mergeHandlers(
      presetHover.handlers,
      presetPress.handlers,
    );
    followItems(ctx, presetPress.pressedKey);
    ctx.watchItems(given, () => presets().keys());
    ctx.watchItems(presets, (list) => list.keys());
    const presetItem = (key: string): ItemPartProps => {
      const pair = presets().get(key);
      const isOff = isPresetOff(key);
      const isPicked = !!pair && isSamePair(pair, given());
      const result: DomItemPartProps = {
        attrs: {
          type: 'button',
          'aria-pressed': String(isPicked),
          disabled: flag(isOff),
          'data-selected': flag(isPicked),
          'data-hovered': flag(presetHover.hoveredKey() === key),
          'data-pressed': flag(presetPress.pressedKey() === key),
          'data-disabled': flag(isOff),
        },
        on: presetHandlers,
      };
      return result as ItemPartProps;
    };

    // Typing opens it under the field. Heard before DateInput handles the
    // event, and told from the arrow keys, which change the text too.
    let typed: Event | null = null;
    for (const part of ['startInput', 'endInput'] as const) {
      partEffect(
        ctx,
        part,
        (element) => {
          let forget: ReturnType<typeof setTimeout> | undefined;
          const onTyping = (event: Event) => {
            const { key } = event as KeyboardEvent;
            if (key !== undefined && key !== 'Backspace' && key !== 'Delete') {
              return;
            }
            typed = event;
            clearTimeout(forget);
            forget = setTimeout(() => (typed = null));
          };
          const names = [...TYPING, 'keydown'];
          for (const name of names) {
            element.addEventListener(name, onTyping, true);
          }
          return () => {
            clearTimeout(forget);
            for (const name of names) {
              element.removeEventListener(name, onTyping, true);
            }
          };
        },
        props.shouldOpenOnPress,
      );
    }
    for (const each of ends) {
      ctx.watch(each.segments, () => {
        if (typed && focusIn(box())) open('field', changeOf('input', typed));
      });
    }

    const hover = createHover(ctx, { part: 'wrapper', isDisabled });
    /** Whether an event is on the segments' side of the box. */
    const isOnField = (event: Event) => {
      const control = (event.target as Element).closest(CONTROLS);
      return !(control && box()?.contains(control));
    };
    const boxHandlers = mergeHandlers(hover.handlers, {
      focusin(event) {
        origin = event.target as HTMLElement;
      },
      // The box is wider than the segments: a press beside them focuses the
      // nearest one, as DateInput does within its own.
      mousedown(event) {
        if (!isOnField(event)) return;
        const boxes = [
          partElement(ctx, 'startInput'),
          isRange() ? partElement(ctx, 'endInput') : null,
        ];
        if (boxes.some((each) => each?.contains(event.target as Node))) return;
        // The end's side of the gap between them is the end's.
        const last = boxes[1]?.getBoundingClientRect();
        const start = boxes[0]?.getBoundingClientRect();
        const middle = (side: DOMRect) => (side.left + side.right) / 2;
        const isNearEnd =
          last &&
          start &&
          Math.abs(event.clientX - middle(last)) <
            Math.abs(event.clientX - middle(start));
        const { on } = (isNearEnd ? endInput : input).connect()
          .root as DomPartProps;
        on?.mousedown?.(event);
      },
      click(event) {
        if (!props.shouldOpenOnPress() || !isOnField(event)) return;
        if (event.button === 0) open('field', changeOf('trigger', event));
      },
      keydown(event) {
        if (isComposing(event)) return;
        if (event.key === 'ArrowDown' && event.altKey) {
          if (event.ctrlKey || event.metaKey || event.shiftKey) return;
          event.preventDefault();
          open('dialog', changeOf('trigger', event));
        } else if (event.key === 'Enter' && isOnField(event)) {
          // The date is taken, and the form submits: the field is done.
          if (isOpen.get()) close(changeOf('commit', event));
        }
      },
    });
    const wrapperHandlers = mergeHandlers(boxHandlers, {
      // Escape in a segment, as on the button (Popover).
      keydown: layer.api.onTriggerKeyDown,
    });

    const labelling = labelControl(ctx, {
      control: 'wrapper',
      // `role="group"` takes neither `aria-invalid` nor `aria-required`:
      // the segments have them.
      hasValidityAttributes: false,
      isInvalid: () => {
        const isInvalid = props.isInvalid();
        if (isInvalid !== undefined || formed.field?.isBound()) {
          return isInvalid;
        }
        const found = problem();
        return found !== null && found !== 'badInput' ? true : undefined;
      },
    });
    const field = (formed.field = labelling.api);
    field.bindValue<DatePickerValue>({
      value: props.value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      toField: (value) =>
        typeof value === 'string' || Array.isArray(value)
          ? (value as DatePickerValue)
          : null,
      kind: 'text',
      defaultTrigger: 'blur',
      isFocusWithin: focusWithin.isFocusWithin,
      holdsFocus: focusWithin.holdsFocus,
      settle: () => ctx.batch(() => ends.forEach((each) => each.settle())),
      focusTarget,
      check(): Issue | null {
        const key = problem();
        if (key === null) return null;
        const count = key === 'tooShort' ? props.minDays() : props.maxDays();
        const message =
          key === 'tooShort'
            ? `Choose at least ${count} days`
            : key === 'tooLong'
              ? `Choose at most ${count} days`
              : MESSAGES[key];
        if (message !== undefined) {
          return {
            key,
            message,
            ...(key === 'tooShort' && count !== undefined
              ? { min: count }
              : undefined),
            ...(key === 'tooLong' && count !== undefined
              ? { max: count }
              : undefined),
          };
        }
        const value = given()[ownProblem(0) === null ? 1 : 0];
        const document = box()?.ownerDocument;
        return document && value !== null
          ? checkDate(document, value, {
              min: input.api.min(),
              max: input.api.max(),
            })
          : null;
      },
      submitControls: () =>
        HIDDEN.map((part) => partElement(ctx, part)).filter(
          (element) => element !== null,
        ),
      isControlSubmitted: false,
    });

    followForm(ctx, {
      inputs: [input, endInput],
      value: () => valueOf(given()),
      reset(change, fallback) {
        owed = null;
        days.api.dropRange();
        props.value.reset({
          change,
          fallback,
          isEqual: (a, b) =>
            isSamePair(pairOf(a, isRange()), pairOf(b, isRange())),
          beforeReport: writeHidden,
        });
      },
    });

    // A disabled fieldset disables the native controls itself (Field spec,
    // A disabled fieldset).
    ctx.watchItems(field.isNativelyDisabled);

    // The calendar's items, while they are written.
    ctx.watchItems(layer.api.isShown);
    const written = new Map<string, ItemPartProps>();
    type CalendarItem = Parameters<typeof days.connectItem>[0];
    const calendarItem = (part: CalendarItem, key: string): ItemPartProps => {
      const id = `${part} ${key}`;
      if (!layer.api.isShown()) {
        // With its handlers, which React and Vue bind as they render it.
        return (
          written.get(id) ??
          (part === 'day'
            ? { attrs: {}, on: days.api.dayHandlers as ItemPartProps['on'] }
            : NOTHING)
        );
      }
      const item = days.connectItem(part, key);
      written.set(id, item);
      return item;
    };

    if (isDevelopmentMode) {
      ctx.effect(() => {
        const wait = setTimeout(() => {
          if (!box() || triggerElement() || props.shouldOpenOnPress()) return;
          warn(
            'date-picker: without a trigger part only the keyboard opens the ' +
              'calendar. Render a trigger, or pass shouldOpenOnPress.',
          );
        });
        return () => clearTimeout(wait);
      });
    }

    return {
      field: labelling,
      input,
      endInput,
      isRange,
      value: () => valueOf(given()),
      hidden: (end: End) => given()[end] ?? '',
      problem,
      isPartial: () => ends.some((each) => each.isPartial()),
      isEmpty,
      /** Which end a segment's key belongs to. */
      endOf: (key: string) =>
        isRange() && Number(key) >= endPlace() ? endInput : input,
      clearButton: clear,
      presetItem,
      days,
      layer,
      calendarItem,
      wrapperHandlers,
      isHovered: hover.isHovered,
      isFocusWithin: focusWithin.isFocusWithin,
      /** The button's name: what it does, and the date there is. */
      triggerLabel: () => {
        const picked = pickedDays();
        if (picked === null) return props.buttonLabel();
        const names = days.api.names();
        const text = Array.isArray(picked)
          ? names.days(picked[0] as string, picked[1] as string)
          : names.day(picked as string);
        return `${props.buttonLabel()}, ${text}`;
      },
      /** Names the button by the label too, on iOS: it reads no groups. */
      triggerLabelledBy: () => {
        const label = input.api.isOnIOS() ? labelId() : undefined;
        return label && references(ctx.ids.trigger, label);
      },
      labelHandlers: {
        click: () => {
          if (!isDisabled()) focusTarget()?.focus();
        },
      },
      open: () => open('dialog'),
      close: () => close(),
      previous: days.api.previous,
      next: days.api.next,
      showDate: days.api.showDate,
      /** Sets the date as a pick would: the agent bridge's path. */
      setValue(value: unknown): boolean {
        if (isDisabled() || isReadOnly()) return false;
        if (value === null) return clearAll(changeOf('clear'));
        const [first, second] = pairOf(value, isRange());
        // In either order, as a person picks them.
        const pair: Pair =
          first !== null && second !== null && inFull(first) > inFull(second)
            ? [second, first]
            : [first, second];
        if (problemOf(pair) !== null) return false;
        days.api.dropRange();
        replace(pair, changeOf('action'));
        return true;
      },
      clear: () => clearAll(changeOf('action')),
      clearForAgent: () => clearAll(changeOf('clear')),
    };
  },
  expose({ props, api }) {
    const { month, heading, dates, canGoPrevious, canGoNext } =
      api.days.state();
    return {
      ...api.input.state(),
      value: api.value(),
      segments: api.isRange()
        ? [...api.input.api.segments(), ...api.endInput.api.segments()]
        : api.input.api.segments(),
      isPartial: api.isPartial(),
      problem: api.problem(),
      isInvalid: api.field.api.isInvalid(),
      isFocusWithin: api.isFocusWithin(),
      isOpen: props.isOpen.get(),
      isExiting: api.layer.api.isExiting(),
      month,
      heading,
      dates,
      canGoPrevious,
      canGoNext,
    };
  },
  connect({ props, ids, api }) {
    const field = api.field.api;
    const { root, control, ...parts } = api.field.connect();
    const segments = api.input.connect().root as DomPartProps;
    const endSegments = api.endInput.connect().root as DomPartProps;
    const isRange = api.isRange();
    const clear = api.clearButton.connect().root as DomPartProps;
    const isClearShown =
      !api.isEmpty() && !field.isDisabled() && !field.isReadOnly();
    const days = api.days.connect();
    const layer = api.layer.connect();
    const trigger = layer.trigger as DomPartProps;
    const isPartial = api.isPartial();
    const isReadOnly = field.isReadOnly();
    const isOpen = props.isOpen.get();
    const open = {
      'data-open': flag(isOpen),
      'data-exiting': flag(api.layer.api.isExiting()),
    };
    // Every field part, so the box, the label and the messages can be styled.
    const state = {
      'data-hovered': flag(api.isHovered()),
      'data-focused':
        segments.attrs['data-focused'] ?? endSegments.attrs['data-focused'],
      'data-focus-visible':
        segments.attrs['data-focus-visible'] ??
        endSegments.attrs['data-focus-visible'],
      'data-readonly': flag(isReadOnly),
      'data-partial': flag(isPartial),
      ...open,
    };
    const withState = (part: PartProps, more = state): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...more },
    });
    const inside = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...open },
    });
    const isNativelyDisabled = field.isNativelyDisabled();
    // A date alone is the wrapper's group: its box tells nothing more. Each
    // end of a range is a group, named by what it is.
    const group = (box: DomPartProps, label: string): DomPartProps => ({
      ...box,
      attrs: {
        ...box.attrs,
        role: isRange ? 'group' : undefined,
        'aria-label': isRange ? label : undefined,
        'aria-labelledby': undefined,
        'aria-describedby': undefined,
        ...open,
      },
    });
    const hidden = (end: 0 | 1): DomPartProps => ({
      attrs: {
        type: 'hidden',
        // A single date has no end to submit.
        disabled: flag(isNativelyDisabled || (end === 1 && !isRange)),
        ...field.submitAttrs(),
      },
      properties: { value: api.hidden(end) },
    });
    const range = { 'data-range': flag(isRange) };
    return {
      root: withState(root, { ...state, ...range }),
      wrapper: {
        attrs: { ...control.attrs, role: 'group', ...state, ...range },
        on: api.wrapperHandlers,
      } satisfies DomPartProps,
      startInput: group(segments, props.startLabel()),
      endInput: {
        ...group(endSegments, props.endLabel()),
        attrs: {
          ...group(endSegments, props.endLabel()).attrs,
          hidden: flag(!isRange),
        },
      },
      hiddenInput: hidden(0),
      endHiddenInput: hidden(1),
      clear: {
        ...clear,
        attrs: {
          ...clear.attrs,
          'aria-label': props.clearLabel(),
          // The keyboard has Backspace, as in TagField.
          tabindex: '-1',
          hidden: flag(!isClearShown),
          ...open,
        },
      },
      trigger: nativelyDisabled(
        {
          ...trigger,
          attrs: {
            ...trigger.attrs,
            'aria-haspopup': 'dialog',
            'aria-label': api.triggerLabel(),
            'aria-labelledby': api.triggerLabelledBy(),
            ...open,
          },
        },
        isNativelyDisabled,
      ),
      popover: {
        ...layer.root,
        attrs: { ...layer.root.attrs, id: ids.popover, ...open },
      },
      arrow: layer.arrow,
      close: layer.close,
      calendar: {
        ...days.root,
        // The dialog around it has the name.
        attrs: { ...days.root.attrs, role: undefined, ...open },
      },
      heading: inside(days.heading),
      previous: inside(days.previous),
      next: inside(days.next),
      monthSelect: inside(days.monthSelect),
      yearSelect: inside(days.yearSelect),
      label: {
        attrs: { ...parts.label.attrs, ...state, for: undefined },
        on: api.labelHandlers,
      } satisfies DomPartProps,
      description: withState(parts.description),
      error: withState(parts.error),
      errorText: withState(parts.errorText),
    };
  },
  connectItem({ api }, part, key) {
    if (part === 'preset') return api.presetItem(key);
    return part === 'segment' || part === 'separator'
      ? nativelyDisabled(
          api.endOf(key).connectItem(part, key),
          api.field.api.isNativelyDisabled(),
        )
      : api.calendarItem(part, key);
  },
  agent: {
    kind: 'date-picker',
    state: { value: (state) => state.value, open: (state) => state.isOpen },
    actions: {
      // No `args`: a date, or a range's two.
      setValue: { run: (api, [value]) => api.setValue(value) },
      clear: { run: (api) => api.clearForAgent() },
      setOpen: {
        args: ['boolean'],
        run: (api, [isOn]) => (isOn ? api.open() : api.close()),
      },
    },
  },
});
