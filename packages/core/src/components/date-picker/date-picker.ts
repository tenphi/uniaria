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
 */

import type { UnavailableDates } from '../../collections';
import type { ISODate, ISOMonth } from '../../collections/dates';
import {
  changeOf,
  createFocusWithin,
  createHover,
  elementEffect,
  isComposing,
  isDevelopmentMode,
  mergeHandlers,
  partEffect,
  partElement,
  restoreFocus,
  warn,
} from '../../dom';
import type { DomPartProps, PositionArea } from '../../dom';
import { focusedElementIn, isFocusable } from '../../dom/focusable';
import { onFormReset } from '../../dom/form-reset';
import type {
  ChangeDetails,
  ChangeOptions,
  Composed,
  ItemPartProps,
  PartProps,
} from '../../runtime';
import { bindable, defineBehavior, prop } from '../../runtime';
import { calendar } from '../calendar/calendar';
import type { CalendarValue } from '../calendar/calendar';
import type { WeekdayFormat } from '../calendar/names';
import { dateInput } from '../date-input/date-input';
import type { DateProblem, SegmentTexts } from '../date-input/control';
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

/**
 * The picker's value: a date, or `null` for none. The pairs come with
 * ranges: typed from the start, so code written now still fits then.
 */
export type DatePickerValue =
  string | readonly [start: string | null, end: string | null] | null;

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter(Boolean).join(' ') || undefined;

/** How long an opening the consumer controls is waited for, in ms. */
const WAIT = 1000;

/** English, since a script can't read the browser's or there is none. */
const MESSAGES: Partial<Record<DateProblem, string>> = {
  badInput: 'Enter a valid date',
  unavailable: "This date isn't available",
};

/** What a press on the box leaves alone: its buttons, and what is inside. */
const CONTROLS = 'a[href], button, select, textarea, [contenteditable]';

/** Events that write in a segment, before DateInput handles them. */
const TYPING = ['beforeinput', 'input', 'paste', 'cut', 'compositionend'];

const NOTHING: ItemPartProps = { attrs: {} };

export const datePicker = defineBehavior({
  name: 'date-picker',
  parts: [
    'root',
    'label',
    'wrapper',
    'startInput',
    'hiddenInput',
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
  ],
  links: [formLink],
  props: {
    value: bindable<DatePickerValue>(null, { type: 'string' }),
    isOpen: bindable(false),
    shouldOpenOnPress: prop(false),
    shouldCloseOnSelect: prop(true),
    minValue: prop<ISODate | undefined>(undefined, { type: 'string' }),
    maxValue: prop<ISODate | undefined>(undefined, { type: 'string' }),
    unavailableDates: prop<UnavailableDates | undefined>(undefined, {
      type: 'json',
    }),
    locale: prop<string | undefined>(undefined, { type: 'string' }),
    buttonLabel: prop('Choose date'),
    // DateInput's.
    segmentLabels: prop<SegmentTexts>({}, { attribute: false }),
    segmentPlaceholders: prop<SegmentTexts>({}, { attribute: false }),
    emptyLabel: prop('Empty'),
    // Calendar's.
    month: bindable<ISOMonth | undefined>(undefined, { type: 'string' }),
    visibleMonths: prop(1),
    shouldPageByMonth: prop(false),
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
  actions: ['open', 'close', 'previous', 'next', 'showDate'],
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

    /**
     * Writes a date about to be reported to the hidden input, since the
     * binder writes parts only after the event: a `valueChange` listener's
     * `FormData` has it, as a native field's has in its `change`.
     */
    const writeHidden = (value: ISODate | null) => {
      const hidden = partElement(ctx, 'hiddenInput') as HTMLInputElement | null;
      if (hidden) hidden.value = value ?? '';
    };
    /** The date there is: a pair isn't one yet. */
    const single = (): ISODate | null => {
      const value = props.value.get();
      return typeof value === 'string' ? value : null;
    };
    const setValue = (value: ISODate | null, details: ChangeDetails) => {
      writeHidden(value);
      props.value.set(value, details);
      // A value that wasn't taken goes back.
      writeHidden(single());
    };

    const input = ctx.use(
      dateInput,
      passProps(
        props,
        [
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
            return single();
          },
          onValueChange: setValue,
          get isDisabled() {
            return isDisabled();
          },
          get isReadOnly() {
            return isReadOnly();
          },
          get isInvalid() {
            return formed.field?.isInvalid() ?? props.isInvalid();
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
      { parts: { root: 'startInput' } },
    );

    // Its label and messages are the picker's, and so is its form.
    const days = ctx.use(
      calendar,
      passProps(
        props,
        [
          'minValue',
          'maxValue',
          'unavailableDates',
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
            return input.api.value();
          },
          onValueChange: (value: CalendarValue, details: ChangeDetails) =>
            setValue(value as ISODate | null, details),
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
      if (way === 'dialog') input.api.settle(change?.event as Event);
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

    /** Shows the value's month, else the first one given, else today's. */
    const startOver = () =>
      days.api.restart(input.api.value(), props.month.getDefault());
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
          if (isOpen.get() || !focusIn(root)) return;
          const target = [origin, triggerElement(), input.api.focusTarget()]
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

    // On the field or in the popover, which count as one.
    const focusWithin = createFocusWithin(ctx, {
      part: ['wrapper', 'startInput', 'popover'],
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
      // What was typed halfway gives way to the pick.
      input.api.forget();
      if (props.shouldCloseOnSelect()) {
        close(changeOf('option', undefined, partElement(ctx, 'calendar')));
      }
    });
    // A date typed, or set from outside, shows its month.
    ctx.watch(input.api.value, (value) => {
      if (value !== null && isOpen.get() && !focusIn(popup())) {
        days.api.showDate(value);
      }
    });

    // Typing opens it under the field. Heard before DateInput handles the
    // event, and told from the arrow keys, which change the text too.
    let typed: Event | null = null;
    partEffect(
      ctx,
      'startInput',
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
    ctx.watch(input.api.segments, () => {
      if (typed && focusIn(box())) open('field', changeOf('input', typed));
    });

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
        const inner = partElement(ctx, 'startInput');
        if (!isOnField(event) || inner?.contains(event.target as Node)) return;
        const { on } = input.connect().root as DomPartProps;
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
        const problem = input.api.problem();
        return problem !== null && problem !== 'badInput' ? true : undefined;
      },
    });
    const field = (formed.field = labelling.api);
    field.bindValue<DatePickerValue>({
      value: props.value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      toField: (value) => (typeof value === 'string' ? value : null),
      kind: 'text',
      defaultTrigger: 'blur',
      isFocusWithin: focusWithin.isFocusWithin,
      focusTarget: input.api.focusTarget,
      check(value): Issue | null {
        const key = input.api.problem();
        if (key === null) return null;
        const message = MESSAGES[key];
        if (message !== undefined) return { key, message };
        const document = box()?.ownerDocument;
        return document && typeof value === 'string'
          ? checkDate(document, value, {
              min: input.api.min(),
              max: input.api.max(),
            })
          : null;
      },
      submitControls: () => {
        const hidden = partElement(ctx, 'hiddenInput');
        return hidden ? [hidden] : [];
      },
      isControlSubmitted: false,
    });

    // Form reset goes back to the default, as DateField's does.
    let initial: ISODate | null | undefined;
    elementEffect(
      ctx,
      () => (ctx.itemElement('segment', '0') as HTMLElement | null) ?? null,
      (element) => {
        if (initial === undefined) initial = input.api.value();
        const { form } = element as HTMLInputElement;
        if (!form) return;
        let again: ReturnType<typeof setTimeout> | undefined;
        const stop = onFormReset(form, (event) => {
          ctx.batch(() => {
            input.api.forget();
            props.value.reset({
              change: changeOf('reset', event),
              fallback: initial,
              beforeReport: (value) =>
                writeHidden(typeof value === 'string' ? value : null),
            });
            input.api.writeAgain();
          });
          // The native reset runs after this event and puts back the value
          // attributes, so the segments are written again after it.
          clearTimeout(again);
          again = setTimeout(() => ctx.batch(input.api.writeAgain));
        });
        // A submit that leaves focus in a segment, such as code's: before
        // anything on the form reads the date.
        const settle = (event: Event) =>
          ctx.batch(() => input.api.settle(event));
        form.addEventListener('submit', settle, true);
        return () => {
          stop();
          form.removeEventListener('submit', settle, true);
          clearTimeout(again);
        };
      },
    );

    // A disabled fieldset disables the native controls itself (Field spec,
    // A disabled fieldset).
    ctx.watch(field.isNativelyDisabled, () => ctx.invalidateItems());

    // The calendar's items, while they are written.
    ctx.watch(layer.api.isShown, () => ctx.invalidateItems());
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
      days,
      layer,
      calendarItem,
      wrapperHandlers,
      isHovered: hover.isHovered,
      isFocusWithin: focusWithin.isFocusWithin,
      /** The button's name: what it does, and the date there is. */
      triggerLabel: () => {
        const value = input.api.value();
        return value === null
          ? props.buttonLabel()
          : `${props.buttonLabel()}, ${days.api.names().day(value)}`;
      },
      /** Names the button by the label too, on iOS: it reads no groups. */
      triggerLabelledBy: () => {
        const label = input.api.isOnIOS() ? labelId() : undefined;
        return label && references(ctx.ids.trigger, label);
      },
      labelHandlers: {
        click: () => {
          if (!isDisabled()) input.api.focusTarget()?.focus();
        },
      },
      open: () => open('dialog'),
      close: () => close(),
      previous: days.api.previous,
      next: days.api.next,
      showDate: days.api.showDate,
      /** Sets the date as a pick would: the agent bridge's path. */
      setValue(value: unknown): boolean {
        if (!days.api.setValue(value)) return false;
        input.api.forget();
        return true;
      },
      clear: () => input.api.setValue(null, 'clear'),
    };
  },
  expose({ props, api }) {
    const { month, heading, dates, canGoPrevious, canGoNext } =
      api.days.state();
    return {
      ...api.input.state(),
      isFocusWithin: api.isFocusWithin(),
      isOpen: props.isOpen.get(),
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
    const days = api.days.connect();
    const layer = api.layer.connect();
    const trigger = layer.trigger as DomPartProps;
    const { isPartial, isReadOnly, value } = api.input.state();
    const isOpen = props.isOpen.get();
    const open = {
      'data-open': flag(isOpen),
      'data-exiting': flag(api.layer.api.isExiting()),
    };
    // Every field part, so the box, the label and the messages can be styled.
    const state = {
      'data-hovered': flag(api.isHovered()),
      'data-focused': segments.attrs['data-focused'],
      'data-focus-visible': segments.attrs['data-focus-visible'],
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
    return {
      root: withState(root),
      wrapper: {
        attrs: { ...control.attrs, role: 'group', ...state },
        on: api.wrapperHandlers,
      } satisfies DomPartProps,
      // The wrapper is the group: this one tells nothing more.
      startInput: {
        ...segments,
        attrs: {
          ...segments.attrs,
          role: undefined,
          'aria-labelledby': undefined,
          'aria-describedby': undefined,
          ...open,
        },
      },
      hiddenInput: {
        attrs: {
          type: 'hidden',
          disabled: flag(isNativelyDisabled),
          ...field.submitAttrs(),
        },
        properties: { value: value ?? '' },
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
    return part === 'segment' || part === 'separator'
      ? nativelyDisabled(
          api.input.connectItem(part, key),
          api.field.api.isNativelyDisabled(),
        )
      : api.calendarItem(part, key);
  },
  agent: {
    kind: 'date-picker',
    state: { value: (state) => state.value, open: (state) => state.isOpen },
    actions: {
      setValue: { args: ['text'], run: (api, [value]) => api.setValue(value) },
      clear: { run: (api) => api.clear() },
      setOpen: {
        args: ['boolean'],
        run: (api, [isOn]) => (isOn ? api.open() : api.close()),
      },
    },
  },
});
