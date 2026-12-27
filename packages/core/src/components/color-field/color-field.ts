/**
 * ColorField, from the approved spec (`../color-picker/spec.md`): a color as
 * text. Field and TextInput composed: TextInput does the editing, and this
 * reads the text once a person is done with it. The color
 * (`../color-picker/holder.ts`) is the picker's, or its own.
 *
 * - **What is typed is a draft** until Enter or until focus leaves: `#7a4` on
 *   the way to `#7a4dbf` is a color too. A text nobody changed is never read.
 * - **In a picker** the input belongs to no form, so Enter asks the picker to
 *   submit its own.
 */

import { formatColor, parseColor } from '../../collections/colors/text';
import type { ColorFormat } from '../../collections/colors/types';
import {
  changeOf,
  isComposing,
  mergeHandlers,
  partEffect,
  partElement,
} from '../../dom';
import type { DomPartProps } from '../../dom';
import { createLeave, holdsFocus } from '../../dom/focusable';
import type { ChangeOptions, PartProps } from '../../runtime';
import { defineBehavior, event, prop } from '../../runtime';
import { followColorForm } from '../color-picker/form';
import { colorEvents, colorProps } from '../color-picker/holder';
import { colorPickerLink } from '../color-picker/link';
import { createColorPiece } from '../color-picker/piece';
import { formFieldProps, readFormProps } from '../field/binding';
import {
  labelControl,
  labellingProps,
  nativelyDisabled,
  validityProps,
} from '../field/labelling';
import { formLink } from '../form/link';
import type { Name } from '../form/values';
import { focusFromWrapper } from '../text-field/wrapper';
import { textInput } from '../text-input/text-input';
import { linkTooltip, tooltipLink } from '../tooltip/link';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

export const colorField = defineBehavior({
  name: 'color-field',
  parts: [
    'root',
    'wrapper',
    'label',
    'input',
    'hiddenInput',
    'description',
    'error',
    'errorText',
  ],
  links: [colorPickerLink, tooltipLink, formLink],
  props: {
    ...colorProps,
    // Unset, the picker's, or `hex`.
    format: prop<ColorFormat | undefined>(undefined, { type: 'string' }),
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
    const piece = createColorPiece(ctx, 'color-field', undefined, {
      isDisabled: () => field.isDisabled(),
      isReadOnly: () => field.isReadOnly(),
      onAsk: writeHidden,
    });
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

    const format = () => props.format() ?? holder().format();
    /** The color's own text, which the field shows while nobody types. */
    const ownText = () => {
      const { color } = holder().view();
      if (!color) return '';
      const alpha = holder().hasAlpha() ? color.alpha : 1;
      return formatColor({ ...color, alpha }, format());
    };
    /** What a person typed and hasn't finished. */
    const draft = ctx.state<string | null>(null);
    const text = () => draft.get() ?? ownText();
    /** What the owner still had to answer as the typing began. */
    let owed: readonly (string | null)[] = [];
    const type = (typed: string) => {
      if (draft.get() === null) owed = holder().pending();
      draft.set(typed);
    };
    // A color from elsewhere wins, as in TextField. A late answer to a change
    // from before the typing doesn't.
    ctx.watch(ownText, () => {
      const index = owed.indexOf(holder().view().asked);
      if (index === -1) draft.set(null);
      else owed = owed.slice(index + 1);
    });

    /**
     * Reads what was typed, and sets it. Returns whether it was a color, or
     * none: another text goes back to the color there is.
     */
    const take = (change: () => ChangeOptions): boolean => {
      const typed = draft.get();
      if (typed === null) return true;
      draft.set(null);
      // Typed back, it is a change all the same while an answer is owed.
      if (typed === ownText() && holder().pending().length === 0) return true;
      const color =
        parseColor(typed, format()) ?? parseColor(typed, holder().format());
      if (!color && typed.trim() !== '') return false;
      holder().setColor(color, change());
      return true;
    };
    const settle = () => {
      const input = partElement(ctx, 'input');
      ctx.batch(() => take(() => changeOf('commit', undefined, input)));
    };
    const leave = createLeave(ctx);
    /** Not when the window lost focus: the typing goes on. */
    const settleLeft = () => {
      const input = partElement(ctx, 'input');
      leave(input, () => holdsFocus(input), settle);
    };

    const input = ctx.use(
      textInput,
      () => ({
        value: text(),
        onValueChange: type,
        isDisabled: field.isDisabled(),
        isReadOnly: field.isReadOnly(),
        onFocusChange(isFocused: boolean) {
          if (!isFocused) {
            // An input that was removed fires no `focusout`.
            settleLeft();
            // In a picker, focus may go on to another piece.
            if (!hasPicker()) holder().leave();
          }
          ctx.emit('focusChange', isFocused);
        },
      }),
      { parts: { root: 'input' } },
    );
    // Typed before the page was interactive, and left already.
    input.api.onLeft(settle);
    input.api.ownedBy(() => field.hasOwner());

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
      drop: () => draft.set(null),
    });
    // The picker's form reads its value, so the picker asks for the text.
    partEffect(
      ctx,
      'input',
      () => picker()?.onSettle(settle, () => draft.set(null)),
      hasPicker,
    );

    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.defaultPrevented || isComposing(keyEvent)) return;
      const { shiftKey, altKey, ctrlKey, metaKey } = keyEvent;
      if (shiftKey || altKey || ctrlKey || metaKey) return;
      if (keyEvent.key === 'Escape') {
        // Used up, so what is around it stays open until the next one.
        if (draft.get() !== null && draft.get() !== ownText()) {
          keyEvent.preventDefault();
        }
        draft.set(null);
        return;
      }
      if (keyEvent.key !== 'Enter') return;
      const isRead = take(() => changeOf('commit', keyEvent));
      const input = partElement(ctx, 'input');
      if (!isRead || picker()) keyEvent.preventDefault();
      // A text that was no color went back: a person sees it before the form
      // is sent. Alone, the browser submits after this key.
      if (!isRead || keyEvent.repeat || !input) return;
      // Once an app that answers at once has rendered the new color, as before
      // the browser submits itself.
      queueMicrotask(() => picker()?.submitFrom(input));
    };

    return {
      ...piece,
      field: labelling,
      input,
      isRequired,
      text,
      hidden: () => holder().value() ?? '',
      focusInput: focusFromWrapper(ctx, field.isDisabled),
      handlers: mergeHandlers(input.api.handlers, {
        keydown: onKeyDown,
        // At once, so a Form checks the color that was typed.
        focusout: settleLeft,
      }),
      setValue(value: unknown, change: ChangeOptions) {
        draft.set(null);
        return holder().setValue(value, change);
      },
    };
  },
  expose({ api }) {
    const field = api.field.api;
    const { isFocused, isFocusVisible, isHovered } = api.input.state();
    return {
      value: api.holder().value(),
      text: api.text(),
      hasPicker: api.hasPicker(),
      isFocused,
      isFocusVisible,
      isHovered,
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
    const input = api.input.connect().root as DomPartProps;
    const { isFocused, isFocusVisible, isHovered } = api.input.state();
    // Every part, so the box, the label and the messages can be styled.
    const state = {
      'data-hovered': flag(isHovered),
      'data-focused': flag(isFocused),
      'data-focus-visible': flag(isFocusVisible),
      'data-readonly': flag(field.isReadOnly()),
      'data-filled': flag(api.text() !== ''),
      'data-empty': flag(api.holder().view().color === null),
    };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    const hasPicker = api.hasPicker();
    return {
      root: withState(parts.root),
      wrapper: {
        attrs: { ...parts.root.attrs, ...state },
        on: { mousedown: api.focusInput },
      } satisfies DomPartProps,
      label: withState(parts.label),
      input: nativelyDisabled<DomPartProps>(
        {
          ...input,
          attrs: {
            ...input.attrs,
            ...control.attrs,
            ...state,
            type: 'text',
            // A color is code, also in a right-to-left page.
            dir: 'ltr',
            autocomplete: 'off',
            autocapitalize: 'none',
            spellcheck: 'false',
            // The picker submits, and no form resets or restores it.
            form: hasPicker ? '' : control.attrs.form,
          },
          on: api.handlers,
        },
        field.isNativelyDisabled(),
      ),
      hiddenInput: {
        attrs: {
          type: 'hidden',
          disabled: flag(hasPicker || field.isNativelyDisabled()),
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
    kind: 'color-field',
    // In a picker, the picker is the one to set.
    isShown: (state) => !state.hasPicker,
    state: { value: (state) => state.value },
    actions: {
      setValue: {
        args: ['text'],
        run: (api, [value]) => api.setValue(value, { reason: 'action' }),
      },
      clear: { run: (api) => api.setValue(null, { reason: 'clear' }) },
    },
  },
});
