/**
 * Calendar, from the approved spec (`./spec.md`) and the Dates spec
 * (`../dates.md`): a month as a grid of days to pick one date or several
 * from. Step 1 of its build: ranges, several months and the month and year
 * selects come next.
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
  monthOf,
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
  isDevelopmentMode,
  isRtl,
  localeOf,
  mergeHandlers,
  partElement,
  warn,
  watchLanguage,
} from '../../dom';
import type { DomItemPartProps, DomPartProps, PressEvent } from '../../dom';
import { focusedElementIn } from '../../dom/focusable';
import type { ChangeOptions, ItemPartProps, PartProps } from '../../runtime';
import { bindable, defineBehavior, prop } from '../../runtime';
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

export type CalendarSelectionMode = 'single' | 'multiple';

/** One date, a sorted list of them, or `null` for none. */
export type CalendarValue = ISODate | readonly ISODate[] | null;

type Direction = 1 | -1;

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** How long a change the consumer controls is waited for, in ms. */
const WAIT = 1000;

/** What a place shows. */
interface Layout {
  readonly month: ISOMonth;
  readonly weekStart: number;
  readonly dates: readonly (ISODate | null)[];
}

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
    'description',
    'error',
    'errorText',
  ],
  itemParts: ['grid', 'weekday', 'week', 'day', 'dayNumber'],
  links: [formLink],
  props: {
    selectionMode: prop<CalendarSelectionMode>('single'),
    // A date as plain text in the attribute, a list as JSON.
    value: bindable<CalendarValue>(null, { type: 'string' }),
    // Unset, the value's month, else today's.
    month: bindable<ISOMonth | undefined>(undefined, { type: 'string' }),
    minValue: prop<ISODate | undefined>(undefined, { type: 'string' }),
    maxValue: prop<ISODate | undefined>(undefined, { type: 'string' }),
    unavailableDates: prop<UnavailableDates | undefined>(undefined, {
      type: 'json',
    }),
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
    // selector of the value renders only when it changes.
    let kept: readonly ISODate[] = [];
    const values = ctx.memo(
      () => [props.value.get() as unknown, isMultiple()] as const,
      (raw, isList): readonly ISODate[] => {
        const dates = listOf(raw)
          .map((date) => readDate('value', date))
          .filter((date) => date !== undefined);
        const next = isList ? [...new Set(dates)].sort() : dates.slice(0, 1);
        if (next.join() !== kept.join()) kept = next;
        return kept;
      },
    );
    const value = (): CalendarValue =>
      isMultiple() ? values() : (values()[0] ?? null);

    // The page's language, once an element says it. The server writes
    // `en-US`.
    const inherited = ctx.state('en-US');
    elementEffect(ctx, calendarElement, (element) => {
      const read = () => inherited.set(localeOf(element) ?? 'en-US');
      ctx.batch(read);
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

    // The month shown while `month` is unset: the value's, else today's, and
    // from the first page or pick on, the one shown then. Clearing the last
    // date doesn't leave the month a person is looking at.
    const settled = ctx.state<ISOMonth | null>(null);
    const month = (): ISOMonth => {
      const given = props.month.get();
      if (isISOMonth(given)) return given;
      if (given) report('month', given, 'a month (YYYY-MM)');
      return (
        settled.get() ??
        monthOf(values()[0] ?? clampDate(today(), min(), max()))
      );
    };

    const layout = ctx.memo(
      () =>
        [
          month(),
          weekStart(),
          props.hasAdjacentDays(),
          props.hasFixedWeeks(),
        ] as const,
      (shown, first, hasAdjacentDays, hasFixedWeeks): Layout => ({
        month: shown,
        weekStart: first,
        dates: monthDates(shown, {
          weekStart: first,
          hasAdjacentDays,
          hasFixedWeeks,
        }),
      }),
    );
    const dateAt = (key: string): ISODate | null =>
      layout().dates[indexOf(key)] ?? null;
    /** The place of a date of the month shown, else `null`. */
    const placeOf = (date: ISODate | null | undefined): string | null => {
      const { month: shown, dates } = layout();
      return date && monthOf(date) === shown
        ? String(dates.indexOf(date))
        : null;
    };
    const isOutside = (date: ISODate) => clampDate(date, min(), max()) !== date;
    const isTaken = (date: ISODate) =>
      isUnavailable(date, props.unavailableDates());
    /** Whether a person may pick a date now. */
    const canPick = (date: ISODate | null): date is ISODate =>
      date !== null &&
      !isDisabled() &&
      !isReadOnly() &&
      !isOutside(date) &&
      !isTaken(date);

    // The places as a list, for roving focus: the days of the month within
    // the limits take focus. Unavailable ones do too, so a screen reader
    // user learns why they are skipped.
    const collection = ctx.memo(
      () => [layout(), min(), max(), isDisabled()] as const,
      ({ month: shown, dates }, low, high, isOff) =>
        createListCollection(
          dates.map((date, index) => ({
            key: String(index),
            isDisabled:
              isOff ||
              date === null ||
              monthOf(date) !== shown ||
              clampDate(date, low, high) !== date,
          })),
        ),
    );

    // Months.
    const canGo = (direction: Direction): boolean => {
      const shown = month();
      const other = shiftMonth(shown, direction);
      if (other === shown) return false;
      const low = min();
      const high = max();
      return direction < 0
        ? low === undefined || lastDayOf(other) >= low
        : high === undefined || `${other}-01` <= high;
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
      if (!requestMonth(monthOf(date), change)) forgetTarget();
    };

    // The day focused last, or the one `showDate()` named: where Tab lands
    // while its month is shown.
    const remembered = ctx.state<ISODate | null>(null);

    /**
     * Focuses a place once the cells are written: a reader reads the name
     * they have when focus arrives. It is remembered here, since a cell that
     * has focus already, now with another date, hears no `focusin`.
     */
    const focusPlace = (place: string) => {
      remembered.set(dateAt(place));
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
      ctx.invalidateItems();
    });
    // A value set from outside takes the tab stop, unless focus is on a day.
    ctx.watch(values, () => {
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
      root: () => ctx.itemElement('grid', '0') as HTMLElement | null,
      initialKey: () => {
        const list = collection();
        const isStop = (key: string | null): key is string =>
          key !== null && list.isEnabled(key);
        return (
          [remembered.get(), ...values(), today()].map(placeOf).find(isStop) ??
          null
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

    /** Picks a date, or takes it back, as a press on it does. */
    const pick = (date: ISODate, change: ChangeOptions): boolean => {
      if (!canPick(date)) return false;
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
      isDisabled: (key) => !canPick(dateAt(key)),
      onPress(key, event) {
        const date = dateAt(key);
        if (!canPick(date)) return;
        const change = changeOf('option', event);
        pick(date, change);
        // A day of the month before or after shows its month.
        if (placeOf(date) === null) focusIn(date, change);
      },
    });
    const hover = createItemHover(ctx, {
      part: 'day',
      isDisabled: (key) => !canPick(dateAt(key)),
      presses: [press],
    });

    const dayHandlers = mergeHandlers(
      {
        mousedown(event, key) {
          // A place that takes no focus leaves it where it is, rather than
          // dropping it to the page.
          if (!collection().isEnabled(key)) event.preventDefault();
        },
        focusin(_event, key) {
          if (roving.focusedKey() === null) {
            // A new day never turns the page under the user.
            const shown = month();
            checkClock();
            if (month() !== shown) settled.set(shown);
          }
          remembered.set(dateAt(key));
        },
      },
      hover.handlers,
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
    const say = () => {
      if (!unsaid || repeatPress.isHeld()) return;
      if (month() === unsaid.from) {
        unsaid.timer ??= setTimeout(forgetUnsaid, WAIT);
        return;
      }
      forgetUnsaid();
      const document = calendarElement()?.ownerDocument;
      if (!document) return;
      announce(names().month(month()), { document, politeness: 'polite' });
    };
    ctx.watch(month, say);

    const go = (direction: Direction, change: ChangeOptions): boolean => {
      if (isDisabled() || !canGo(direction)) return false;
      const from = month();
      if (!requestMonth(shiftMonth(from, direction), change)) return false;
      unsaid ??= { from, timer: undefined };
      say();
      return true;
    };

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

    // In a form, the form holds the value (Form spec, Field binds).
    field.bindValue({
      value: props.value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      kind: 'select',
      defaultTrigger: 'change',
      isFocusWithin: focusWithin.isFocusWithin,
      focusTarget: () => {
        const stop = roving.tabStop();
        return stop === null ? null : dayElement(stop);
      },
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

    // What the items show besides props, whose changes write them all.
    for (const read of [
      names,
      today,
      isDisabled,
      isReadOnly,
      hasHeading.get,
    ] as (() => unknown)[]) {
      ctx.watch(read, () => ctx.invalidateItems());
    }
    const picked = ctx.memo(
      () => [values(), layout()] as const,
      (dates, { dates: places }) =>
        places.flatMap((date, index) =>
          date !== null && dates.includes(date) ? [String(index)] : [],
        ),
    );
    followItems(ctx, picked);
    ctx.watch(focusWithin.isFocusVisible, () => {
      const key = roving.focusedKey();
      if (key !== null) ctx.invalidateItems([key]);
    });

    return {
      field: labelling,
      isDisabled,
      isReadOnly,
      isMultiple,
      value,
      month,
      layout,
      names,
      previousButton: previous,
      nextButton: next,
      pagerHandlers: repeatPress.handlers,
      hasHeading: () => hasHeading.get(),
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
          else requestMonth(monthOf(shown), changeOf('action'));
        } else if (isFocused) focusPlace(place);
        else roving.setTabStop(null);
        return true;
      },
      /** Sets the value as picks would: the agent bridge's path. */
      setValue(given: unknown): boolean {
        const dates = listOf(given);
        if (isDisabled() || isReadOnly()) return false;
        if (!isMultiple() && dates.length > 1) return false;
        if (!dates.every((date) => isISODate(date) && canPick(date))) {
          return false;
        }
        const next = [...new Set(dates as ISODate[])].sort();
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
        const isOff = isDisabled();
        const isFocused = roving.focusedKey() === key;
        return {
          date,
          isFocusable: collection().isEnabled(key),
          isTabStop: roving.tabStop() === key,
          isPicked: date !== null && values().includes(date),
          isToday: date !== null && date === today(),
          isTaken: date !== null && isTaken(date),
          isDisabled: isOff || (date !== null && isOutside(date)),
          isAdjacent: date !== null && monthOf(date) !== month(),
          isHovered: hover.hoveredKey() === key,
          isPressed: press.pressedKey() === key,
          isFocused,
          isFocusVisible: isFocused && focusWithin.isFocusVisible(),
        };
      },
      dayHandlers,
    };
  },
  expose({ api }) {
    return {
      value: api.value(),
      month: api.month(),
      heading: api.names().month(api.month()),
      dates: api.layout().dates,
      canGoPrevious: api.canGo(-1),
      canGoNext: api.canGo(1),
      isDisabled: api.isDisabled(),
      isReadOnly: api.isReadOnly(),
      isInvalid: api.field.api.isInvalid(),
    };
  },
  connect({ props, ids, api }) {
    const { root, control, ...parts } = api.field.connect();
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
        attrs: { ...root.attrs, ...control.attrs, ...state, role: 'group' },
      },
      // A group can't be labelled natively: no `for`, whatever the label's
      // tag.
      label: withState({ attrs: { ...parts.label.attrs, for: undefined } }),
      heading: {
        attrs: { id: ids.heading },
        properties: { textContent: api.names().month(api.month()) },
      },
      previous: pager(api.previousButton, props.previousLabel()),
      next: pager(api.nextButton, props.nextLabel()),
      description: withState(parts.description),
      error: withState(parts.error),
      errorText: withState(parts.errorText),
    };
  },
  connectItem({ props, ids, api }, part, key) {
    const index = indexOf(key);
    const names = api.names();
    const { month, dates, weekStart } = api.layout();
    switch (part) {
      case 'grid': {
        const hasHeading = api.hasHeading();
        const field = api.field.api;
        const isReadOnly = api.isReadOnly();
        const isDisabled = api.isDisabled();
        return {
          attrs: {
            role: 'grid',
            'aria-labelledby': hasHeading ? ids.heading : undefined,
            'aria-label': hasHeading ? undefined : names.month(month),
            'aria-multiselectable': api.isMultiple() ? 'true' : undefined,
            'aria-readonly': isReadOnly ? 'true' : undefined,
            'aria-disabled': isDisabled ? 'true' : undefined,
            'data-disabled': flag(isDisabled),
            'data-readonly': flag(isReadOnly),
            'data-invalid': flag(field.isInvalid()),
            'data-required': flag(props.isRequired()),
          },
        };
      }
      case 'weekday':
        return {
          // Each day's name has its weekday.
          attrs: { 'aria-hidden': 'true' },
          properties: {
            textContent:
              index >= 0 && index < 7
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
    const result: DomItemPartProps = {
      attrs: {
        role: 'gridcell',
        tabindex: day.isFocusable ? (day.isTabStop ? '0' : '-1') : undefined,
        'aria-label': date === null ? undefined : names.day(date),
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
      mode: (_state, api) => (api.isMultiple() ? 'multiple' : 'single'),
    },
    actions: {
      setValue: { args: ['item'], run: (api, [value]) => api.setValue(value) },
      setMonth: { args: ['text'], run: (api, [month]) => api.setMonth(month) },
      previous: { run: (api) => api.previous() },
      next: { run: (api) => api.next() },
    },
  },
});
