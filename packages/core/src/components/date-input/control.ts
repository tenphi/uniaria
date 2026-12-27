/**
 * The control under DateInput and TimeInput, from the DateField spec
 * (`../date-field/spec.md`): a value typed in segments. What the segments of
 * a date and of a time hold is in their models (`./segments.ts`,
 * `SegmentModel`), so each definition brings only its own.
 *
 * - **Fixed places** (Dates spec, Fixed places). The consumer renders the
 *   inputs, keyed from `"0"`, and UniAria writes which part of the value each
 *   holds. Every item key here is a place, and one that isn't needed hides.
 * - **What is typed** is a draft over the value (`draft`): the number in each
 *   segment, and the digits of the one being typed. A change is asked for
 *   when a segment is finished, so a year on its way never shows up.
 * - **A change asked for** may be answered later by a consumer that controls
 *   the value, or never. The draft stays on screen meanwhile (`asked`), and
 *   goes when none comes in a while. Another value than the one asked for is an
 *   answer too, for a second, since a consumer may keep a limit: it takes the
 *   place of what was asked for, and of nothing typed since (#717). Later, or
 *   with nothing asked for, it is the consumer's own and replaces all of it.
 * - **Every edit is UniAria's.** `beforeinput` is prevented and the text
 *   written by the binder. What a browser writes on its own (an input
 *   method, autofill, digits typed before the page's script ran) is read
 *   from the input and typed again (`adopt()`).
 *
 * Modelled on UI SDK's date input and React Aria's `useDateSegment`
 * (`references/react-spectrum/packages/react-aria/src/datepicker/`).
 */

import { canonicalLocale } from '../../collections';
import type { ISODate } from '../../collections/dates';
import {
  announce,
  changeOf,
  clearAnnouncer,
  createFieldsetDisabled,
  createFocusWithin,
  createHover,
  createItemHover,
  elementEffect,
  isAndroid,
  isApple,
  isComposing,
  isDevelopmentMode,
  isIOS,
  isRtl,
  localeOf,
  mergeHandlers,
  partEffect,
  partElement,
  warn,
  watchLanguage,
} from '../../dom';
import type {
  DomItemHandlers,
  DomItemPartProps,
  DomPartProps,
} from '../../dom';
import { createLeave, focusedElementIn, holdsFocus } from '../../dom/focusable';
import type {
  ChangeOptions,
  ChangeReason,
  EventSpec,
  ItemPartProps,
  SetupContext,
  ViewContext,
} from '../../runtime';
import { bindable, prop } from '../../runtime';
import { submitImplicitly } from './implicit-submit';
import { isLetter, typePeriod } from './names';
import type {
  Fields,
  Granularity,
  HourCycle,
  SegmentModel,
  SegmentType,
} from './segments';
import { EMPTY_FIELDS, digitOf, isWhole, typeDigit } from './segments';

/** Why the value can't be accepted, under a form's message names. */
export type DateProblem =
  'badInput' | 'rangeUnderflow' | 'rangeOverflow' | 'unavailable';

/** What a place holds, in the public state. */
export interface DateSegment {
  readonly type: SegmentType;
  /** As shown: "12", or what is typed so far. Empty for an empty one. */
  readonly text: string;
  readonly isEmpty: boolean;
}

/** Texts per segment, for the names and the placeholders. */
export type SegmentTexts = Readonly<Partial<Record<SegmentType, string>>>;

/** The digits typed in a segment that may take more. */
interface Typing {
  readonly type: SegmentType;
  readonly text: string;
}

interface Draft {
  readonly fields: Fields;
  readonly typing: Typing | null;
  /** The hours the fields are in: the page's language may change. */
  readonly cycle: HourCycle;
}

/** A value the consumer was asked for. */
export interface Request {
  readonly value: string | null;
  readonly change: ChangeOptions;
  /** The segments it was made of. */
  readonly fields: Fields;
  /**
   * What they are now, if nothing was typed since: an answer to an older one
   * may have changed some.
   */
  readonly shows: Fields;
  readonly cycle: HourCycle;
  /** When it was made, in `turns`. */
  readonly turn: number;
}

/** Counts edits and requests: a range's two dates tell which came first. */
let turns = 0;

/** How long a change the consumer controls is waited for, in ms. */
const WAIT = 1000;

/** The most places a value has: a date with the seconds and AM/PM. */
const PLACES = 7;

/** Elements inside the box that keep their own press. */
const CONTROLS =
  'a[href], button, input, select, textarea, label, [contenteditable], [tabindex]';

/** Typed after a segment's digits, it finishes the segment. */
const SEPARATOR = /^[\p{P}\p{Z}]$/u;

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter(Boolean).join(' ') || undefined;

const PLACE_INDEXES = Array.from({ length: PLACES }, (_, index) => index);

/** What DateInput and TimeInput both take. */
export const segmentProps = {
  value: bindable<string | null>(null, { type: 'string' }),
  minValue: prop<string | undefined>(undefined, { type: 'string' }),
  maxValue: prop<string | undefined>(undefined, { type: 'string' }),
  locale: prop<string | undefined>(undefined, { type: 'string' }),
  hourCycle: prop<HourCycle | undefined>(undefined, { type: 'number' }),
  segmentLabels: prop<SegmentTexts>({}, { attribute: false }),
  segmentPlaceholders: prop<SegmentTexts>({}, { attribute: false }),
  emptyLabel: prop('Empty'),
  isDisabled: prop(false),
  isReadOnly: prop(false, { attribute: 'readonly' }),
};

/** And what the field around one gives it. */
export const controlProps = {
  ...segmentProps,
  isRequired: prop(false),
  // Unset, a whole value outside the limits, or unavailable, is invalid.
  isInvalid: prop<boolean | undefined>(undefined, { type: 'boolean' }),
  // Ids of the label and of the messages around it: the group reads them,
  // and the segments where a reader wouldn't hear them from it.
  labelledBy: prop<string | undefined>(undefined, { type: 'string' }),
  describedBy: prop<string | undefined>(undefined, { type: 'string' }),
};

type Schema = typeof controlProps;
type ControlContext = SetupContext<
  'root',
  Schema,
  Record<never, EventSpec<unknown>>
> & { readonly props: { granularity(): Granularity } };

export interface ControlOptions {
  readonly name: 'date-input' | 'time-input';
  readonly model: SegmentModel;
  /** A value that can't be picked, though it is within the limits. */
  isUnavailable?(value: string): boolean;
}

/**
 * What a field of several controls on one instance tells each of them
 * (DatePicker's start and end): the segments of all are one row.
 */
export interface JoinOptions {
  /** The key of this one's first place: the end of a range counts on. */
  first(): number;
  /** How many keys are its own, the rest being another's. */
  places(): number;
  /**
   * Moves focus on past its last place, or back before its first; `false`
   * when nothing is there.
   */
  onLeave(direction: 1 | -1): boolean;
  /** Every segment of the field, which counts as one text input. */
  segments(): readonly HTMLInputElement[];
  /** The day an empty segment starts at; the clock's without it. */
  today?(): ISODate;
  /**
   * The change of another one that the value that has just come answers: the
   * consumer may move the start of a range as it answers the end.
   */
  answered?(): Request | undefined;
}

export type SegmentsApi = ReturnType<typeof setupSegments>;

export function setupSegments(
  ctx: ControlContext,
  { name: definition, model, isUnavailable }: ControlOptions,
) {
  const { props } = ctx;
  let joined: JoinOptions | undefined;
  // A key counts from the field's first place, an index from this one's.
  const keyOf = (index: number) => String(index + (joined?.first() ?? 0));
  const indexOf = (key: string) => Number(key) - (joined?.first() ?? 0);
  const isOwn = (index: number) =>
    index >= 0 && index < (joined?.places() ?? PLACES);
  const segmentElement = (index: number) =>
    isOwn(index)
      ? ((ctx.itemElement('segment', keyOf(index)) as HTMLInputElement) ?? null)
      : null;
  const segmentElements = () =>
    PLACE_INDEXES.map(segmentElement).filter((element) => element !== null);
  /** The box, or its first segment where there is none. */
  const inputElement = (): HTMLElement | null =>
    partElement(ctx, 'root') ?? segmentElement(0);

  const isInDisabledFieldset = createFieldsetDisabled(ctx, inputElement);
  const isDisabled = () => props.isDisabled() || isInDisabledFieldset();
  const isReadOnly = () => props.isReadOnly();
  const isEditable = () => !isDisabled() && !isReadOnly();

  // Text that isn't a value counts as none, and development says so once
  // (Dates spec, How a date is written).
  const reported = new Set<string>();
  const readValue = (name: string, value: unknown): string | undefined => {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }
    const granularity = props.granularity();
    const isLimit = name !== 'value';
    if (
      typeof value === 'string' &&
      model.isValue(value, granularity, isLimit)
    ) {
      return value;
    }
    if (isDevelopmentMode) {
      const kind =
        definition === 'time-input'
          ? 'a time (HH:mm)'
          : granularity === 'day'
            ? 'a date (YYYY-MM-DD)'
            : 'a date with a time (YYYY-MM-DDTHH:mm)';
      const message = `${definition}: ${name} ${JSON.stringify(value)} isn't ${kind}, so it counts as none.`;
      if (!reported.has(message)) {
        reported.add(message);
        warn(message);
      }
    }
    return undefined;
  };
  const min = () => readValue('minValue', props.minValue());
  const max = () => readValue('maxValue', props.maxValue());
  const committed = ctx.memo(
    () => [props.value.get() as unknown, props.granularity()] as const,
    (raw, _granularity): string | null => readValue('value', raw) ?? null,
  );

  // The page's language, once an element says it. The server writes
  // `en-US`.
  const inherited = ctx.state('en-US');
  elementEffect(ctx, inputElement, (element) => {
    const read = () => inherited.set(localeOf(element) ?? 'en-US');
    ctx.batch(read);
    return watchLanguage(element.ownerDocument, () => ctx.batch(read));
  });
  const locale = () => canonicalLocale(props.locale()) ?? inherited.get();
  const names = ctx.memo(
    () => [locale(), props.granularity(), props.hourCycle()] as const,
    model.names,
  );
  const typeAt = (index: number): SegmentType | undefined =>
    names().types[index];

  // A language written right to left whose dates, or times, go left to
  // right: a page in it would turn the segments around, and 05.04.2026
  // read 2026.04.05.
  // Written here and not as a part prop, so a `dir` of the consumer's wins.
  partEffect(
    ctx,
    'root',
    (element) => {
      if (element.hasAttribute('dir')) return;
      element.dir = 'ltr';
      return () => {
        if (element.dir === 'ltr') element.removeAttribute('dir');
      };
    },
    () => names().isLtrInRtl,
  );

  // VoiceOver on iOS can't focus a spinbutton (React Aria).
  const isOnIOS = ctx.state(false);

  // What is typed over the value; `null` shows the value.
  const draft = ctx.state<Draft | null>(null);
  const fieldsOf = (value: string | null): Fields =>
    value === null ? EMPTY_FIELDS : model.fieldsOf(value, names().cycle);
  const fields = ctx.memo(
    () => [draft.get(), committed(), names().cycle] as const,
    (current, value, cycle) =>
      current
        ? model.recast(current.fields, current.cycle, cycle)
        : fieldsOf(value),
  );
  const numberIn = (type: SegmentType, from = fields()): number | null =>
    from[type] ?? null;
  const valueOf = (from: Fields) => model.valueOf(from, names());
  /**
   * The value as the segments write it: seconds they don't show are no
   * part of it, and `14:30` is `14:30:00` where they do.
   */
  const current = ctx.memo(
    () => [committed(), names()] as const,
    (value, _names) => valueOf(fieldsOf(value)),
  );
  const typingIn = (type: SegmentType): string | null => {
    const typing = draft.get()?.typing;
    return typing?.type === type ? typing.text : null;
  };
  /** A segment's text as the page shows it; empty for an empty one. */
  const textOf = (type: SegmentType): string => {
    const typed = typingIn(type);
    if (typed !== null) return names().digits(typed);
    const value = numberIn(type);
    return value === null ? '' : names().text(type, value);
  };
  /** What a screen reader reads for a segment. */
  const spokenOf = (type: SegmentType): string => {
    const typed = typingIn(type);
    // Half a number isn't a month yet: 1 may become 12.
    if (typed !== null) return names().digits(typed);
    const value = numberIn(type);
    return value === null
      ? props.emptyLabel()
      : names().spoken(type, value, fields());
  };

  /** Every place's text, as one: what the public state is made from. */
  const shown = () => names().types.map(textOf).join('\n');
  const segments = ctx.memo(
    () => [names(), shown()] as const,
    ({ types }, texts): readonly DateSegment[] => {
      const each = texts.split('\n');
      return types.map((type, index) => ({
        type,
        text: each[index]!,
        isEmpty: each[index] === '',
      }));
    },
  );
  /** Something is typed, and it isn't a value. */
  const isUnfinished = () =>
    shown().trim() !== '' && valueOf(fields()) === null;
  const isPartial = () =>
    segments().some(({ isEmpty: isOn }) => isOn) && shown().trim() !== '';

  // Asking for a change.
  /** Values asked for that the consumer hasn't answered yet, in order. */
  let asked: Request[] = [];
  /** When the last of them was asked for. */
  let askedAt = 0;
  /** When a segment was edited last, in `turns`. */
  let editedAt = 0;
  /** The last was asked for in this very task. */
  let isFresh = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** A change went unanswered while a segment was being typed in. */
  let isOverdue = false;
  /**
   * A change back to the value while the consumer still answers the one
   * before. Asked for once it has: now, it would be no change at all.
   */
  let owed: ChangeOptions | null = null;
  /** The last value this draft knows of: another is somebody else's. */
  let known: string | null = null;
  const stopAsking = () => {
    asked = [];
    isOverdue = false;
    owed = null;
    clearTimeout(timer);
  };
  /**
   * The request whose answer is due about now: the oldest one, or at once, in
   * the task it was made in, the last. Those before were met in silence then.
   */
  const due = (): Request | undefined =>
    Date.now() - askedAt < WAIT ? asked.at(isFresh ? -1 : 0) : undefined;
  /** Shows the value again. */
  const goBack = () => {
    stopAsking();
    draft.set(null);
  };
  const giveUp = () => {
    // Never under the person's hands: once the segment is finished.
    if (draft.get()?.typing) isOverdue = true;
    // It has answered: several changes at once, and the last asked for a value
    // that an older one had asked for too. No date, mostly, for half a one.
    else if (!owed && asked.length > 0 && latest() === known) stopAsking();
    else if (!askOwed()) goBack();
  };
  /** Asks for the change that waited, unless the value is it already. */
  const askOwed = (): boolean => {
    const change = owed;
    if (!change || draft.get()?.typing) return false;
    stopAsking();
    if (valueOf(fields()) === current()) return false;
    ask(change);
    return true;
  };
  /**
   * Drops a draft that shows what the value does, unless answers are due that
   * may change the value under it: 11, 12 and 11 again.
   */
  const settleDraft = () => {
    const latest = draft.get();
    if (!latest || latest.typing || asked.length > 0) return;
    const value = valueOf(fields());
    if (value !== null && value === current()) draft.set(null);
  };
  /** `from` with `next` where it is as `before`, so not typed since. */
  const follow = (from: Fields, before: Fields, next: Fields): Fields => {
    const result: Record<string, number | null | undefined> = { ...from };
    for (const type of names().types) {
      if (numberIn(type, from) === numberIn(type, before)) {
        result[type] = next[type];
      }
    }
    return result as Fields;
  };
  /**
   * Takes the answer to a request: `next` is what its segments are then. What was
   * typed since stays, in the draft and in the requests made after it.
   */
  const takeAnswer = (before: Fields, next: Fields) => {
    const { cycle } = names();
    asked = asked.map((each) => ({
      ...each,
      fields: model.recast(each.fields, each.cycle, cycle),
      shows: follow(model.recast(each.shows, each.cycle, cycle), before, next),
      cycle,
    }));
    const latest = draft.get();
    if (!latest) return;
    const { typing } = latest;
    const taken = follow(fields(), before, next);
    draft.set({
      fields: typing
        ? { ...taken, [typing.type]: fields()[typing.type] }
        : taken,
      typing,
      cycle: names().cycle,
    });
  };
  let hasStarted = false;
  ctx.effect(() => {
    // Another value came while it was out of the page.
    if (hasStarted && known !== current()) draft.set(null);
    hasStarted = true;
    known = current();
    return stopAsking;
  });
  ctx.watch(current, (value) => {
    if (value === known) return;
    const previous = known;
    known = value;
    const answered = asked.findIndex(
      (each) => inSegments(each.value) === value,
    );
    const { cycle } = names();
    if (answered >= 0) {
      const request = asked[answered]!;
      asked.splice(0, answered + 1);
      takeAnswer(
        model.recast(request.shows, request.cycle, cycle),
        model.recast(request.fields, request.cycle, cycle),
      );
      if (asked.length === 0 && !askOwed()) stopAsking();
      settleDraft();
      return;
    }
    const other = joined?.answered?.();
    if (!other && due()) {
      if (isFresh) asked.splice(0, asked.length - 1);
      // An answer to each of the others may still come.
      const { shows, cycle: from, change } = asked.shift()!;
      takeAnswer(model.recast(shows, from, cycle), fieldsOf(value));
      if (asked.length > 0) return;
      if (askOwed()) return;
      stopAsking();
      settleDraft();
      // What was typed since asked for nothing, such as half a date after half
      // a date: over the consumer's value it is a change.
      if (draft.get() && !draft.get()!.typing) ask(change);
      return;
    }
    // Of the other date of a range, whose answer may move this one. Without
    // anything typed or asked for here since, all of it gives way.
    const since = Math.max(editedAt, asked.at(-1)?.turn ?? 0);
    if (other && since > other.turn) {
      takeAnswer(fieldsOf(previous), fieldsOf(value));
      settleDraft();
      const rest = asked.length === 0 ? draft.get() : null;
      if (rest && !rest.typing) ask(other.change);
      return;
    }
    stopAsking();
    draft.set(null);
  });

  /** A value as `current()` has it. */
  const inSegments = (value: string | null) => valueOf(fieldsOf(value));
  /** What was asked for last, while its answer is awaited. */
  const latest = (): string | null | undefined =>
    owed ? undefined : asked.at(-1)?.value;
  /**
   * What an edit builds on: the draft, or without one the date that was asked
   * for, such as a picked one, though the segments don't show it yet.
   */
  const base = (): Fields => {
    const awaited = draft.get() || owed ? undefined : asked.at(-1);
    return awaited
      ? model.recast(awaited.fields, awaited.cycle, names().cycle)
      : fields();
  };
  const request = (
    value: string | null,
    change: ChangeOptions,
    shows = fields(),
  ) => {
    asked.push({
      value,
      change,
      fields: shows,
      shows,
      cycle: names().cycle,
      turn: ++turns,
    });
    askedAt = Date.now();
    isFresh = true;
    setTimeout(() => (isFresh = false));
  };

  /** Asks for the value the segments make now, if it is another one. */
  const ask = (change: ChangeOptions) => {
    const value = valueOf(fields());
    // February 31 waits: the month or the year may be typed next.
    if (value === null && isWhole(fields(), names().types)) return;
    const last = asked.length > 0 ? inSegments(asked.at(-1)!.value) : current();
    if (value === last) return isOverdue ? goBack() : settleDraft();
    if (value === current()) {
      owed = change;
      return;
    }
    owed = null;
    let isCanceled = false;
    request(value, change);
    const isTaken = props.value.set(value, {
      ...change,
      cancel() {
        isCanceled = true;
        change.cancel?.();
      },
    });
    if (isCanceled) return goBack();
    if (isTaken) {
      known = value;
      stopAsking();
      settleDraft();
      return;
    }
    isOverdue = false;
    clearTimeout(timer);
    timer = setTimeout(() => ctx.batch(giveUp), WAIT);
  };
  const edit = (next: Fields, typing: Typing | null, change: ChangeOptions) => {
    draft.set({ fields: next, typing, cycle: names().cycle });
    editedAt = ++turns;
    if (!typing) ask(change);
  };

  /** The segments, with the digits being typed taken as a number. */
  const finished = (): Fields => {
    const typing = draft.get()?.typing;
    if (!typing) return base();
    return model.take(fields(), typing.type, typing.text, names().cycle);
  };
  /** The same, for more typing in `place`: its own digits aren't finished. */
  const around = (place: SegmentType): Fields =>
    draft.get()?.typing?.type === place ? fields() : finished();
  /**
   * Takes the digits typed so far. At the end (focus leaves, or Enter) a
   * day the month doesn't have becomes its last one.
   */
  const finish = (change: ChangeOptions, isEnd = false) => {
    const current = draft.get();
    if (!current) return;
    const next = isEnd ? model.settle(finished()) : finished();
    if (current.typing || next !== current.fields) edit(next, null, change);
  };

  // Focus.
  const focusedPlace = ctx.state<number | null>(null);
  /** The place focus moved on to when the one before it was full. */
  let advancedTo: number | null = null;
  /** The letters of AM or PM typed one after the other. */
  let letters = '';
  const selectText = (element: HTMLInputElement) => {
    const select = () => {
      if (holdsFocus(element)) element.select();
    };
    // iOS scrolls the page to the top when the text is selected while it
    // handles a key (UI SDK).
    if (isOnIOS.get()) requestAnimationFrame(select);
    else select();
  };
  /** Once its text is written: a reader reads what it has then. */
  const focusPlace = (index: number): boolean => {
    const element = segmentElement(index);
    if (!element || !typeAt(index)) return false;
    // The place beside this one is in view, and iOS would scroll.
    ctx.afterFlush(() => element.focus({ preventScroll: true }));
    return true;
  };
  /** An input method holds the text: selecting it would end that. */
  let isHeld = false;
  /** Keeps the whole text selected, so the next digit replaces it. */
  const selectAgain = (index: number) => {
    const element = segmentElement(index);
    if (element && !isHeld) {
      ctx.afterFlush(() => {
        if (holdsFocus(element)) selectText(element);
      });
    }
  };
  const focusWithin = createFocusWithin(ctx, { part: 'root', isDisabled });

  /**
   * Says a segment's new text. VoiceOver says only the digit that changed,
   * or even the one that went: "2" for a 1 typed over 12. NVDA reads the
   * number itself, so off Apple's devices only a month's name is said, and
   * what changed beside the segment (`news`): PM, for an hour that went
   * past noon (spec, Announcements).
   */
  const say = (index: number, news?: string) => {
    const element = segmentElement(index);
    const type = typeAt(index);
    const view = element?.ownerDocument.defaultView;
    if (!element || !type || !view || !holdsFocus(element)) return;
    const hasName = type === 'month' && typingIn(type) === null;
    if (!hasName && news === undefined && !isApple(view)) return;
    const { ownerDocument: document } = element;
    clearAnnouncer('assertive', document);
    announce(news ?? spokenOf(type), { document });
  };

  // Editing.
  /** Whether a place is there to go on to. */
  const hasPlace = (index: number) =>
    typeAt(index) !== undefined && segmentElement(index) !== null;
  /** Types characters from a place on, and focuses the place they end in. */
  const type = (from: number, text: string, change: ChangeOptions) => {
    let index = from;
    let news: string | undefined;
    let period: 0 | 1 | undefined;
    /** The last segment has all its digits: a range goes on to its end. */
    let isFull = false;
    const chars = [...text.normalize('NFKC')];
    for (const [at, char] of chars.entries()) {
      const place = typeAt(index);
      if (!place) break;
      const wasAdvanced = advancedTo === index;
      const digit = digitOf(char);
      if (digit === null) {
        const { cycle, periodOf } = names();
        // AM and PM, from any segment. Without a time, the cycle is 24.
        if (cycle === 12 && isLetter(char)) {
          const typed = typePeriod(letters, char, periodOf);
          ({ letters } = typed);
          period = typed.period ?? period;
          // A word that comes at once is one change, made at its end.
          const following = chars[at + 1];
          if (following !== undefined && isLetter(following)) continue;
          if (period === undefined) continue;
          advancedTo = null;
          const next = finished();
          const isNew = numberIn('dayPeriod', next) !== period;
          edit({ ...next, dayPeriod: period }, null, change);
          period = undefined;
          if (place !== 'dayPeriod') {
            if (isNew) news = spokenOf('dayPeriod');
          } else if (hasPlace(index + 1)) advancedTo = ++index;
          continue;
        }
        if (!SEPARATOR.test(char)) continue;
        // A dot in "p.m." is the word's.
        if (char === '.' && letters !== '') continue;
        advancedTo = null;
        // It moved on already when the digits before it were enough.
        if (wasAdvanced || textOf(place) === '') continue;
        finish(change);
        if (hasPlace(index + 1)) index++;
        continue;
      }
      letters = '';
      if (place === 'dayPeriod') continue;
      advancedTo = null;
      const { cycle } = names();
      const limits = model.limitsOf(place, EMPTY_FIELDS, cycle);
      const typed = typeDigit(
        place,
        typingIn(place) ?? '',
        digit,
        // 13 to 19 say the afternoon, and 00 midnight.
        place === 'hour' && cycle === 12 ? { min: 0, max: 19 } : limits,
      );
      const before = around(place);
      if (!typed.isFinished) {
        edit(
          { ...before, [place]: started(typed.text, limits.min) },
          { type: place, text: typed.text },
          change,
        );
        continue;
      }
      edit(model.take(before, place, typed.text, cycle), null, change);
      if (numberIn('dayPeriod') !== numberIn('dayPeriod', before)) {
        news = spokenOf(place);
      }
      if (!hasPlace(index + 1)) {
        isFull = true;
        break;
      }
      index++;
      advancedTo = index;
    }
    const element = segmentElement(from);
    if (!element || !holdsFocus(element)) {
      // Text written without focus there, such as before the page's
      // script ran: nothing follows it, and focus isn't ours to move.
      advancedTo = null;
      finish(change, true);
      return;
    }
    if (isFull && joined?.onLeave(1)) {
      if (index === from) say(index, news);
      return;
    }
    if (index === from) {
      selectAgain(index);
      say(index, news);
      return;
    }
    if (news !== undefined) say(from, news);
    const target = advancedTo;
    const word = letters;
    focusPlace(index);
    // Focus arriving forgets both, whoever moved it.
    ctx.afterFlush(() => {
      advancedTo = target;
      letters = word;
    });
  };
  /** The number half typed digits are so far; none below the lowest. */
  const started = (text: string, lowest: number): number | null =>
    text === '' || Number(text) < lowest ? null : Number(text);

  /** Backspace takes the last digit; the rest empties the segment. */
  const remove = (index: number, isDigit: boolean, change: ChangeOptions) => {
    letters = '';
    const place = typeAt(index);
    if (!place) return;
    const value = numberIn(place);
    const text = typingIn(place) ?? (value === null ? '' : String(value));
    if (text === '') {
      if (!isDigit) return;
      if (index > 0) focusPlace(index - 1);
      else joined?.onLeave(-1);
      return;
    }
    const rest = isDigit && place !== 'dayPeriod' ? text.slice(0, -1) : '';
    const { min: lowest } = model.limitsOf(place, EMPTY_FIELDS, names().cycle);
    const left = started(rest, lowest);
    edit(
      { ...around(place), [place]: left },
      left === null ? null : { type: place, text: rest },
      change,
    );
    selectAgain(index);
    say(index);
  };

  const STEPS: Readonly<Record<string, readonly [number, boolean]>> = {
    ArrowUp: [1, false],
    ArrowDown: [-1, false],
    PageUp: [1, true],
    PageDown: [-1, true],
  };
  const step = (index: number, event: KeyboardEvent) => {
    letters = '';
    const place = typeAt(index)!;
    const { cycle } = names();
    // From the number that shows, over the rest as it was asked for. The hour
    // and AM/PM go together.
    const before = draft.get()
      ? finished()
      : {
          ...finished(),
          ...(place === 'hour' && { dayPeriod: fields().dayPeriod }),
          [place]: fields()[place],
        };
    let next: Fields;
    if (event.key === 'Home' || event.key === 'End') {
      if (place === 'year') return;
      const limits = model.limitsOf(place, before, cycle);
      next = {
        ...before,
        [place]: event.key === 'Home' ? limits.min : limits.max,
      };
    } else {
      const [direction, isPage] = STEPS[event.key]!;
      const delta = direction * (isPage ? model.pageOf(place) : 1);
      next = model.step(
        before,
        place,
        delta,
        cycle,
        min(),
        max(),
        joined?.today?.(),
      );
    }
    edit(next, null, changeOf('step', event));
    selectAgain(index);
    const isTurned =
      place !== 'dayPeriod' &&
      numberIn('dayPeriod', next) !== numberIn('dayPeriod', before);
    say(index, isTurned ? spokenOf(place) : undefined);
  };

  /** Sets the whole value as typing would; `null` empties the segments. */
  const setWhole = (value: string | null, change: ChangeOptions) => {
    if (value === null && shown().trim() === '') return;
    edit(fieldsOf(value), null, change);
  };

  const paste = (index: number, text: string, event: Event) => {
    letters = '';
    const pasted = model.parse(text, names());
    if (pasted === null) return;
    const next = { ...finished(), ...pasted };
    edit(next, null, changeOf('input', event));
    // A part it doesn't have, such as AM or PM, is typed next.
    const { types } = names();
    const missing = types.findIndex((each) => numberIn(each, next) === null);
    if (missing < 0 || missing === index || !focusPlace(missing)) {
      selectAgain(index);
    }
  };

  /** The whole value as shown: "12/23/2026", "02:30 PM". */
  const wholeText = () => {
    const { types, separators } = names();
    return types
      .map((each, index) => `${textOf(each)}${separators[index]}`)
      .join('')
      .trim();
  };
  /** Copies the whole value, unless there is none or a part is selected. */
  const copy = (event: ClipboardEvent): boolean => {
    const input = event.target as HTMLInputElement;
    const start = input.selectionStart ?? 0;
    const end = input.selectionEnd ?? 0;
    const isPart = start !== end && end - start < input.value.length;
    const { clipboardData } = event;
    if (isPart || !clipboardData || valueOf(fields()) === null) return false;
    event.preventDefault();
    clipboardData.setData('text/plain', wholeText());
    return true;
  };

  /**
   * Text the browser wrote on its own: what it added to the segment's is
   * typed. The binder then writes the segment's text again.
   */
  const adopt = (index: number, event?: Event) => {
    const element = segmentElement(index);
    const place = typeAt(index);
    if (!element || !place) return;
    const before = textOf(place);
    const { value: text } = element;
    if (text === before) return;
    ctx.invalidateItems([keyOf(index)]);
    if (!isEditable()) return;
    const change = changeOf('input', event, element);
    if (text === '') remove(index, false, change);
    else {
      const isAdded = before !== '' && text.startsWith(before);
      type(index, isAdded ? text.slice(before.length) : text, change);
    }
  };

  const onBeforeInput = (index: number, event: InputEvent) => {
    // Not cancelable while an input method composes: its text is read when
    // it ends.
    if (event.defaultPrevented || event.isComposing || !event.cancelable) {
      return;
    }
    const { inputType, data } = event;
    // Enter submits.
    if (inputType === 'insertLineBreak') return;
    event.preventDefault();
    if (!isEditable()) return;
    if (inputType === 'insertFromDrop' || inputType === 'insertFromPaste') {
      const text = data ?? event.dataTransfer?.getData('text/plain');
      if (text) paste(index, text, event);
    } else if (inputType.startsWith('delete')) {
      remove(
        index,
        inputType === 'deleteContentBackward',
        changeOf('input', event),
      );
    } else if (inputType.startsWith('insert') && data) {
      type(index, data, changeOf('input', event));
    }
  };

  const onLeft = createLeave(ctx);
  const adopted = new WeakSet<Element>();
  ctx.itemEffect('segment', (key, raw) => {
    const element = raw as HTMLInputElement;
    const index = indexOf(key);
    if (!isOwn(index)) return;
    const view = element.ownerDocument.defaultView;
    if (view) isOnIOS.set(isIOS(view));
    // Focus and digits from before the page's script ran: in the order the
    // server wrote, else in the page's.
    if (holdsFocus(element)) focusedPlace.set(index);
    // Or gone without a `focusout`, as its field left the page (WebKit,
    // Firefox).
    else if (focusedPlace.get() === index) focusedPlace.set(null);
    if (!element.hasAttribute('data-type')) {
      inherited.set(localeOf(element) ?? 'en-US');
    }
    // Once: later the text there is the field's own, and may be an old one,
    // when the date was set while the field was out of the page.
    if (!adopted.has(element)) {
      adopted.add(element);
      if (element.value !== element.defaultValue) adopt(index);
    }
    // React's own `beforeinput` isn't the browser's. Leaving is heard here
    // too, before the box hears that focus left it: a form then checks the
    // date as it is at the end.
    const beforeInput = (event: InputEvent) =>
      ctx.batch(() => onBeforeInput(index, event));
    const leave = (event: FocusEvent) =>
      ctx.batch(() => {
        focusedPlace.set(null);
        // When only the window lost focus, the digits typed so far go on.
        onLeft(
          element,
          () => holdsFocus(element),
          () => {
            const next = (event.relatedTarget ??
              focusedElementIn(element)) as HTMLInputElement | null;
            const isEnd = !next || !segmentElements().includes(next);
            finish(changeOf('commit', event), isEnd);
            advancedTo = null;
          },
        );
      });
    element.addEventListener('beforeinput', beforeInput);
    element.addEventListener('focusout', leave);
    return () => {
      element.removeEventListener('beforeinput', beforeInput);
      element.removeEventListener('focusout', leave);
    };
  });

  const onKeyDown = (event: KeyboardEvent, key: string) => {
    if (event.defaultPrevented || isComposing(event)) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Enter') {
      // The form submits after this key, so the date is taken first.
      if (isEditable()) finish(changeOf('commit', event), true);
      ctx.afterFlush(() =>
        submitImplicitly(event, joined?.segments() ?? segmentElements()),
      );
      return;
    }
    if (event.shiftKey) return;
    const index = indexOf(key);
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowRight': {
        const isForward =
          (event.key === 'ArrowRight') !== isRtl(event.target as Element);
        const to = index + (isForward ? 1 : -1);
        if (!focusPlace(to)) joined?.onLeave(isForward ? 1 : -1);
        break;
      }
      case 'ArrowUp':
      case 'ArrowDown':
      case 'PageUp':
      case 'PageDown':
      case 'Home':
      case 'End':
        if (isEditable()) step(index, event);
        break;
      // WebKit sends no `beforeinput` when there is nothing to delete.
      case 'Backspace':
      case 'Delete':
        if (isEditable()) {
          remove(index, event.key === 'Backspace', changeOf('input', event));
        }
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  const hover = createHover(ctx, { part: 'root', isDisabled });
  const segmentHover = createItemHover(ctx, {
    part: 'segment',
    isDisabled,
  });
  const segmentHandlers: DomItemHandlers = mergeHandlers(
    segmentHover.handlers,
    {
      focusin(event, key) {
        advancedTo = null;
        letters = '';
        focusedPlace.set(indexOf(key));
        selectText(event.target as HTMLInputElement);
      },
      // WebKit drops a selection that was pressed on after `click`, unless
      // the release is prevented.
      mouseup(event) {
        if (event.button === 0) event.preventDefault();
      },
      // A mouse press puts the caret where it was, after focus.
      click(event) {
        selectText(event.target as HTMLInputElement);
      },
      keydown: onKeyDown,
      input(event, key) {
        const { isComposing: isHeldNow } = event as InputEvent;
        const element = event.target as HTMLInputElement;
        const view = element.ownerDocument.defaultView;
        // Some phone keyboards compose digits too, and end it only as
        // focus leaves: there, each one counts at once.
        if (isHeldNow && !(view && isAndroid(view))) return;
        isHeld = isHeldNow;
        adopt(indexOf(key), event);
        isHeld = false;
      },
      compositionend: (event, key) => adopt(indexOf(key), event),
      paste(event, key) {
        event.preventDefault();
        const text = event.clipboardData?.getData('text/plain');
        if (text && isEditable()) paste(indexOf(key), text, event);
      },
      copy(event) {
        copy(event);
      },
      cut(event, key) {
        if (copy(event) && isEditable()) {
          remove(indexOf(key), false, changeOf('input', event));
        }
      },
    },
  );

  /** Focuses the segment a press on the box is nearest to. */
  const onPress = (event: MouseEvent) => {
    const box = partElement(ctx, 'root');
    if (!box || event.button !== 0 || isDisabled()) return;
    const control = (event.target as Element).closest(CONTROLS);
    if (control && box.contains(control)) return;
    const distance = (element: HTMLElement) => {
      const { left, right } = element.getBoundingClientRect();
      return Math.max(left - event.clientX, event.clientX - right, 0);
    };
    const nearest = segmentElements().reduce<HTMLElement | null>(
      (best, element) =>
        best && distance(best) <= distance(element) ? best : element,
      null,
    );
    if (!nearest) return;
    event.preventDefault();
    nearest.focus({ preventScroll: true });
  };

  /** The first empty segment, else the first one. */
  const focusTarget = (): HTMLElement | null => {
    const empty = segments().findIndex(({ isEmpty: isOn }) => isOn);
    return segmentElement(Math.max(empty, 0)) ?? segmentElement(0);
  };

  /** Why a value can't be accepted. */
  const problemOf = (value: string): DateProblem | null =>
    model.outside(value, min(), max()) ??
    (isUnavailable?.(value) ? 'unavailable' : null);
  const problem = (): DateProblem | null => {
    if (isUnfinished()) return 'badInput';
    const value = committed();
    return value === null ? null : problemOf(value);
  };
  const isInvalid = () => {
    const found = problem();
    return props.isInvalid() ?? (found !== null && found !== 'badInput');
  };

  // What the items show besides props, whose changes write them all.
  for (const read of [
    names,
    shown,
    fields,
    () => draft.get()?.typing,
    isDisabled,
    isReadOnly,
    isInvalid,
    props.isRequired,
    props.labelledBy,
    props.describedBy,
    isOnIOS.get,
    focusedPlace.get,
    focusWithin.isFocusVisible,
  ] as (() => unknown)[]) {
    ctx.watchItems(read);
  }

  if (isDevelopmentMode) {
    ctx.effect(() => {
      const check = () => {
        const count = segmentElements().length;
        const granularity = props.granularity();
        // AM and PM too, whatever the language: another may have them.
        const needed =
          (definition === 'date-input' ? 3 : 0) +
          (granularity === 'day'
            ? 0
            : (granularity === 'second' ? 3 : 2) +
              (props.hourCycle() === 24 ? 0 : 1));
        if (count === 0 || count >= needed) return;
        warn(
          `${definition}: it needs ${needed} segments, and ${count} are rendered. Render one per place, keyed "0" to "${needed - 1}"; those a language has no use for are hidden.`,
        );
      };
      // Custom elements get their parts while the document parses.
      const document = (ctx.env.document ?? globalThis.document) as
        Document | undefined;
      if (document?.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', check, { once: true });
        return () => document.removeEventListener('DOMContentLoaded', check);
      }
      const wait = setTimeout(check);
      return () => clearTimeout(wait);
    });
  }

  return {
    isDisabled,
    isReadOnly,
    isInvalid,
    value: committed,
    min,
    max,
    problem,
    problemOf,
    isValue: (value: unknown): value is string =>
      typeof value === 'string' && model.isValue(value, props.granularity()),
    segments,
    isPartial,
    names,
    isOnIOS: () => isOnIOS.get(),
    isHovered: hover.isHovered,
    isFocusWithin: focusWithin.isFocusWithin,
    holdsFocus: focusWithin.holdsFocus,
    isFocusVisible: focusWithin.isFocusVisible,
    focusTarget,
    /** Shows the value again, whatever is typed: a form's reset. */
    forget: () => {
      stopAsking();
      draft.set(null);
    },
    latest,
    /**
     * Waits for a value the composer reported for it: a pick's or a
     * preset's. An edit of the other end builds on it meanwhile. The segments
     * show the value there is, or with `isShown` the one awaited.
     */
    expect(value: string | null, change: ChangeOptions, isShown = false) {
      const next = inSegments(value);
      const last = latest();
      const isNew =
        next !== (last === undefined ? current() : inSegments(last));
      owed = null;
      // There already, so the draft that shows it stays.
      if (next === current()) known = next;
      if (!isShown) draft.set(null);
      else if (valueOf(fields()) !== next) {
        draft.set({
          fields: fieldsOf(value),
          typing: null,
          cycle: names().cycle,
        });
      }
      const shows = draft.get() ? fields() : fieldsOf(value);
      if (isNew) request(value, change, shows);
      // Asked for already, by an edit that left half a date: the next edit
      // builds on this one.
      else if (asked.length > 0) {
        asked.push({ ...asked.pop()!, fields: shows, shows });
      }
      clearTimeout(timer);
      if (asked.length === 0) return;
      // Also for one that had to wait, and is reported only now.
      askedAt = Date.now();
      timer = setTimeout(() => ctx.batch(giveUp), WAIT);
    },
    due,
    /** Whether it asked in this very task, so an answer now is to that. */
    isFresh: () => isFresh,
    /** Takes what is typed, as leaving does: before a form reads it. */
    settle: (event?: Event) => finish(changeOf('commit', event), true),
    /** Joins it to the others of its field: a composer's `setup()` calls it. */
    join: (options: JoinOptions) => void (joined = options),
    /** Focuses its first segment, or its last one that is shown. */
    focusEdge(direction: 1 | -1): boolean {
      const { length } = names().types;
      return focusPlace(direction > 0 ? 0 : length - 1);
    },
    /**
     * Fills in a day that was picked, and keeps the time that was typed.
     * `time` fills its empty parts. The hour and AM/PM go together: with one
     * of them typed, the other stays empty, since AM and PM are never
     * guessed (DatePicker spec). Returns the value they make now, which the
     * composer reports, then expects.
     */
    fillDay(day: ISODate, time: string): string | null {
      const { cycle, types } = names();
      const next: Record<string, number | null | undefined> = {
        ...finished(),
        ...model.fieldsOf(day, cycle),
      };
      if (types.includes('hour')) {
        const given = model.fieldsOf(`${day}T${time}`, cycle);
        const isHourEmpty = next.hour == null && next.dayPeriod == null;
        for (const type of ['hour', 'minute', 'second', 'dayPeriod'] as const) {
          const isPair = type === 'hour' || type === 'dayPeriod';
          if (isPair ? isHourEmpty : next[type] == null) {
            next[type] = given[type];
          }
        }
      }
      draft.set({ fields: next as Fields, typing: null, cycle });
      return valueOf(next as Fields);
    },
    /** Writes the segments again: the native reset put back their text. */
    writeAgain: () => ctx.invalidateItems(),
    /** Sets the value as a person would: the agent bridge's path. */
    setValue(value: unknown, reason: ChangeReason = 'action'): boolean {
      if (!isEditable()) return false;
      if (value !== null) {
        if (typeof value !== 'string') return false;
        if (!model.isValue(value, props.granularity())) return false;
      }
      setWhole(value, changeOf(reason));
      return true;
    },
    segment(key: string) {
      const index = indexOf(key);
      const place = isOwn(index) ? typeAt(index) : undefined;
      if (!place) return null;
      const isHere = focusedPlace.get() === index;
      return {
        index,
        type: place,
        text: textOf(place),
        spoken: spokenOf(place),
        value: numberIn(place),
        limits: model.limitsOf(place, fields(), names().cycle),
        isHovered: segmentHover.hoveredKey() === key,
        isFocused: isHere,
        isFocusVisible: isHere && focusWithin.isFocusVisible(),
      };
    },
    boxHandlers: mergeHandlers(hover.handlers, { mousedown: onPress }),
    segmentHandlers,
  };
}

type View = ViewContext<'root', Schema, SegmentsApi>;

export function exposeSegments(props: View['props'], api: SegmentsApi) {
  return {
    value: api.value(),
    segments: api.segments(),
    isPartial: api.isPartial(),
    problem: api.problem(),
    isDisabled: api.isDisabled(),
    isReadOnly: api.isReadOnly(),
    isInvalid: api.isInvalid(),
    isRequired: props.isRequired(),
    isFocusWithin: api.isFocusWithin(),
  };
}

export function connectSegments(props: View['props'], api: SegmentsApi) {
  return {
    root: {
      attrs: {
        role: 'group',
        'aria-labelledby': props.labelledBy(),
        'aria-describedby': props.describedBy(),
        'data-hovered': flag(api.isHovered()),
        'data-focused': flag(api.isFocusWithin()),
        'data-focus-visible': flag(api.isFocusVisible()),
        'data-partial': flag(api.isPartial()),
        'data-disabled': flag(api.isDisabled()),
        'data-readonly': flag(api.isReadOnly()),
        'data-invalid': flag(api.isInvalid()),
        'data-required': flag(props.isRequired()),
      },
      on: api.boxHandlers,
    } satisfies DomPartProps,
  };
}

export function connectSegment(
  { props, ids, api }: View,
  part: 'segment' | 'separator',
  key: string,
): ItemPartProps {
  const segment = api.segment(key);
  const isInvalid = api.isInvalid();
  const state = {
    'data-partial': flag(api.isPartial()),
    'data-disabled': flag(api.isDisabled()),
    'data-readonly': flag(api.isReadOnly()),
    'data-invalid': flag(isInvalid),
    'data-required': flag(props.isRequired()),
  };
  // A place the value doesn't have.
  if (!segment) return { attrs: { hidden: '', ...state } };
  const { type, limits, value } = segment;
  const isEmpty = segment.text === '';
  if (part === 'separator') {
    return {
      attrs: {
        'aria-hidden': 'true',
        'data-empty': flag(isEmpty),
        ...state,
      },
      properties: { textContent: api.names().separators[segment.index] },
    };
  }
  const label = props.segmentLabels()[type] ?? api.names().label(type);
  const labelledBy = props.labelledBy();
  const isOnIOS = api.isOnIOS();
  const id = `${ids.root}-segment-${key}`;
  const result: DomItemPartProps = {
    attrs: {
      type: 'text',
      // Named here too on iOS, whose VoiceOver doesn't read groups.
      id: isOnIOS && labelledBy ? id : undefined,
      'aria-labelledby': isOnIOS
        ? labelledBy && references(id, labelledBy)
        : undefined,
      role: isOnIOS ? undefined : 'spinbutton',
      'aria-label': label,
      'aria-valuenow': isOnIOS || value === null ? undefined : String(value),
      'aria-valuemin': isOnIOS ? undefined : String(limits.min),
      'aria-valuemax': isOnIOS ? undefined : String(limits.max),
      'aria-valuetext': isOnIOS ? undefined : segment.spoken,
      // On each of them while invalid, else read once, on the first.
      'aria-describedby':
        isInvalid || segment.index === 0 ? props.describedBy() : undefined,
      'aria-invalid': isInvalid ? 'true' : undefined,
      // A phone shows letters for AM and PM.
      inputmode: type === 'dayPeriod' ? 'text' : 'numeric',
      placeholder:
        props.segmentPlaceholders()[type] ?? (type === 'year' ? '––––' : '––'),
      autocomplete: 'off',
      autocorrect: 'off',
      spellcheck: 'false',
      required: flag(props.isRequired()),
      disabled: flag(props.isDisabled()),
      readonly: flag(api.isReadOnly()),
      'data-type': type,
      'data-empty': flag(isEmpty),
      'data-hovered': flag(segment.isHovered),
      'data-focused': flag(segment.isFocused),
      'data-focus-visible': flag(segment.isFocusVisible),
      ...state,
    },
    properties: { value: segment.text },
    on: api.segmentHandlers,
  };
  return result as ItemPartProps;
}
