/**
 * Calendar, from the approved spec (`./spec.md`) and the Dates spec
 * (`../dates.md`): a month, or several side by side, as grids of days to pick
 * one date, several, or a range from.
 *
 * - **Fixed places** (Dates spec, Fixed places). The consumer renders 42 day
 *   cells once, keyed `"0"` to `"41"`, and UniAria writes each one's date.
 *   Another month changes text and attributes, so it renders nothing. Every
 *   item key here is a place; `layout()` says which date is in it.
 * - **Focus** roves between the places (`createRovingFocus`), and the keys
 *   are date math, so they go on into the months around. A key that leaves
 *   the month asks for the other one and keeps the date it was going to
 *   (`target`). Focus moves once that month is shown and written, so a
 *   screen reader reads the new name, and a consumer that controls `month`
 *   decides when.
 * - **Previous and Next** are Button twice, repeating while held
 *   (`createRepeatPress`), as NumberInput's steppers.
 * - **Several months** go on counting places: the second one's days start at
 *   `"42"`. A date is in one place only.
 * - **A range** is picked in `range.ts`, and the month and year selects are
 *   written in `selects.ts`.
 * - Field gives the root its label, description, error and form binding.
 */

import { createListCollection } from '../../collections';
import {
  addDays,
  addMonths,
  clampDate,
  isISODate,
  isISOMonth,
  isUnavailable,
  lastDayOf,
  monthDates,
  MONTH_PLACES,
  monthOf,
  monthsBetween,
  shiftMonth,
  startOfWeek,
  todayIn,
  weekStartOf,
} from '../../collections/dates';
import type {
  ISODate,
  ISOMonth,
  UnavailableDates,
} from '../../collections/dates';
import { canonicalLocale } from '../../collections';
import {
  announce,
  changeOf,
  createFocusWithin,
  createItemHover,
  createItemPress,
  createRepeatPress,
  createRovingFocus,
  elementEffect,
  followItems,
  isApple,
  isDevelopmentMode,
  isRtl,
  isWindows,
  localeOf,
  mergeHandlers,
  partElement,
  warn,
  watchLanguage,
} from '../../dom';
import type { DomItemPartProps, DomPartProps, PressEvent } from '../../dom';
import { focusedElementIn } from '../../dom/focusable';
import type { ChangeOptions, ItemPartProps, PartProps } from '../../runtime';
import { bindable, defineBehavior, itemId, prop } from '../../runtime';
import { NO_ITEM_PARTS, button } from '../button/button';
import { formFieldProps, readFormProps } from '../field/binding';
import {
  labelControl,
  labellingProps,
  validityProps,
} from '../field/labelling';
import { formLink } from '../form/link';
import { calendarNames } from './names';
import type { WeekdayFormat } from './names';
import { createRangePicker } from './range';
import type { DatePair } from './range';
import { createMonthSelects } from './selects';

export type CalendarSelectionMode = 'single' | 'multiple' | 'range';

/**
 * One date, a sorted list of them, or a range's two ends, start first;
 * `null` for none.
 */
export type CalendarValue = ISODate | readonly ISODate[] | null;

/** The value a calendar reports in the mode `M`, so what your state holds. */
export type CalendarValueOf<M extends CalendarSelectionMode> =
  M extends 'multiple'
    ? readonly ISODate[]
    : M extends 'range'
      ? readonly [start: ISODate, end: ISODate] | null
      : ISODate | null;

type Direction = 1 | -1;

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** How long a change the consumer controls is waited for, in ms. */
const WAIT = 1000;

/** What the places show. Exported for DatePicker's declarations. */
export interface Layout {
  /** The months shown, one per grid. */
  readonly months: readonly ISOMonth[];
  readonly weekStart: number;
  readonly dates: readonly (ISODate | null)[];
}

const NO_KEYS: ReadonlySet<string> = new Set();

/** What the value makes of a place, as flags added up. */
const SELECTED = 1;
const IN_RANGE = 2;
const RANGE_START = 4;
const RANGE_END = 8;
/** It can't end the range whose first end is picked. */
const REFUSED = 16;

/** An item's key as an index; -1 for one that isn't a place. */
const indexOf = (key: string): number =>
  /^(0|[1-9]\d*)$/.test(key) ? Number(key) : -1;

/**
 * A value as a list: a list in an attribute is JSON, as a date in one is
 * plain text (`default-value="2026-12-23"`).
 */
function listOf(raw: unknown): readonly unknown[] {
  if (raw === null || raw === undefined || raw === '') return [];
  if (typeof raw === 'string' && raw.trim().startsWith('[')) {
    try {
      return listOf(JSON.parse(raw));
    } catch {
      return [raw];
    }
  }
  return Array.isArray(raw) ? (raw as unknown[]) : [raw];
}

export const calendar = defineBehavior({
  name: 'calendar',
  parts: [
    'root',
    'label',
    'heading',
    'previous',
    'next',
    'monthSelect',
    'yearSelect',
    'description',
    'error',
    'errorText',
  ],
  itemParts: ['grid', 'gridHeading', 'weekday', 'week', 'day', 'dayNumber'],
  links: [formLink],
  props: {
    selectionMode: prop<CalendarSelectionMode>('single'),
    // A date as plain text in the attribute, a list or a range as JSON.
    value: bindable<CalendarValue>(null, { type: 'string' }),
    // Unset, the value's month, else today's.
    month: bindable<ISOMonth | undefined>(undefined, { type: 'string' }),
    minValue: prop<ISODate | undefined>(undefined, { type: 'string' }),
    maxValue: prop<ISODate | undefined>(undefined, { type: 'string' }),
    unavailableDates: prop<UnavailableDates | undefined>(undefined, {
      type: 'json',
    }),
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
    locale: prop<string | undefined>(undefined, { type: 'string' }),
    previousLabel: prop('Previous'),
    nextLabel: prop('Next'),
    monthLabel: prop('Month'),
    yearLabel: prop('Year'),
    rangeEndPrompt: prop('Choose the end date'),
    selectedLabel: prop('selected'),
    isDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    ...validityProps,
    // A group can't be labelled natively.
    ...labellingProps('span'),
    ...formFieldProps,
  },
  actions: ['previous', 'next', 'showDate'],
  setup(ctx) {
    const { props } = ctx;
    const labelling = labelControl(ctx, {
      control: 'root',
      // `role="group"` takes neither `aria-invalid` nor `aria-required`.
      hasValidityAttributes: false,
    });
    const field = labelling.api;
    const isDisabled = () => field.isDisabled();
    const isReadOnly = () => field.isReadOnly();
    const isMultiple = () => props.selectionMode() === 'multiple';
    const isRange = () => props.selectionMode() === 'range';
    const visibleMonths = () =>
      Math.max(1, Math.floor(props.visibleMonths()) || 1);

    const dayElement = (key: string) =>
      (ctx.itemElement('day', key) as HTMLElement | null) ?? null;
    const calendarElement = () =>
      partElement(ctx, 'root') ??
      (ctx.itemElement('grid', '0') as HTMLElement | null);

    // Text that isn't a date counts as none, and development says so once
    // (Dates spec, How a date is written).
    const reported = new Set<string>();
    const report = (name: string, value: unknown, expected: string) => {
      if (!isDevelopmentMode) return;
      const message = `calendar: ${name} ${JSON.stringify(value)} isn't ${expected}, so it counts as none.`;
      if (reported.has(message)) return;
      reported.add(message);
      warn(message);
    };
    const readDate = (name: string, value: unknown): ISODate | undefined => {
      if (value === undefined || value === null || value === '') {
        return undefined;
      }
      if (isISODate(value)) return value;
      report(name, value, 'a date (YYYY-MM-DD)');
      return undefined;
    };

    const min = () => readDate('minValue', props.minValue());
    const max = () => readDate('maxValue', props.maxValue());

    // The picked dates, sorted: the same list while they are the same, so a
    // selector of the value renders only when it changes. A range is its two
    // ends, or nothing.
    let kept: readonly ISODate[] = [];
    const values = ctx.memo(
      () => [props.value.get() as unknown, props.selectionMode()] as const,
      (raw, mode): readonly ISODate[] => {
        const given = listOf(raw);
        const dates = given
          .map((date) => readDate('value', date))
          .filter((date) => date !== undefined);
        let next: readonly ISODate[];
        if (mode === 'range') {
          if (given.length > 0 && given.length !== 2) {
            report('value', raw, 'a pair of dates');
          }
          next = given.length === 2 && dates.length === 2 ? dates.sort() : [];
        } else if (mode === 'multiple') next = [...new Set(dates)].sort();
        else next = dates.slice(0, 1);
        if (next.join() !== kept.join()) kept = next;
        return kept;
      },
    );
    const value = (): CalendarValue =>
      isMultiple() || (isRange() && values().length > 0)
        ? values()
        : (values()[0] ?? null);

    // The page's language, once an element says it. The server writes
    // `en-US`.
    const inherited = ctx.state('en-US');
    // Which selected days say so in their name too (spec, Announcements), as
    // no reader reads every `aria-selected`:
    // - VoiceOver never does on a grid's cell: `every`, on Apple's platforms.
    // - NVDA reads it on a pick, but leaves it out as focus comes to the only
    //   selected cell of a table: `lone`, on Windows.
    // The server's names are plain: an element says where it runs.
    const named = ctx.state<'none' | 'lone' | 'every'>('none');
    elementEffect(ctx, calendarElement, (element) => {
      const read = () => inherited.set(localeOf(element) ?? 'en-US');
      const view = element.ownerDocument.defaultView;
      ctx.batch(() => {
        read();
        if (!view) return;
        named.set(isApple(view) ? 'every' : isWindows(view) ? 'lone' : 'none');
      });
      return watchLanguage(element.ownerDocument, () => ctx.batch(read));
    });
    const locale = () => canonicalLocale(props.locale()) ?? inherited.get();
    const names = ctx.memo(() => [locale()] as const, calendarNames);
    const weekStart = ctx.memo(
      () => [props.weekStartsOn(), locale()] as const,
      (day, tag) =>
        day !== undefined && Number.isInteger(day) && day >= 0 && day <= 6
          ? day
          : weekStartOf(tag),
    );

    // Today by the clock: read at first, when it starts and when focus comes
    // in, so a page left open overnight is right without a timer.
    const readClock = (): ISODate => {
      const timeZone = props.timeZone() || undefined;
      try {
        return todayIn(timeZone);
      } catch {
        report('timeZone', timeZone, 'a time zone');
        return todayIn();
      }
    };
    const clock = ctx.state(readClock());
    const checkClock = () => clock.set(readClock());
    ctx.effect(checkClock);
    ctx.watch(props.timeZone, checkClock);
    const today = () => readDate('today', props.today()) ?? clock.get();

    /**
     * A first month from which every month shown is within the limits, or as
     * many as there are.
     */
    const fit = (first: ISOMonth): ISOMonth => {
      const low = min();
      const high = max();
      const last = shiftMonth(
        monthOf(high ?? '9999-12-31'),
        1 - visibleMonths(),
      );
      const next = first > last ? last : first;
      return low !== undefined && next < monthOf(low) ? monthOf(low) : next;
    };

    // The month shown while `month` is unset: the value's, else today's, and
    // from the first page or pick on, the one shown then. Clearing the last
    // date doesn't leave the month a person is looking at.
    const settled = ctx.state<ISOMonth | null>(null);
    const month = (): ISOMonth => {
      const given = props.month.get();
      if (isISOMonth(given)) return given;
      if (given) report('month', given, 'a month (YYYY-MM)');
      const kept = settled.get();
      if (kept !== null) return kept;
      const date = values()[0] ?? clampDate(today(), min(), max());
      // A value outside the limits shows its month all the same.
      return isOutside(date) ? monthOf(date) : fit(monthOf(date));
    };

    const layout = ctx.memo(
      () =>
        [
          month(),
          visibleMonths(),
          weekStart(),
          props.hasAdjacentDays(),
          props.hasFixedWeeks(),
        ] as const,
      (shown, count, first, hasAdjacentDays, hasFixedWeeks): Layout => {
        const months = Array.from({ length: count }, (_, index) =>
          shiftMonth(shown, index),
        );
        const start = `${shown}-01`;
        const end = lastDayOf(months.at(-1)!);
        return {
          months,
          weekStart: first,
          // A date is in one place: the days around are those before the
          // first month and after the last one.
          dates: months.flatMap((each) =>
            monthDates(each, {
              weekStart: first,
              hasAdjacentDays,
              hasFixedWeeks,
            }).map((date) =>
              date === null ||
              monthOf(date) === each ||
              (each === shown && date < start) ||
              (each === months.at(-1) && date > end)
                ? date
                : null,
            ),
          ),
        };
      },
    );
    const dateAt = (key: string): ISODate | null =>
      layout().dates[indexOf(key)] ?? null;
    /** The place of a date of a month shown, else `null`. */
    const placeOf = (date: ISODate | null | undefined): string | null => {
      const { months, dates } = layout();
      return date && months.includes(monthOf(date))
        ? String(dates.indexOf(date))
        : null;
    };
    const isOutside = (date: ISODate) => clampDate(date, min(), max()) !== date;
    // A matcher that names no date matches none: development says so.
    const checkMatchers = (matchers: UnavailableDates | undefined) => {
      if (!isDevelopmentMode || !Array.isArray(matchers)) return;
      for (const matcher of matchers as readonly unknown[]) {
        const { start, end, weekdays } = Object(matcher) as Record<
          string,
          unknown
        >;
        if (isISODate(matcher) || Array.isArray(weekdays)) continue;
        if (isISODate(start) && isISODate(end)) continue;
        report('unavailableDates', matcher, 'a date or a span of dates');
      }
    };
    checkMatchers(props.unavailableDates());
    ctx.watch(props.unavailableDates, checkMatchers);
    const isTaken = (date: ISODate) =>
      isUnavailable(date, props.unavailableDates());
    /** Whether a date can be picked, once the calendar isn't read-only. */
    const isFree = (date: ISODate | null): date is ISODate =>
      date !== null && !isDisabled() && !isOutside(date) && !isTaken(date);
    /** Whether a person may pick a date now. */
    const canPick = (date: ISODate | null): date is ISODate =>
      !isReadOnly() && isFree(date);

    // The places as a list, for roving focus: the days of the month within
    // the limits take focus. Unavailable ones do too, so a screen reader
    // user learns why they are skipped.
    const collection = ctx.memo(
      () => [layout(), min(), max(), isDisabled()] as const,
      ({ months, dates }, low, high, isOff) =>
        createListCollection(
          dates.map((date, index) => ({
            key: String(index),
            isDisabled:
              isOff ||
              date === null ||
              monthOf(date) !== months[Math.floor(index / MONTH_PLACES)] ||
              clampDate(date, low, high) !== date,
          })),
        ),
    );

    // Months.
    const canGo = (direction: Direction): boolean => {
      const low = min();
      const high = max();
      return direction < 0
        ? month() > monthOf(low ?? '0001-01-01')
        : shiftMonth(month(), visibleMonths() - 1) <
            monthOf(high ?? '9999-12-31');
    };
    /** The first month to show for a date: the one now while it is there. */
    const monthFor = (date: ISODate): ISOMonth => {
      const shown = month();
      const count = visibleMonths();
      if (placeOf(date) !== null) return shown;
      const wanted = monthOf(date);
      if (!props.shouldPageByMonth()) {
        const pages = Math.floor(monthsBetween(shown, wanted) / count);
        return fit(shiftMonth(shown, pages * count));
      }
      return fit(wanted < shown ? wanted : shiftMonth(wanted, 1 - count));
    };
    /** Keeps the month shown now, while the consumer names none. */
    const settle = () => settled.set(month());
    /** Asks for a month. `false` when it was refused at once. */
    const requestMonth = (next: ISOMonth, change: ChangeOptions): boolean => {
      settle();
      return props.month.set(next, change) || props.month.isControlled();
    };

    // The date focus goes to once its month is shown, and where focus was
    // when it was asked for: a consumer may show the month much later, and
    // focus that went elsewhere meanwhile stays there.
    let target: {
      readonly date: ISODate;
      readonly from: Element | null;
      readonly timer: ReturnType<typeof setTimeout>;
    } | null = null;
    const focusedElement = (): Element | null => {
      const element = calendarElement();
      return element && focusedElementIn(element);
    };
    const forgetTarget = () => {
      if (target) clearTimeout(target.timer);
      target = null;
    };
    ctx.effect(() => forgetTarget);
    /** Shows a date of another month, and moves focus to it. */
    const focusIn = (date: ISODate, change: ChangeOptions) => {
      forgetTarget();
      target = {
        date,
        from: focusedElement(),
        timer: setTimeout(forgetTarget, WAIT),
      };
      if (!requestMonth(monthFor(date), change)) forgetTarget();
    };

    // The day focused last, or the one `showDate()` named: where Tab lands
    // while its month is shown.
    const remembered = ctx.state<ISODate | null>(null);
    /**
     * The date that was picked while its day has focus, until focus leaves
     * it: NVDA reads the attribute change there, and would say a new name
     * too.
     */
    const justPicked = ctx.state<ISODate | null>(null);
    /** Focus is on a date, or about to be. */
    const remember = (date: ISODate | null) => {
      remembered.set(date);
      if (date !== justPicked.get()) justPicked.set(null);
      range.aim(date);
    };

    /**
     * Focuses a place once the cells are written: a reader reads the name
     * they have when focus arrives. It is remembered here, since a cell that
     * has focus already, now with another date, hears no `focusin`.
     */
    const focusPlace = (place: string) => {
      remember(dateAt(place));
      ctx.afterFlush(() => roving.focus(place));
    };

    // Before roving focus follows the same change: the places hold other
    // dates now, so it forgets the place focused last. Focus on a day goes to
    // the date a key asked for, else to the day Tab lands on: never to
    // whatever is in its cell now, which may be nothing.
    ctx.watch(layout, () => {
      const isStill = target !== null && target.from === focusedElement();
      const asked = isStill ? placeOf(target?.date) : null;
      if (asked !== null || !isStill) forgetTarget();
      if (asked === null) roving.setTabStop(null);
      const place =
        asked ?? (roving.focusedKey() === null ? null : roving.tabStop());
      if (place !== null) focusPlace(place);
    });
    ctx.watchItems(layout);
    // A composer asks for values too, and tells which one answers those
    // (`api.answersOf()`).
    let isAnswer = () => false;
    // A value set from outside takes the tab stop, unless focus is on a day.
    ctx.watch(values, (dates) => {
      // It replaces a range half picked too, unless it is the one asked for
      // before, which the consumer shows only now.
      if (dates.join() !== asked && !isAnswer()) range.drop();
      asked = null;
      if (roving.focusedKey() !== null) return;
      remembered.set(null);
      roving.setTabStop(null);
    });

    /** The date a key goes to, before the limits. */
    const dateForKey = (
      date: ISODate,
      event: KeyboardEvent,
    ): ISODate | undefined => {
      const { weekStart: first } = layout();
      switch (event.key) {
        case 'ArrowLeft':
        case 'ArrowRight': {
          const isForward =
            (event.key === 'ArrowRight') !== isRtl(event.target as Element);
          return addDays(date, isForward ? 1 : -1);
        }
        case 'ArrowUp':
          return addDays(date, -7);
        case 'ArrowDown':
          return addDays(date, 7);
        case 'Home':
          return startOfWeek(date, first);
        case 'End':
          return addDays(startOfWeek(date, first), 6);
        case 'PageUp':
          return addMonths(date, event.shiftKey ? -12 : -1);
        case 'PageDown':
          return addMonths(date, event.shiftKey ? 12 : 1);
        default:
          return undefined;
      }
    };

    const roving = createRovingFocus(ctx, {
      collection,
      element: dayElement,
      root: calendarElement,
      initialKey: () => {
        const list = collection();
        const isStop = (key: string | null): key is string =>
          key !== null && list.isEnabled(key);
        return (
          [remembered.get(), range.first(), ...values(), today()]
            .map(placeOf)
            .find(isStop) ?? null
        );
      },
      move(key, event) {
        const from = dateAt(key);
        if (from === null) return undefined;
        const asked = dateForKey(from, event);
        if (asked === undefined) return undefined;
        const date = clampDate(asked, min(), max());
        const place = placeOf(date);
        if (place !== null) {
          forgetTarget();
          return place;
        }
        focusIn(date, changeOf('navigation', event));
        // The key is taken; focus follows the month (above).
        return key;
      },
      onEnter(key) {
        if (roving.focusedKey() === null) {
          // A new day never turns the page under the user.
          const shown = month();
          checkClock();
          if (month() !== shown) settled.set(shown);
        }
        remember(dateAt(key));
      },
      // The day with focus is outside new limits: the day Tab lands on,
      // rather than the next place.
      fallback() {
        roving.setTabStop(null);
        const stop = roving.tabStop();
        return stop === null ? undefined : dayElement(stop);
      },
    });

    const focusWithin = createFocusWithin(ctx, {
      part: 'root',
      isDisabled,
    });

    // The range asked for last, until the value changes.
    let asked: string | null = null;
    const setRange = (pair: DatePair, change: ChangeOptions): boolean => {
      if (pair.join() === values().join()) return true;
      asked = pair.join();
      settle();
      const isTaken = props.value.set(pair, change);
      if (isTaken) asked = null;
      return isTaken;
    };
    // A composer hears a finished pick here: one that changes nothing
    // reports no `valueChange` (`api.onPicked()`).
    let onPicked: (() => void) | undefined;
    const range = createRangePicker(ctx, {
      isActive: () => isRange() && !isDisabled() && !isReadOnly(),
      value: () => (isRange() ? values() : []),
      canPick,
      minDays: props.minDays,
      maxDays: props.maxDays,
      allowsUnavailable: props.allowsUnavailableInRange,
      unavailableDates: props.unavailableDates,
      root: calendarElement,
      dayElement,
      dateAt,
      keyAt(x, y) {
        const root = calendarElement()?.getRootNode() as Document | undefined;
        const hit = root?.elementFromPoint(x, y);
        if (!hit) return null;
        return (
          collection().keys.find((key) => dayElement(key)?.contains(hit)) ??
          null
        );
      },
      focusedDate: () => {
        const key = roving.focusedKey();
        return key === null ? null : dateAt(key);
      },
      pressHandlers: () => press.handlers,
      onStart() {
        settle();
        const document = calendarElement()?.ownerDocument;
        if (!document) return;
        announce(props.rangeEndPrompt(), { document, politeness: 'polite' });
      },
      onPick(pair, change) {
        const isTaken = setRange(pair, change);
        onPicked?.();
        return isTaken;
      },
      onDrop: (date, change) => {
        hover.setHovered(null);
        const place = placeOf(date);
        if (place === null) focusIn(date, change);
        else focusPlace(place);
      },
    });
    // A form's reset puts back a value that may be the one there is.
    ctx.watch(() => field.view()?.epoch, range.drop);
    /** Whether a press on a day does something now. */
    const canPress = (date: ISODate | null): date is ISODate =>
      canPick(date) && (!isRange() || range.canPress(date));

    /** Picks a date, or takes it back, as a press on it does. */
    const pick = (date: ISODate, change: ChangeOptions): boolean => {
      if (!canPick(date)) return false;
      if (isRange()) return range.press(date, change);
      const current = values();
      const isPicked = current.includes(date);
      settle();
      if (isMultiple()) {
        return props.value.set(
          isPicked
            ? current.filter((each) => each !== date)
            : [...current, date].sort(),
          change,
        );
      }
      if (!isPicked) return props.value.set(date, change);
      return props.allowsEmpty() ? props.value.set(null, change) : true;
    };

    const press = createItemPress(ctx, {
      part: 'day',
      isDisabled: (key) => !canPress(dateAt(key)),
      onPress(key, event) {
        const date = dateAt(key);
        if (!canPress(date)) return;
        const change = changeOf('option', event);
        pick(date, change);
        // A day of the month before or after shows its month.
        if (placeOf(date) === null) focusIn(date, change);
        if (!isRange()) onPicked?.();
      },
    });
    const hover = createItemHover(ctx, {
      part: 'day',
      // Read-only days hover, as Listbox's options do.
      isDisabled(key) {
        const date = dateAt(key);
        return !isFree(date) || (!isReadOnly() && !canPress(date));
      },
      presses: [press],
    });

    const dayHandlers = mergeHandlers(
      {
        mousedown(event, key) {
          // A place that takes no focus leaves it where it is, rather than
          // dropping it to the page.
          if (!collection().isEnabled(key)) event.preventDefault();
        },
      },
      hover.handlers,
      // Before the press, which a drag takes over from.
      range.dayHandlers,
      press.handlers,
      roving.handlers,
    );

    // The month Previous and Next went to is announced once: when a hold
    // ends, or when a consumer that controls it shows it.
    let unsaid: {
      from: ISOMonth;
      timer: ReturnType<typeof setTimeout> | undefined;
    } | null = null;
    const forgetUnsaid = () => {
      clearTimeout(unsaid?.timer);
      unsaid = null;
    };
    ctx.effect(() => forgetUnsaid);
    /** The heading's text: the month shown, or the first and the last. */
    const heading = () => {
      const { months } = layout();
      return names().months(months[0]!, months.at(-1)!);
    };
    const say = () => {
      if (!unsaid || repeatPress.isHeld()) return;
      if (month() === unsaid.from) {
        unsaid.timer ??= setTimeout(forgetUnsaid, WAIT);
        return;
      }
      forgetUnsaid();
      const document = calendarElement()?.ownerDocument;
      if (!document) return;
      announce(heading(), { document, politeness: 'polite' });
    };
    ctx.watch(month, say);

    /** Turns to a month, and says so. */
    const turnTo = (next: ISOMonth, change: ChangeOptions): boolean => {
      const from = month();
      if (!requestMonth(next, change)) return false;
      unsaid ??= { from, timer: undefined };
      say();
      return true;
    };
    const go = (direction: Direction, change: ChangeOptions): boolean => {
      if (isDisabled() || !canGo(direction)) return false;
      const step = props.shouldPageByMonth() ? 1 : visibleMonths();
      return turnTo(fit(shiftMonth(month(), direction * step)), change);
    };
    const chooseMonth = createMonthSelects(ctx, {
      month,
      names,
      min,
      max,
      onChoose(next, event) {
        if (next !== month()) turnTo(next, changeOf('option', event));
      },
    });

    const repeatPress = createRepeatPress(ctx, {
      onStep: (event) =>
        go(
          event.target === partElement(ctx, 'next') ? 1 : -1,
          changeOf('step', event),
        ),
    });
    // The button held now stays enabled until it is released, so a press
    // held to a limit ends as any press does (NumberInput).
    const held = ctx.state<Direction | null>(null);
    const pager = (direction: Direction, part: 'previous' | 'next') =>
      ctx.use(
        button,
        () => ({
          isDisabled:
            isDisabled() || (!canGo(direction) && held.get() !== direction),
          // Focus stays on it at a limit, but not in a disabled calendar.
          isFocusableWhenDisabled: !isDisabled(),
          onPressStart: (event: PressEvent) => {
            held.set(direction);
            repeatPress.onPressStart(event);
          },
          onPressEnd: (event: PressEvent) => {
            held.set(null);
            repeatPress.onPressEnd(event);
            say();
          },
          onPress: repeatPress.onPress,
        }),
        { parts: { root: part, ...NO_ITEM_PARTS } },
      );
    const previous = pager(-1, 'previous');
    const next = pager(1, 'next');

    const focusTarget = () => {
      const stop = roving.tabStop();
      return stop === null ? null : dayElement(stop);
    };
    // In a form, the form holds the value (Form spec, Field binds).
    field.bindValue({
      value: props.value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      kind: 'select',
      defaultTrigger: 'change',
      isFocusWithin: focusWithin.isFocusWithin,
      focusTarget,
      // Nothing submits natively (Summary).
      submitControls: () => [],
      isControlSubmitted: false,
    });

    // The grid is named by the heading while there is one.
    const hasHeading = ctx.state(false);
    elementEffect(
      ctx,
      () => partElement(ctx, 'heading'),
      () => {
        ctx.batch(() => hasHeading.set(true));
        return () => hasHeading.set(false);
      },
    );

    // So is a grid by its own heading, once there is one.
    const headed = ctx.state<ReadonlySet<string>>(NO_KEYS);
    ctx.itemEffect('gridHeading', (key) => {
      const change = (isThere: boolean) =>
        ctx.batch(() => {
          const next = new Set(headed.get());
          if (isThere) next.add(key);
          else next.delete(key);
          headed.set(next);
        });
      change(true);
      return () => change(false);
    });

    // What the items show besides props, whose changes write them all.
    for (const read of [
      names,
      today,
      isDisabled,
      isReadOnly,
      field.isInvalid,
      hasHeading.get,
      headed.get,
      named.get,
    ] as (() => unknown)[]) {
      ctx.watchItems(read);
    }
    const marks = ctx.memo(
      () => {
        const [start, end] = range.shown() ?? [];
        const isPair = isRange();
        // What says which days can end a range, while one is being picked.
        const rules =
          range.first() === null
            ? []
            : [
                props.minDays(),
                props.maxDays(),
                props.allowsUnavailableInRange(),
                min(),
                max(),
              ];
        return [
          values(),
          layout(),
          isPair,
          range.first(),
          start,
          end,
          isPair ? props.unavailableDates() : undefined,
          ...rules,
        ] as const;
      },
      (dates, { dates: places }, isPair, first, start, end, ..._rules) =>
        places.map((date): number => {
          if (date === null) return 0;
          if (!isPair) return dates.includes(date) ? SELECTED : 0;
          const isEnd = date === start || date === end;
          // While one end is picked, it alone is selected.
          const isIn = start !== undefined && date >= start && date <= end!;
          const isPicked =
            first === null ? isIn && (isEnd || !isTaken(date)) : date === first;
          return (
            (isPicked ? SELECTED : 0) +
            (isIn ? IN_RANGE : 0) +
            (date === start ? RANGE_START : 0) +
            (date === end ? RANGE_END : 0) +
            (first !== null && date !== first && !range.canPress(date)
              ? REFUSED
              : 0)
          );
        }),
    );
    const marked = ctx.memo(
      () => [marks(), layout()] as const,
      (...both) => both,
    );
    ctx.watchItems(marked, ([now], [before]) =>
      now.flatMap((mark, index) =>
        // A selected day may be its grid's only one now, or no more.
        mark === before[index] && !(mark & SELECTED) ? [] : [String(index)],
      ),
    );
    ctx.watch(marked, ([now, shown], [before, shownBefore]) => {
      // Another month in the same places picks nothing.
      const key = roving.focusedKey();
      const index = key === null ? -1 : indexOf(key);
      if (
        shown === shownBefore &&
        (now[index] ?? 0) & ~(before[index] ?? 0) & SELECTED
      ) {
        justPicked.set(dateAt(key!));
      }
    });
    followItems(ctx, () => placeOf(justPicked.get()));
    ctx.watch(roving.focusedKey, (key) => {
      if (key === null) justPicked.set(null);
    });
    /** Whether a selected day's name says so, as no reader would. */
    const isNamed = (key: string): boolean => {
      if (named.get() !== 'lone') return named.get() === 'every';
      if (dateAt(key) === justPicked.get()) return false;
      const start = Math.floor(indexOf(key) / MONTH_PLACES) * MONTH_PLACES;
      const inGrid = marks().slice(start, start + MONTH_PLACES);
      return inGrid.filter((mark) => mark & SELECTED).length === 1;
    };
    followItems(ctx, () =>
      focusWithin.isFocusVisible() ? roving.focusedKey() : null,
    );

    return {
      field: labelling,
      isDisabled,
      isReadOnly,
      mode: () => (isRange() ? 'range' : isMultiple() ? 'multiple' : 'single'),
      /** `aria-multiselectable`: more than one date can be selected. */
      hasSeveral: () => isMultiple() || isRange(),
      value,
      month,
      heading,
      layout,
      names,
      preview: range.preview,
      isSelecting: () => range.first() !== null,
      rootHandlers: range.rootHandlers,
      chooseMonth,
      previousButton: previous,
      nextButton: next,
      pagerHandlers: repeatPress.handlers,
      /** What names a month's grid: a heading, unless it has the month. */
      gridHeading(key: string): string | undefined {
        if (headed.get().has(key))
          return itemId(ctx.ids.root, 'gridHeading', key);
        return hasHeading.get() && visibleMonths() === 1
          ? ctx.ids.heading
          : undefined;
      },
      canGo,
      /** What the Previous and Next buttons do. */
      previous: (): boolean => go(-1, changeOf('action')),
      next: (): boolean => go(1, changeOf('action')),
      /** Shows a date's month, and makes it the day Tab lands on. */
      showDate(date: ISODate): boolean {
        const read = readDate('showDate()', date);
        if (read === undefined) return false;
        const shown = clampDate(read, min(), max());
        const isFocused = roving.focusedKey() !== null;
        remembered.set(shown);
        const place = placeOf(shown);
        if (place === null) {
          if (isFocused) focusIn(shown, changeOf('action'));
          else requestMonth(monthFor(shown), changeOf('action'));
        } else if (isFocused) focusPlace(place);
        else roving.setTabStop(null);
        return true;
      },
      /**
       * For DatePicker, whose calendar opens and closes. `restart()` starts
       * over, as each opening does: a date's month first, else `fallback`,
       * else today's, and focus will go to that date's day.
       */
      restart(date: ISODate | null, fallback?: ISOMonth) {
        checkClock();
        range.drop();
        const day = clampDate(date ?? today(), min(), max());
        remembered.set(day);
        roving.setTabStop(null);
        const first =
          date === null && isISOMonth(fallback) ? fallback : fit(monthOf(day));
        if (first !== month()) requestMonth(first, changeOf('action'));
      },
      /** The day Tab lands on, which takes focus as it opens. */
      focusTarget,
      dropRange: range.drop,
      today,
      /** Whether a range may run from one day to the other, by its rules. */
      allowsRange: range.allows,
      onPicked: (listener: () => void) => void (onPicked = listener),
      /** Whether the value that has just come answers a composer's change. */
      answersOf: (read: () => boolean) => void (isAnswer = read),
      /** Sets the value as picks would: the agent bridge's path. */
      setValue(given: unknown): boolean {
        const dates = listOf(given);
        if (given === undefined) return false;
        if (isDisabled() || isReadOnly()) return false;
        if (!isMultiple() && !isRange() && dates.length > 1) return false;
        if (!dates.every((date) => isISODate(date) && canPick(date))) {
          return false;
        }
        const [first, second] = dates as ISODate[];
        if (isRange() && first !== undefined) {
          if (second === undefined || dates.length > 2) return false;
          if (!range.allows(first, second)) return false;
          range.drop();
          return setRange(
            first < second ? [first, second] : [second, first],
            changeOf('action'),
          );
        }
        range.drop();
        const next = [...new Set(dates as ISODate[])].sort();
        // A new list with the same dates is no change.
        if (next[0] && next.join() === values().join()) return true;
        settle();
        return props.value.set(
          isMultiple() ? next : (next[0] ?? null),
          changeOf(next.length === 0 ? 'clear' : 'action'),
        );
      },
      /** Shows a month that has a day within the limits: an agent's. */
      setMonth(given: unknown): boolean {
        if (isDisabled() || !isISOMonth(given)) return false;
        const low = min();
        const high = max();
        if (low !== undefined && lastDayOf(given) < low) return false;
        if (high !== undefined && `${given}-01` > high) return false;
        return requestMonth(given, changeOf('action'));
      },
      dateAt,
      /** A day's state, as its attributes say it. */
      day(key: string) {
        const date = dateAt(key);
        const mark = marks()[indexOf(key)] ?? 0;
        const isOff = isDisabled();
        const isFocused = roving.focusedKey() === key;
        return {
          date,
          isFocusable: collection().isEnabled(key),
          isTabStop: roving.tabStop() === key,
          isPicked: (mark & SELECTED) !== 0,
          isInRange: (mark & IN_RANGE) !== 0,
          isRangeStart: (mark & RANGE_START) !== 0,
          isRangeEnd: (mark & RANGE_END) !== 0,
          isToday: date !== null && date === today(),
          isTaken: date !== null && isTaken(date),
          isDisabled:
            isOff ||
            (date !== null && isOutside(date)) ||
            (mark & REFUSED) !== 0,
          isAdjacent: date !== null && !layout().months.includes(monthOf(date)),
          isHovered: hover.hoveredKey() === key,
          isPressed: press.pressedKey() === key,
          isFocused,
          isFocusVisible: isFocused && focusWithin.isFocusVisible(),
        };
      },
      dayHandlers,
      /** What a selected day's name adds, if anything. */
      selectedLabel: (key: string) =>
        isNamed(key) ? props.selectedLabel() : '',
    };
  },
  expose({ api }) {
    return {
      value: api.value(),
      month: api.month(),
      heading: api.heading(),
      dates: api.layout().dates,
      preview: api.preview(),
      canGoPrevious: api.canGo(-1),
      canGoNext: api.canGo(1),
      isDisabled: api.isDisabled(),
      isReadOnly: api.isReadOnly(),
      isInvalid: api.field.api.isInvalid(),
    };
  },
  connect({ props, ids, api }) {
    const { root, control, ...parts } = api.field.connect();
    const isDisabled = flag(api.isDisabled());
    const select = (label: string): DomPartProps => ({
      attrs: {
        'aria-label': label,
        disabled: isDisabled,
        'data-disabled': isDisabled,
      },
      on: { change: api.chooseMonth },
    });
    const state = { 'data-readonly': flag(api.isReadOnly()) };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    const pager = (
      composed: typeof api.previousButton,
      label: string,
    ): DomPartProps => {
      const part = composed.connect().root as DomPartProps;
      return {
        ...part,
        attrs: { ...part.attrs, 'aria-label': label },
        // No context menu over a held button.
        on: mergeHandlers(part.on ?? {}, api.pagerHandlers),
      };
    };
    return {
      root: {
        ...control,
        attrs: {
          ...root.attrs,
          ...control.attrs,
          ...state,
          role: 'group',
          'data-selecting': flag(api.isSelecting()),
        },
        on: mergeHandlers((control as DomPartProps).on ?? {}, api.rootHandlers),
      },
      // A group can't be labelled natively: no `for`, whatever the label's
      // tag.
      label: withState({ attrs: { ...parts.label.attrs, for: undefined } }),
      heading: {
        attrs: { id: ids.heading },
        properties: { textContent: api.heading() },
      },
      previous: pager(api.previousButton, props.previousLabel()),
      next: pager(api.nextButton, props.nextLabel()),
      monthSelect: select(props.monthLabel()),
      yearSelect: select(props.yearLabel()),
      description: withState(parts.description),
      error: withState(parts.error),
      errorText: withState(parts.errorText),
    };
  },
  connectItem({ props, ids, api }, part, key) {
    const index = indexOf(key);
    const names = api.names();
    const { months, dates, weekStart } = api.layout();
    const month = months[index];
    switch (part) {
      case 'grid': {
        const heading = api.gridHeading(key);
        const field = api.field.api;
        const isReadOnly = api.isReadOnly();
        const isDisabled = api.isDisabled();
        return {
          attrs: {
            role: 'grid',
            'aria-labelledby': heading,
            'aria-label':
              heading === undefined && month !== undefined
                ? names.month(month)
                : undefined,
            'aria-multiselectable': api.hasSeveral() ? 'true' : undefined,
            'aria-readonly': isReadOnly ? 'true' : undefined,
            'aria-disabled': isDisabled ? 'true' : undefined,
            'data-disabled': flag(isDisabled),
            'data-readonly': flag(isReadOnly),
            'data-invalid': flag(field.isInvalid()),
            'data-required': flag(props.isRequired()),
          },
        };
      }
      case 'gridHeading':
        return {
          attrs: { id: itemId(ids.root, part, key) },
          properties: {
            textContent: month === undefined ? '' : names.month(month),
          },
        };
      case 'weekday':
        return {
          // Each day's name has its weekday.
          attrs: { 'aria-hidden': 'true' },
          properties: {
            textContent:
              index >= 0 && index < months.length * 7
                ? names.weekday((weekStart + index) % 7, props.weekdayFormat())
                : '',
          },
        };
      case 'week': {
        const shown = (
          index < 0 ? [] : dates.slice(index * 7, index * 7 + 7)
        ).filter((date) => date !== null);
        return {
          attrs: {
            role: 'row',
            // Else VoiceOver reads every date of the week.
            'aria-label':
              shown.length > 0
                ? names.week(shown[0]!, shown.at(-1)!)
                : undefined,
            hidden: flag(shown.length === 0 && !props.hasFixedWeeks()),
          },
        };
      }
    }
    const day = api.day(key);
    const { date } = day;
    const state = {
      'data-selected': flag(day.isPicked),
      'data-in-range': flag(day.isInRange),
      'data-range-start': flag(day.isRangeStart),
      'data-range-end': flag(day.isRangeEnd),
      'data-today': flag(day.isToday),
      'data-unavailable': flag(day.isTaken),
      'data-adjacent': flag(day.isAdjacent),
      'data-empty': flag(date === null),
      'data-hovered': flag(day.isHovered),
      'data-pressed': flag(day.isPressed),
      'data-focused': flag(day.isFocused),
      'data-focus-visible': flag(day.isFocusVisible),
      'data-disabled': flag(day.isDisabled),
    };
    if (part === 'dayNumber') {
      return {
        attrs: state,
        properties: { textContent: date === null ? '' : names.number(date) },
      };
    }
    const selected = day.isPicked ? api.selectedLabel(key) : '';
    const result: DomItemPartProps = {
      attrs: {
        role: 'gridcell',
        tabindex: day.isFocusable ? (day.isTabStop ? '0' : '-1') : undefined,
        'aria-label':
          date === null
            ? undefined
            : [names.day(date), selected].filter(Boolean).join(', '),
        // Left off the others: NVDA would say "not selected" on every day.
        'aria-selected': day.isPicked ? 'true' : undefined,
        'aria-current': day.isToday ? 'date' : undefined,
        'aria-disabled':
          date !== null && (day.isDisabled || day.isTaken) ? 'true' : undefined,
        ...state,
      },
      on: api.dayHandlers,
    };
    return result as ItemPartProps;
  },
  // The agent bridge's calendar, under UI SDK's names (agent bridge spec).
  agent: {
    kind: 'calendar',
    state: {
      value: (state) => state.value,
      month: (state) => state.month,
      mode: (_state, api) => api.mode(),
    },
    actions: {
      // No `args`: the bridge knows one item or a list, and this takes either,
      // by mode. `setValue()` checks the dates itself.
      setValue: { run: (api, [value]) => api.setValue(value) },
      setMonth: { args: ['text'], run: (api, [month]) => api.setMonth(month) },
      previous: { run: (api) => api.previous() },
      next: { run: (api) => api.next() },
    },
  },
});
