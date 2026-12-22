/**
 * TextField, from the approved spec (`./spec.md`): Field and TextInput
 * composed on a native `<input>` or `<textarea>`. TextInput holds the value
 * (uncontrolled, or controlled and buffered as Cube UI Kit's is), the IME
 * guard, hover and focus (composition spec); TextField adds the labelling,
 * read-only mode, the form reset of its own value, its state on every part,
 * and a press on the wrapper that focuses the input. The browser keeps doing
 * the editing.
 *
 * Caught up with UI SDK's input group on 2026-12-08 (owner, #362): the
 * `clear` part and Escape empty the field, and `data-filled` marks every
 * part while the input shows text. Growing a textarea, its submit shortcut
 * and cancelling a typed edit are TextInput's, passed through.
 */

import {
  changeOf,
  createPress,
  isComposing,
  mergeHandlers,
  partEffect,
  partElement,
} from '../../dom';
import type { DomPartProps, PressEvent } from '../../dom';
import { onFormReset } from '../../dom/form-reset';
import type { ChangeDetails, ChangeOptions, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { formFieldProps, heldReader, readFormProps } from '../field/binding';
import {
  labelControl,
  labellingProps,
  nativelyDisabled,
  validityProps,
} from '../field/labelling';
import { formLink } from '../form/link';
import type { Name } from '../form/values';
import { passProps } from '../pass-props';
import { textInput } from '../text-input/text-input';
import type { SubmitShortcut } from '../text-input/text-input';
import { linkTooltip, tooltipLink } from '../tooltip/link';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Elements inside the wrapper that keep their own press. */
const CONTROLS =
  'a[href], button, input, select, textarea, label, [contenteditable], [tabindex]';

export const textField = defineBehavior({
  name: 'text-field',
  parts: [
    'root',
    'wrapper',
    'label',
    'input',
    'description',
    'error',
    'errorText',
    'clear',
  ],
  links: [tooltipLink, formLink],
  props: {
    // The element adopts the input's current text: the markup's value, or
    // what the user typed before upgrade.
    value: bindable('', { adopt: { part: 'input', property: 'value' } }),
    isDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    ...validityProps,
    // Field's `controlId`: the input's id where it has none of its own.
    inputId: prop<string | undefined>(undefined, {
      attribute: false,
      idOf: 'input',
    }),
    ...labellingProps('label'),
    ...formFieldProps,
    // The element reads the name from the input's (Form spec).
    name: prop<Name | undefined>(undefined, {
      type: 'string',
      adopt: { part: 'input', attribute: 'name' },
    }),
    // TextInput's, passed through (TextField spec, Growing a textarea and
    // Submit shortcut).
    shouldAutoResize: prop(false, { attribute: 'auto-resize' }),
    submitShortcut: prop<SubmitShortcut | undefined>(undefined, {
      attribute: 'submit-shortcut',
      type: 'string',
    }),
  },
  events: {
    focusChange: event<boolean>(),
    valueSubmit: event<string>({ hasDetails: true }),
  },
  setup(ctx) {
    const { props } = ctx;
    // Hover, focus and typing on the input (Tooltip spec, Resolved
    // questions 2): a key closes the tooltip.
    // An input scrolls its text, so an overflow tooltip never opens (items
    // spec, The trigger's text).
    const tooltip = linkTooltip(ctx, {
      hover: 'input',
      focus: 'input',
      textFallback: null,
    });
    const labelling = labelControl(ctx, {
      control: 'input',
      controlId: props.inputId,
      labelledBy: () => [tooltip.labelledBy()],
      describedBy: () => [tooltip.describedBy()],
    });
    // The value, typing, IME, hover and focus on the input.
    const text = ctx.use(
      textInput,
      passProps(props, ['shouldAutoResize', 'submitShortcut'], {
        get value() {
          return props.value.get();
        },
        onValueChange: (value: string, details: ChangeDetails) =>
          props.value.set(value, details),
        // The field's own, or its form's.
        get isDisabled() {
          return labelling.api.isDisabled();
        },
        get isReadOnly() {
          return labelling.api.isReadOnly();
        },
        onFocusChange: (isFocused: boolean) =>
          ctx.emit('focusChange', isFocused),
        onValueSubmit: (value: string, details: ChangeDetails) =>
          ctx.emit('valueSubmit', value, details),
      }),
      { parts: { root: 'input' } },
    );

    // In a form, the form holds the value (Form spec, Field binds).
    labelling.api.bindValue({
      value: props.value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      toField: (value) =>
        value === null || value === undefined ? '' : String(value),
      kind: 'text',
      defaultTrigger: 'blur',
      isFocusWithin: () => text.state().isFocused,
      // Text typed before the element upgraded, restored by the browser,
      // or typed before the field found its form.
      readControl: heldReader(
        ctx,
        'input',
        (element) => {
          const input = element as HTMLInputElement | HTMLTextAreaElement;
          return { value: input.value, ownDefault: input.defaultValue };
        },
        () => props.value.getDefault() ?? '',
      ),
    });

    // Form reset goes back to the default, as a native field does: an
    // uncontrolled field follows defaultValue again, even one set after
    // mount; a controlled one asks for it, or without one for the value it
    // mounted with, as React Aria's does. TextInput drops its draft and
    // writes the text again after the native reset.
    let initial: string | undefined;
    partEffect(ctx, 'input', (element) => {
      initial ??= props.value.get();
      const form = (element as HTMLInputElement).form;
      if (!form) return;
      const onReset = (event: Event) => {
        props.value.reset({
          fallback: initial,
          change: changeOf('reset', event),
        });
      };
      return onFormReset(form, onReset);
    });

    // The wrapper draws the box around the input, so a press on it outside
    // any control focuses the input. A target no longer in the document (a
    // button that removed itself) is left alone, as in UI SDK.
    const focusInput = (event: MouseEvent) => {
      const input = partElement(ctx, 'input');
      const wrapper = partElement(ctx, 'wrapper');
      const target = event.target as Element;
      if (
        !input ||
        !wrapper ||
        event.button !== 0 ||
        !target.isConnected ||
        labelling.api.isDisabled()
      ) {
        return;
      }
      const control = target.closest(CONTROLS);
      if (control && wrapper.contains(control)) return;
      event.preventDefault();
      input.focus();
    };

    // Clearing (TextField spec, Clearing): the `clear` part and Escape
    // empty a field that shows text and can change.
    const isFilled = () => (text.api.text() ?? '') !== '';
    const canClear = () =>
      isFilled() && !labelling.api.isDisabled() && !labelling.api.isReadOnly();
    const focusField = () => {
      const input = partElement(ctx, 'input');
      if (input && input.ownerDocument.activeElement !== input) input.focus();
    };
    /**
     * Empties the value as typing would, so the consumer may cancel it.
     * Returns whether it was cancelled.
     */
    const clear = (change: ChangeOptions): boolean =>
      text.api.changeText('', change) === 'canceled';
    // A pointer press never focuses the button: the input takes focus as
    // it starts, so a phone's keyboard stays open (React Aria). A key or a
    // screen reader's click moves focus there after clearing (UI SDK).
    const clearPress = createPress(ctx, {
      part: 'clear',
      isDisabled: () => !canClear(),
      shouldPreventFocusOnPress: () => true,
      onPressStart: (event: PressEvent) => {
        if (
          event.pointerType !== 'keyboard' &&
          event.pointerType !== 'virtual'
        ) {
          focusField();
        }
      },
      onPress: (event: PressEvent) => {
        clear(changeOf('clear', event));
        focusField();
      },
    });
    // Escape clears a filled field that has a clear button, as a native
    // search field does; prevented, so a dialog around it stays open until
    // it is empty (UI SDK). Otherwise it propagates.
    const onInputKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (isComposing(event) || event.repeat) return;
      if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) {
        return;
      }
      if (!partElement(ctx, 'clear') || !canClear()) return;
      // A clear the consumer cancels leaves Escape to what's around, such
      // as a dialog, which would never close otherwise.
      if (!clear(changeOf('clear', event))) event.preventDefault();
    };
    const inputHandlers = mergeHandlers(text.api.handlers, {
      keydown: onInputKeyDown,
    });

    return {
      field: labelling,
      text,
      focusInput,
      isFilled,
      canClear,
      clearPress,
      inputHandlers,
    };
  },
  expose({ props, api }) {
    const { isFocused, isFocusVisible, isHovered } = api.text.state();
    return {
      value: props.value.get(),
      isFocused,
      isFocusVisible,
      isHovered,
      isDisabled: api.field.api.isDisabled(),
      isReadOnly: api.field.api.isReadOnly(),
      isRequired: props.isRequired(),
      isInvalid: api.field.api.isInvalid(),
      isErrorShown: api.field.api.isErrorShown(),
    };
  },
  connect({ api }) {
    const { control, ...parts } = api.field.connect();
    const text = api.text.connect().root;
    const { isFocused, isFocusVisible, isHovered } = api.text.state();
    // Every part, so the box, the label and the messages can be styled.
    const state = {
      'data-hovered': flag(isHovered),
      'data-focused': flag(isFocused),
      'data-focus-visible': flag(isFocusVisible),
      'data-readonly': flag(api.field.api.isReadOnly()),
      'data-filled': flag(api.isFilled()),
    };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    // The box around the input, with Field's state attributes as on the root.
    const wrapper: DomPartProps = {
      attrs: { ...parts.root.attrs, ...state },
      on: { mousedown: api.focusInput },
    };
    // A disabled fieldset disables the input itself (Field spec, A disabled
    // fieldset).
    const input = nativelyDisabled<DomPartProps>(
      {
        ...(text as DomPartProps),
        attrs: { ...text.attrs, ...control.attrs, ...state },
        on: api.inputHandlers,
      },
      api.field.api.isNativelyDisabled(),
    );
    // Out of the tab order, and there only while it can clear.
    const clear: DomPartProps = {
      attrs: {
        ...parts.root.attrs,
        ...state,
        tabindex: '-1',
        hidden: flag(!api.canClear()),
      },
      on: api.clearPress.handlers,
    };
    return {
      root: withState(parts.root),
      wrapper,
      label: withState(parts.label),
      input,
      description: withState(parts.description),
      error: withState(parts.error),
      errorText: withState(parts.errorText),
      clear,
    };
  },
  // The agent bridge's input or textarea (agent bridge spec, Components):
  // its text, set as typing sets it.
  agent: {
    kind: (_state, api) => (api.text.api.isTextarea() ? 'textarea' : 'input'),
    state: { value: (state) => state.value },
    actions: {
      setValue: {
        args: ['text'],
        run: (api, [text]) =>
          api.text.api.setText(text as string, changeOf('action')),
      },
      clear: { run: (api) => api.text.api.setText('', changeOf('clear')) },
    },
  },
});
