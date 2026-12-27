/**
 * ColorChannelField, from the approved spec (`../color-picker/spec.md`): one
 * channel of a color as a number. Field and NumberInput composed, as NumberField
 * is, but the form gets the color and not the number, so it isn't built on
 * NumberField. The color (`../color-picker/holder.ts`) is the picker's, or its
 * own.
 *
 * A held key, a held stepper and a scrub commit once, as they end. NumberInput
 * reports each step, so what begins and ends one is followed here.
 */

import type { ColorStart } from '../../collections/colors/kept';
import {
  changeOf,
  isComposing,
  mergeHandlers,
  partEffect,
  partElement,
} from '../../dom';
import type { DomPartProps } from '../../dom';
import type { ChangeDetails, ChangeOptions, PartProps } from '../../runtime';
import { defineBehavior, event, prop } from '../../runtime';
import { channelProps, createChannel } from '../color-picker/channel';
import { followColorForm } from '../color-picker/form';
import { colorEvents, colorProps } from '../color-picker/holder';
import type { ColorHolder } from '../color-picker/holder';
import { colorPickerLink } from '../color-picker/link';
import { channelLabel } from '../color-picker/texts';
import { formFieldProps, readFormProps } from '../field/binding';
import {
  labelControl,
  labellingProps,
  nativelyDisabled,
  validityProps,
} from '../field/labelling';
import { formLink } from '../form/link';
import type { Name } from '../form/values';
import { snapToStep } from '../number-input/number';
import { numberInput } from '../number-input/number-input';
import { passProps } from '../pass-props';
import { linkTooltip, tooltipLink } from '../tooltip/link';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter(Boolean).join(' ') || undefined;

/** What is still held down. */
interface Held {
  readonly by: 'key' | 'stepper' | 'scrub';
  readonly holder: ColorHolder;
  readonly from: ColorStart;
}

export const colorChannelField = defineBehavior({
  name: 'color-channel-field',
  parts: [
    'root',
    'wrapper',
    'label',
    'input',
    'increment',
    'decrement',
    'scrubArea',
    'scrubCursor',
    'hiddenInput',
    'description',
    'error',
    'errorText',
  ],
  links: [colorPickerLink, tooltipLink, formLink],
  props: {
    ...colorProps,
    ...channelProps,
    // NumberInput's, passed through.
    pageStep: prop<number | undefined>(undefined, { type: 'number' }),
    isWheelDisabled: prop(false),
    incrementLabel: prop<string | undefined>(undefined, { type: 'string' }),
    decrementLabel: prop<string | undefined>(undefined, { type: 'string' }),
    roleDescription: prop<string | undefined>(undefined, { type: 'string' }),
    scrubOrientation: prop<'horizontal' | 'vertical'>('horizontal', {
      type: 'string',
    }),
    pixelsPerStep: prop(2),
    ...validityProps,
    // Field's `controlId`: the input's id where it has none of its own.
    inputId: prop<string | undefined>(undefined, {
      attribute: false,
      idOf: 'input',
    }),
    ...labellingProps('label'),
    ...formFieldProps,
    // The element reads the name from the hidden input's (Form spec).
    name: prop<Name | undefined>(undefined, {
      type: 'string',
      adopt: { part: 'hiddenInput', attribute: 'name' },
    }),
  },
  events: {
    ...colorEvents,
    focusChange: event<boolean>(),
  },
  setup(ctx) {
    const { props } = ctx;
    /** Before the event, so a listener's `FormData` has the new color. */
    const writeHidden = (text: string | null) => {
      const hidden = partElement(ctx, 'hiddenInput') as HTMLInputElement | null;
      if (hidden) hidden.value = text ?? '';
    };
    const { channel, valueOf, piece } = createChannel(
      ctx,
      'color-channel-field',
      {
        isDisabled: () => field.isDisabled(),
        isReadOnly: () => field.isReadOnly(),
        onAsk: writeHidden,
      },
    );
    const { holder, picker, hasPicker } = piece;

    const tooltip = linkTooltip(ctx, {
      hover: 'input',
      focus: 'input',
      textFallback: null,
    });
    const isRequired = () =>
      props.isRequired() || (picker()?.isRequired() ?? false);
    const labelling = labelControl(ctx, {
      control: 'input',
      controlId: props.inputId,
      labelledBy: () => [tooltip.labelledBy()],
      // A picker's error is explained here: its group and its button take no
      // `aria-invalid`.
      describedBy: () => [picker()?.errorId(), tooltip.describedBy()],
      isDisabled: piece.isDisabled,
      isReadOnly: piece.isReadOnly,
      isInvalid: () =>
        props.isInvalid() ?? (picker()?.isInvalid() || undefined),
      isRequired,
    });
    const field = labelling.api;
    const labelledBy = () =>
      references(
        field.isRendered('label') ? ctx.ids.label : undefined,
        props.labelledBy(),
      );

    const maxValue = () => {
      const { space, index, max } = channel();
      return typeof max === 'number' ? max : holder().maxOf(space, index);
    };
    /** On its step, as the field shows it. Without a color it is empty. */
    const number = (): number | null => {
      if (!holder().view().color) return null;
      const { min, step } = channel();
      return snapToStep(valueOf(holder()), min, maxValue(), step);
    };

    let held: Held | null = null;
    const letGo = (change: ChangeOptions, isTakenBack = false) => {
      const ended = held;
      held = null;
      ended?.holder.end(ended.from, change, isTakenBack);
    };
    /** What holds the change that NumberInput reports, if anything does. */
    const heldBy = (change: ChangeDetails): Held['by'] | null => {
      if (change.reason === 'scrub') return 'scrub';
      if (change.reason !== 'step') return null;
      if ((change.event as Event | undefined)?.type === 'keydown') return 'key';
      // The wheel holds nothing, nor does a touch that was let go.
      return input.api.isHeld() ? 'stepper' : null;
    };
    const onValueChange = (next: number | null, change: ChangeDetails) => {
      if (next === null) {
        holder().setColor(null, change);
        return;
      }
      const by = heldBy(change);
      if (held && held.by !== by) letGo(change);
      const now = holder();
      const begun = held ? null : now.begin();
      if (by && begun) held = { by, holder: now, from: begun };
      const { key, space } = channel();
      const to = { [key]: next };
      const shown = number();
      if (change.reason === 'commit' || shown === null) {
        now.move(space, to, change);
      } else now.step(space, to, { [key]: shown }, change);
      if (!by && begun) now.end(begun, change);
    };

    const input = ctx.use(
      numberInput,
      passProps(
        props,
        [
          'pageStep',
          'isWheelDisabled',
          'incrementLabel',
          'decrementLabel',
          'roleDescription',
          'scrubOrientation',
          'pixelsPerStep',
        ],
        {
          get value() {
            return number();
          },
          onValueChange,
          get minValue() {
            return channel().min;
          },
          get maxValue() {
            return maxValue();
          },
          get step() {
            return channel().step;
          },
          get formatOptions() {
            return channel().formatOptions ?? {};
          },
          get locale() {
            return holder().locale();
          },
          get isDisabled() {
            return field.isDisabled();
          },
          get isReadOnly() {
            return field.isReadOnly();
          },
          get labelledBy() {
            return labelledBy();
          },
          onFocusChange(isFocused: boolean) {
            // In a picker, focus may go on to another piece.
            if (!isFocused && !hasPicker()) holder().leave();
            ctx.emit('focusChange', isFocused);
          },
        },
      ),
      { parts: { root: 'wrapper' } },
    );
    input.api.ownedBy(() => field.hasOwner());
    input.api.follow({
      onScrubEnd: letGo,
      isPending: () => holder().pending().length > 0,
      wasAnswer: () => holder().wasAnswer(),
      onHoldEnd(change) {
        if (held?.by === 'stepper') letGo(change);
      },
    });
    // Digits typed for one channel are none for another.
    ctx.watch(
      () => `${channel().space.name} ${channel().key}`,
      () => void input.api.revertTyped(),
    );
    // Disabling it or stopping ends what is held, as finished.
    const isLocked = () => field.isDisabled() || field.isReadOnly();
    ctx.watch(isLocked, (isOff) => {
      if (isOff) letGo(changeOf('step'));
    });
    ctx.effect(() => () => letGo(changeOf('step')));

    const settle = () => input.api.takeTyped();
    field.bindValue<string | null>({
      value: props.value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      toField: (value) => (typeof value === 'string' ? value : null),
      kind: 'text',
      defaultTrigger: 'blur',
      // The picker has the value, and its name.
      isBindable: () => !hasPicker(),
      isFocusWithin: () => input.state().isFocused,
      settle,
      submitControls: () => {
        const hidden = partElement(ctx, 'hiddenInput');
        return hidden ? [hidden] : [];
      },
      isControlSubmitted: false,
    });
    followColorForm(ctx, {
      value: props.value,
      writeHidden,
      noteAsked: (color) => holder().noteAsked(color),
      settle: () => {
        if (!hasPicker()) settle();
      },
    });
    // The picker's form reads its value, so the picker asks for the number.
    partEffect(
      ctx,
      'input',
      () => picker()?.onSettle(settle, () => void input.api.revertTyped()),
      hasPicker,
    );

    const endKey = (keyEvent: Event) => {
      if (held?.by === 'key') letGo(changeOf('step', keyEvent));
    };
    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.defaultPrevented || isComposing(keyEvent)) return;
      const { shiftKey, altKey, ctrlKey, metaKey } = keyEvent;
      if (shiftKey || altKey || ctrlKey || metaKey) return;
      // As a ColorField's: used up, so what is around it stays open.
      if (keyEvent.key === 'Escape' && input.api.revertTyped()) {
        keyEvent.preventDefault();
      }
      // NumberInput has taken the number: it hears the key first.
      if (keyEvent.key !== 'Enter' || !picker()) return;
      keyEvent.preventDefault();
      const element = partElement(ctx, 'input');
      if (keyEvent.repeat || !element) return;
      // Once an app that answers at once has rendered the new color, as in
      // ColorField.
      queueMicrotask(() => picker()?.submitFrom(element));
    };

    return {
      ...piece,
      field: labelling,
      input,
      isRequired,
      number,
      name: () =>
        labelledBy() === undefined
          ? channelLabel(channel(), holder().channelLabels())
          : undefined,
      hidden: () => holder().value() ?? '',
      handlers: {
        keydown: onKeyDown,
        keyup: endKey,
        focusout: endKey,
      },
    };
  },
  expose({ api }) {
    const field = api.field.api;
    const { value: _number, ...state } = api.input.state();
    return {
      ...state,
      value: api.holder().value(),
      channelValue: api.number(),
      hasPicker: api.hasPicker(),
      isDisabled: field.isDisabled(),
      isReadOnly: field.isReadOnly(),
      isRequired: api.isRequired(),
      isInvalid: field.isInvalid(),
      isErrorShown: field.isErrorShown(),
    };
  },
  connect({ api }) {
    const field = api.field.api;
    const { control, ...parts } = api.field.connect();
    const box = api.input.connect();
    const { isFocused, isFocusVisible, isHovered, isScrubbing } =
      api.input.state();
    // Every field part, so the box, the label and the messages can be styled.
    const state = {
      'data-hovered': flag(isHovered),
      'data-focused': flag(isFocused),
      'data-focus-visible': flag(isFocusVisible),
      'data-readonly': flag(field.isReadOnly()),
      'data-scrubbing': flag(isScrubbing),
      'data-empty': flag(api.number() === null),
    };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    const input = box.input as DomPartProps;
    const wrapper = box.root as DomPartProps;
    const isNativelyDisabled = field.isNativelyDisabled();
    const hasPicker = api.hasPicker();
    return {
      root: withState(parts.root),
      wrapper: {
        ...wrapper,
        attrs: { ...wrapper.attrs, ...parts.root.attrs, ...state },
      } satisfies DomPartProps,
      label: withState(parts.label),
      // Field labels and describes the input, over NumberInput's
      // `aria-labelledby`.
      input: nativelyDisabled<DomPartProps>(
        {
          ...input,
          attrs: {
            ...input.attrs,
            ...control.attrs,
            ...state,
            // The channel names it, unless there is a label.
            'aria-label': api.name(),
            // The picker submits, and no form resets or restores it.
            form: hasPicker ? '' : control.attrs.form,
          },
          on: mergeHandlers(input.on ?? {}, api.handlers),
        },
        isNativelyDisabled,
      ),
      increment: nativelyDisabled(box.increment, isNativelyDisabled),
      decrement: nativelyDisabled(box.decrement, isNativelyDisabled),
      scrubArea: {
        ...(box.scrubArea as DomPartProps),
        attrs: { ...box.scrubArea.attrs, ...parts.root.attrs, ...state },
      } satisfies DomPartProps,
      scrubCursor: box.scrubCursor,
      hiddenInput: {
        attrs: {
          type: 'hidden',
          disabled: flag(hasPicker || isNativelyDisabled),
          ...field.submitAttrs(),
        },
        properties: { value: api.hidden() },
      },
      description: withState(parts.description),
      error: withState(parts.error),
      errorText: withState(parts.errorText),
    };
  },
  // The agent bridge's (agent bridge spec, Components): alone, it is the color.
  agent: {
    kind: 'color-channel-field',
    // In a picker, the picker is the one to set.
    isShown: (state) => !state.hasPicker,
    state: { value: (state) => state.value },
    actions: {
      setValue: {
        args: ['text'],
        run: (api, [value]) =>
          api.holder().setValue(value, { reason: 'action' }),
      },
      clear: {
        run: (api) => api.holder().setValue(null, { reason: 'clear' }),
      },
    },
  },
});
