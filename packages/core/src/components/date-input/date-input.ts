/**
 * DateInput, from the DateField spec (`../date-field/spec.md`): a date typed
 * in segments, without a label or a form value. DateField is Field around
 * it, and DatePicker composes it too. TimeInput comes from the same code.
 *
 * - **Fixed places** (Dates spec, Fixed places). The consumer renders three
 *   inputs, keyed `"0"` to `"2"`, and UniAria writes which part of the date
 *   each holds. Every item key here is a place.
 * - **What is typed** is a draft over the value (`draft`): the number in each
 *   segment, and the digits of the one being typed. A change is asked for
 *   when a segment is finished, so a year on its way never shows up.
 * - **A change asked for** may be answered later by a consumer that controls
 *   the value, or never. The draft stays on screen meanwhile (`asked`), and
 *   goes when another value comes, or none does in a while.
 * - **Every edit is UniAria's.** `beforeinput` is prevented and the text
 *   written by the binder. What a browser writes on its own (an input
 *   method, autofill, digits typed before the page's script ran) is read
 *   from the input and typed again (`adopt()`).
 *
 * Modelled on UI SDK's date input and React Aria's `useDateSegment`
 * (`references/react-spectrum/packages/react-aria/src/datepicker/`).
 */

import { canonicalLocale } from '../../collections';
import {
  clampDate,
  isISODate,
  isUnavailable,
  todayIn,
} from '../../collections/dates';
import type { ISODate, UnavailableDates } from '../../collections/dates';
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
import type { ChangeOptions, ChangeReason, ItemPartProps } from '../../runtime';
import { bindable, defineBehavior, prop } from '../../runtime';
import { submitImplicitly } from './implicit-submit';
import { dateNames } from './names';
import {
  PAGE_STEPS,
  dateOf,
  digitOf,
  fieldsOf,
  isEmpty,
  isWhole,
  limitsOf,
  numberFrom,
  parseDate,
  stepField,
  typeDigit,
  withRealDay,
} from './segments';
import type { Fields, SegmentType } from './segments';

/** Why the date can't be accepted, under a form's message names. */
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
}

/** How long a change the consumer controls is waited for, in ms. */
const WAIT = 1000;

/** How many places a date has. */
const PLACES = 3;

const PLACEHOLDERS: Readonly<Record<SegmentType, string>> = {
  year: '––––',
  month: '––',
  day: '––',
};

/** Elements inside the box that keep their own press. */
const CONTROLS =
  'a[href], button, input, select, textarea, label, [contenteditable], [tabindex]';

/** Typed after a segment's digits, it finishes the segment. */
const SEPARATOR = /^[\p{P}\p{Z}]$/u;

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter(Boolean).join(' ') || undefined;

const PLACE_KEYS = Array.from({ length: PLACES }, (_, index) => String(index));

export const dateInput = defineBehavior({
  name: 'date-input',
  parts: ['root'],
  itemParts: ['segment', 'separator'],
  props: {
    value: bindable<ISODate | null>(null, { type: 'string' }),
    minValue: prop<ISODate | undefined>(undefined, { type: 'string' }),
    maxValue: prop<ISODate | undefined>(undefined, { type: 'string' }),
    unavailableDates: prop<UnavailableDates | undefined>(undefined, {
      type: 'json',
    }),
    locale: prop<string | undefined>(undefined, { type: 'string' }),
    segmentLabels: prop<SegmentTexts>({}, { attribute: false }),
    segmentPlaceholders: prop<SegmentTexts>({}, { attribute: false }),
    emptyLabel: prop('Empty'),
    isDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    isRequired: prop(false),
    // Unset, a whole date outside the limits, or unavailable, is invalid.
    isInvalid: prop<boolean | undefined>(undefined, { type: 'boolean' }),
    // Ids of the label and of the messages around it: the group reads them,
    // and the segments where a reader wouldn't hear them from it.
    labelledBy: prop<string | undefined>(undefined, { type: 'string' }),
    describedBy: prop<string | undefined>(undefined, { type: 'string' }),
  },
  setup(ctx) {
    const { props } = ctx;
    const segmentElement = (index: number) =>
      (ctx.itemElement('segment', String(index)) as HTMLInputElement | null) ??
      null;
    const segmentElements = () =>
      PLACE_KEYS.map((key) => segmentElement(Number(key))).filter(
        (element) => element !== null,
      );
    /** The box, or its first segment where there is none. */
    const inputElement = (): HTMLElement | null =>
      partElement(ctx, 'root') ?? segmentElement(0);

    const isInDisabledFieldset = createFieldsetDisabled(ctx, inputElement);
    const isDisabled = () => props.isDisabled() || isInDisabledFieldset();
    const isReadOnly = () => props.isReadOnly();
    const isEditable = () => !isDisabled() && !isReadOnly();

    // Text that isn't a date counts as none, and development says so once
    // (Dates spec, How a date is written).
    const reported = new Set<string>();
    const readDate = (name: string, value: unknown): ISODate | undefined => {
      if (value === undefined || value === null || value === '') {
        return undefined;
      }
      if (isISODate(value)) return value;
      if (isDevelopmentMode) {
        const message = `date-input: ${name} ${JSON.stringify(value)} isn't a date (YYYY-MM-DD), so it counts as none.`;
        if (!reported.has(message)) {
          reported.add(message);
          warn(message);
        }
      }
      return undefined;
    };
    const min = () => readDate('minValue', props.minValue());
    const max = () => readDate('maxValue', props.maxValue());
    const committed = ctx.memo(
      () => [props.value.get() as unknown] as const,
      (raw): ISODate | null => readDate('value', raw) ?? null,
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
    const names = ctx.memo(() => [locale()] as const, dateNames);
    const typeAt = (index: number): SegmentType | undefined =>
      names().types[index];

    // A language written right to left whose dates go left to right: a page
    // in it would turn the segments around, and 05.04.2026 read 2026.04.05.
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
    const fields = ctx.memo(
      () => [draft.get(), committed()] as const,
      (current, value) => current?.fields ?? fieldsOf(value),
    );
    const typingIn = (type: SegmentType): string | null => {
      const typing = draft.get()?.typing;
      return typing?.type === type ? typing.text : null;
    };
    /** A segment's text as the page shows it; empty for an empty one. */
    const textOf = (type: SegmentType): string => {
      const typed = typingIn(type);
      if (typed !== null) return names().digits(typed);
      const value = fields()[type];
      return value === null ? '' : names().number(type, value);
    };
    /** What a screen reader reads for a segment. */
    const spokenOf = (type: SegmentType): string => {
      const typed = typingIn(type);
      // Half a number isn't a month yet: 1 may become 12.
      if (typed !== null) return names().digits(typed);
      const value = fields()[type];
      return value === null ? props.emptyLabel() : names().spoken(type, value);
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
    /** Something is typed, and it isn't a date. */
    const isUnfinished = () =>
      shown().trim() !== '' && dateOf(fields()) === null;
    const isPartial = () =>
      segments().some(({ isEmpty: isOn }) => isOn) && shown().trim() !== '';

    // Asking for a change.
    /** Dates asked for that the consumer hasn't answered yet, in order. */
    let asked: (ISODate | null)[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    /** A change went unanswered while a segment was being typed in. */
    let isOverdue = false;
    /**
     * A change back to the value while the consumer still answers the one
     * before. Asked for once it has: now, it would be no change at all.
     */
    let owed: ChangeOptions | null = null;
    /** The last value this draft knows of: another is somebody else's. */
    let known: ISODate | null = null;
    const stopAsking = () => {
      asked = [];
      isOverdue = false;
      owed = null;
      clearTimeout(timer);
    };
    /** Shows the value again. */
    const goBack = () => {
      stopAsking();
      draft.set(null);
    };
    const giveUp = () => {
      // Never under the person's hands: once the segment is finished.
      if (draft.get()?.typing) isOverdue = true;
      else if (!askOwed()) goBack();
    };
    /** Asks for the change that waited, unless the value is it already. */
    const askOwed = (): boolean => {
      const change = owed;
      if (!change || draft.get()?.typing) return false;
      stopAsking();
      if (dateOf(fields()) === committed()) return false;
      ask(change);
      return true;
    };
    /** Drops a draft that shows what the value does. */
    const settleDraft = () => {
      const current = draft.get();
      if (!current || current.typing) return;
      const date = dateOf(current.fields);
      if (date !== null && date === committed()) draft.set(null);
    };
    ctx.effect(() => {
      known = committed();
      return stopAsking;
    });
    ctx.watch(committed, (value) => {
      if (value === known) return;
      known = value;
      const answered = asked.indexOf(value);
      if (answered < 0) {
        stopAsking();
        draft.set(null);
        return;
      }
      asked.splice(0, answered + 1);
      if (asked.length === 0 && !askOwed()) stopAsking();
      settleDraft();
    });

    /** Asks for the date the segments make now, if it is another one. */
    const ask = (change: ChangeOptions) => {
      const current = fields();
      const date = dateOf(current);
      // February 31 waits: the month or the year may be typed next.
      if (date === null && isWhole(current)) return;
      const latest = asked.length > 0 ? asked.at(-1)! : committed();
      if (date === latest) return isOverdue ? goBack() : settleDraft();
      if (date === committed()) {
        owed = change;
        return;
      }
      owed = null;
      let isCanceled = false;
      asked.push(date);
      const isTaken = props.value.set(date, {
        ...change,
        cancel() {
          isCanceled = true;
          change.cancel?.();
        },
      });
      if (isCanceled) return goBack();
      if (isTaken) {
        known = date;
        stopAsking();
        settleDraft();
        return;
      }
      isOverdue = false;
      clearTimeout(timer);
      timer = setTimeout(() => ctx.batch(giveUp), WAIT);
    };
    const edit = (
      next: Fields,
      typing: Typing | null,
      change: ChangeOptions,
    ) => {
      draft.set({ fields: next, typing });
      if (!typing) ask(change);
    };

    /** The segments, with the digits being typed taken as a number. */
    const finished = (): Fields => {
      const typing = draft.get()?.typing;
      if (!typing) return fields();
      return {
        ...fields(),
        [typing.type]: numberFrom(typing.type, typing.text, todayIn()),
      };
    };
    /**
     * Takes the digits typed so far. At the end (focus leaves, or Enter) a
     * day the month doesn't have becomes its last one.
     */
    const finish = (change: ChangeOptions, isEnd = false) => {
      const current = draft.get();
      if (!current) return;
      const next = isEnd ? withRealDay(finished()) : finished();
      if (current.typing || next !== current.fields) edit(next, null, change);
    };

    // Focus.
    const focusedPlace = ctx.state<number | null>(null);
    /** The place focus moved on to when the one before it was full. */
    let advancedTo: number | null = null;
    const selectText = (element: HTMLInputElement) => {
      const select = () => {
        if (isFocused(element)) element.select();
      };
      // iOS scrolls the page to the top when the text is selected while it
      // handles a key (UI SDK).
      if (isOnIOS.get()) requestAnimationFrame(select);
      else select();
    };
    const isFocused = (element: HTMLElement) =>
      (element.getRootNode() as Document | ShadowRoot).activeElement ===
      element;
    /** Once its text is written: a reader reads what it has then. */
    const focusPlace = (index: number): boolean => {
      const element = segmentElement(index);
      if (!element) return false;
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
          if (isFocused(element)) selectText(element);
        });
      }
    };
    const focusWithin = createFocusWithin(ctx, { part: 'root', isDisabled });

    /**
     * Says a segment's new text. VoiceOver says only the digit that changed,
     * or even the one that went: "2" for a 1 typed over 12. NVDA reads the
     * number itself, so off Apple's devices only a month's name is said
     * (spec, Announcements).
     */
    const say = (index: number) => {
      const element = segmentElement(index);
      const type = typeAt(index);
      const view = element?.ownerDocument.defaultView;
      if (!element || !type || !view || !isFocused(element)) return;
      const hasName = type === 'month' && typingIn(type) === null;
      if (!hasName && !isApple(view)) return;
      const { ownerDocument: document } = element;
      clearAnnouncer('assertive', document);
      announce(spokenOf(type), { document });
    };

    // Editing.
    /** Types characters from a place on, and focuses the place they end in. */
    const type = (from: number, text: string, change: ChangeOptions) => {
      let index = from;
      for (const char of text.normalize('NFKC')) {
        const current = typeAt(index);
        if (!current) break;
        const wasAdvanced = advancedTo === index;
        const digit = digitOf(char);
        if (digit === null) {
          if (!SEPARATOR.test(char)) continue;
          advancedTo = null;
          // It moved on already when the digits before it were enough.
          if (wasAdvanced || textOf(current) === '') continue;
          finish(change);
          if (segmentElement(index + 1)) index++;
          continue;
        }
        advancedTo = null;
        const typed = typeDigit(current, typingIn(current) ?? '', digit);
        const value = Number(typed.text);
        edit(
          { ...finished(), [current]: value === 0 ? null : value },
          typed.isFinished ? null : { type: current, text: typed.text },
          change,
        );
        if (!typed.isFinished) continue;
        if (!segmentElement(index + 1)) break;
        index++;
        advancedTo = index;
      }
      const element = segmentElement(from);
      if (!element || !isFocused(element)) {
        // Text written without focus there, such as before the page's
        // script ran: nothing follows it, and focus isn't ours to move.
        advancedTo = null;
        finish(change, true);
      } else if (index === from) {
        selectAgain(index);
        say(index);
      } else {
        const target = advancedTo;
        focusPlace(index);
        // Focus arriving forgets it, whoever moved it.
        ctx.afterFlush(() => (advancedTo = target));
      }
    };

    /** Backspace takes the last digit; the rest empties the segment. */
    const remove = (index: number, isDigit: boolean, change: ChangeOptions) => {
      const current = typeAt(index);
      if (!current) return;
      const value = fields()[current];
      const text = typingIn(current) ?? (value === null ? '' : String(value));
      if (text === '') {
        if (isDigit && index > 0) focusPlace(index - 1);
        return;
      }
      const rest = isDigit ? text.slice(0, -1) : '';
      const left = Number(rest);
      edit(
        { ...finished(), [current]: left === 0 ? null : left },
        left === 0 ? null : { type: current, text: rest },
        change,
      );
      selectAgain(index);
      say(index);
    };

    /** Where an empty segment starts: today, within the limits. */
    const startOf = (type: SegmentType): number =>
      fieldsOf(clampDate(todayIn(), min(), max()))[type]!;
    const STEPS: Readonly<Record<string, readonly [number, boolean]>> = {
      ArrowUp: [1, false],
      ArrowDown: [-1, false],
      PageUp: [1, true],
      PageDown: [-1, true],
    };
    const step = (index: number, event: KeyboardEvent) => {
      const current = typeAt(index)!;
      const before = finished();
      const limits = limitsOf(current, before);
      let value: number;
      if (event.key === 'Home' || event.key === 'End') {
        if (current === 'year') return;
        value = event.key === 'Home' ? limits.min : limits.max;
      } else {
        const [direction, isPage] = STEPS[event.key]!;
        const size = isPage ? PAGE_STEPS[current] : 1;
        value = stepField(before, current, direction * size, startOf(current));
      }
      edit({ ...before, [current]: value }, null, changeOf('step', event));
      selectAgain(index);
      say(index);
    };

    /** Sets the whole date as typing would; `null` empties the segments. */
    const setDate = (date: ISODate | null, change: ChangeOptions) => {
      const current = fields();
      if (date === null && isEmpty(current)) return;
      edit(fieldsOf(date), null, change);
    };

    const paste = (index: number, text: string, event: Event) => {
      const { types, separators } = names();
      const date = parseDate(text, types, separators, todayIn());
      if (date === null) return;
      setDate(date, changeOf('input', event));
      selectAgain(index);
    };

    /** The whole date as shown: "12/23/2026". */
    const dateText = () => {
      const { types, separators } = names();
      return types
        .map((each, index) => `${textOf(each)}${separators[index]}`)
        .join('')
        .trim();
    };
    /** Copies the whole date, unless there is none or a part is selected. */
    const copy = (event: ClipboardEvent): boolean => {
      const input = event.target as HTMLInputElement;
      const start = input.selectionStart ?? 0;
      const end = input.selectionEnd ?? 0;
      const isPart = start !== end && end - start < input.value.length;
      const { clipboardData } = event;
      if (isPart || !clipboardData || dateOf(fields()) === null) return false;
      event.preventDefault();
      clipboardData.setData('text/plain', dateText());
      return true;
    };

    /**
     * Text the browser wrote on its own: what it added to the segment's is
     * typed. The binder then writes the segment's text again.
     */
    const adopt = (index: number, event?: Event) => {
      const element = segmentElement(index);
      const current = typeAt(index);
      if (!element || !current) return;
      const before = textOf(current);
      const { value: text } = element;
      if (text === before) return;
      ctx.invalidateItems([String(index)]);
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

    ctx.itemEffect('segment', (key, raw) => {
      const element = raw as HTMLInputElement;
      const index = Number(key);
      const view = element.ownerDocument.defaultView;
      if (view) isOnIOS.set(isIOS(view));
      // Focus and digits from before the page's script ran: in the order the
      // server wrote, else in the page's.
      if (isFocused(element)) focusedPlace.set(index);
      if (!element.hasAttribute('data-type')) {
        inherited.set(localeOf(element) ?? 'en-US');
      }
      if (element.value !== element.defaultValue) adopt(index);
      // React's own `beforeinput` isn't the browser's. Leaving is heard here
      // too, before the box hears that focus left it: a form then checks the
      // date as it is at the end.
      const beforeInput = (event: InputEvent) =>
        ctx.batch(() => onBeforeInput(index, event));
      const leave = (event: FocusEvent) =>
        ctx.batch(() => {
          const next = event.relatedTarget as HTMLInputElement | null;
          const isEnd = !next || !segmentElements().includes(next);
          finish(changeOf('commit', event), isEnd);
          focusedPlace.set(null);
          advancedTo = null;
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
        ctx.afterFlush(() => submitImplicitly(event, segmentElements()));
        return;
      }
      if (event.shiftKey) return;
      const index = Number(key);
      switch (event.key) {
        case 'ArrowLeft':
        case 'ArrowRight': {
          const isForward =
            (event.key === 'ArrowRight') !== isRtl(event.target as Element);
          focusPlace(index + (isForward ? 1 : -1));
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
          focusedPlace.set(Number(key));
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
          adopt(Number(key), event);
          isHeld = false;
        },
        compositionend: (event, key) => adopt(Number(key), event),
        paste(event, key) {
          event.preventDefault();
          const text = event.clipboardData?.getData('text/plain');
          if (text && isEditable()) paste(Number(key), text, event);
        },
        copy(event) {
          copy(event);
        },
        cut(event, key) {
          if (copy(event) && isEditable()) {
            remove(Number(key), false, changeOf('input', event));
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

    const problem = (): DateProblem | null => {
      if (isUnfinished()) return 'badInput';
      const value = committed();
      if (value === null) return null;
      const low = min();
      const high = max();
      if (low !== undefined && value < low) return 'rangeUnderflow';
      if (high !== undefined && value > high) return 'rangeOverflow';
      return isUnavailable(value, props.unavailableDates())
        ? 'unavailable'
        : null;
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
      ctx.watch(read, () => ctx.invalidateItems());
    }

    if (isDevelopmentMode) {
      ctx.effect(() => {
        const check = () => {
          const count = segmentElements().length;
          if (count === 0 || count === PLACES) return;
          warn(
            `date-input: a date has ${PLACES} segments, and ${count} are rendered. Render one per place, keyed "0" to "${PLACES - 1}".`,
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
      segments,
      isPartial,
      names,
      isOnIOS: () => isOnIOS.get(),
      isHovered: hover.isHovered,
      isFocusWithin: focusWithin.isFocusWithin,
      isFocusVisible: focusWithin.isFocusVisible,
      focusTarget,
      /** Shows the value again, whatever is typed: a form's reset. */
      forget: () => {
        stopAsking();
        draft.set(null);
      },
      /** Takes what is typed, as leaving does: before a form reads it. */
      settle: (event: Event) => finish(changeOf('commit', event), true),
      /** Writes the segments again: the native reset put back their text. */
      writeAgain: () => ctx.invalidateItems(),
      /** Sets the date as a person would: the agent bridge's path. */
      setValue(value: unknown, reason: ChangeReason = 'action'): boolean {
        if (!isEditable()) return false;
        if (value !== null && !isISODate(value)) return false;
        setDate(value, changeOf(reason));
        return true;
      },
      segment(key: string) {
        const index = Number(key);
        const current = typeAt(index);
        if (!current) return null;
        const isHere = focusedPlace.get() === index;
        return {
          index,
          type: current,
          text: textOf(current),
          spoken: spokenOf(current),
          value: fields()[current],
          limits: limitsOf(current, fields()),
          isHovered: segmentHover.hoveredKey() === key,
          isFocused: isHere,
          isFocusVisible: isHere && focusWithin.isFocusVisible(),
        };
      },
      boxHandlers: mergeHandlers(hover.handlers, { mousedown: onPress }),
      segmentHandlers,
    };
  },
  expose({ props, api }) {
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
  },
  connect({ props, api }) {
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
  },
  connectItem({ props, ids, api }, part, key) {
    const segment = api.segment(key);
    const isInvalid = api.isInvalid();
    const state = {
      'data-partial': flag(api.isPartial()),
      'data-disabled': flag(api.isDisabled()),
      'data-readonly': flag(api.isReadOnly()),
      'data-invalid': flag(isInvalid),
      'data-required': flag(props.isRequired()),
    };
    // A place the date doesn't have.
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
        inputmode: 'numeric',
        placeholder: props.segmentPlaceholders()[type] ?? PLACEHOLDERS[type],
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
  },
  // On its own; in a field, the field's entry lists it.
  agent: {
    kind: 'date-input',
    state: { value: (state) => state.value },
    actions: {
      setValue: { args: ['text'], run: (api, [value]) => api.setValue(value) },
      clear: { run: (api) => api.setValue(null, 'clear') },
    },
  },
});
