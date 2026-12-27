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
 * NumberField, from the approved spec (`./spec.md`): Field and NumberInput
 * composed (composition spec, The components rebuilt on them). NumberInput
 * holds everything about numbers: parsing and formatting, the edits it
 * refuses, committing, stepping, the wheel and the buttons. NumberField adds
 * Field's labelling, the hidden input that submits the number, the form
 * binding and its reset, and the tooltip link. NumberInput's scrub area
 * and drawn cursor render on NumberField's parts of the same names, which
 * may sit anywhere in its root, the label included (spec, Scrubbing).
 * Modelled on React Aria's
 * `useNumberField`
 * (`references/react-spectrum/packages/react-aria/src/numberfield/`).
 */

import { changeOf, partEffect, partElement } from '../../dom';
import type { DomPartProps } from '../../dom';
import { followForm } from '../../dom/control-form';
import { resetAsked } from '../../dom/reset-asked';
import type { ChangeDetails, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { formFieldProps, heldReader, readFormProps } from '../field/binding';
import {
  labelControl,
  labellingProps,
  nativelyDisabled,
  validityProps,
} from '../field/labelling';
import { checkNumber } from '../form/constraints';
import { formLink } from '../form/link';
import type { Name } from '../form/values';
import { numberInput } from '../number-input/number-input';
import { passProps } from '../pass-props';
import { linkTooltip, tooltipLink } from '../tooltip/link';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter(Boolean).join(' ') || undefined;

/** What the hidden input submits: the plain number, or `''` when empty. */
const formValue = (value: number | null): string =>
  value === null ? '' : String(value);

export const numberField = defineBehavior({
  name: 'number-field',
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
  links: [tooltipLink, formLink],
  props: {
    // `null` when empty. The element adopts the input's text as the default;
    // it arrives as a string, which `committed()` parses for the locale.
    value: bindable<number | null>(null, {
      type: 'number',
      adopt: { part: 'input', property: 'value' },
    }),
    minValue: prop<number | undefined>(undefined, { type: 'number' }),
    maxValue: prop<number | undefined>(undefined, { type: 'number' }),
    step: prop<number | undefined>(undefined, { type: 'number' }),
    pageStep: prop<number | undefined>(undefined, { type: 'number' }),
    formatOptions: prop<Intl.NumberFormatOptions>({}, { attribute: false }),
    locale: prop<string | undefined>(undefined, { type: 'string' }),
    isWheelDisabled: prop(false),
    isDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    ...validityProps,
    // The buttons' whole names; without them "Increase" and "Decrease"
    // followed by the field's label (Resolved questions 2).
    incrementLabel: prop<string | undefined>(undefined, { type: 'string' }),
    decrementLabel: prop<string | undefined>(undefined, { type: 'string' }),
    // Without it, "Number field" in English and none in other languages, so
    // a screen reader says its own role word there.
    roleDescription: prop<string | undefined>(undefined, { type: 'string' }),
    // Which way the scrub area drags, and how far a step is (Scrubbing).
    scrubOrientation: prop<'horizontal' | 'vertical'>('horizontal', {
      type: 'string',
    }),
    pixelsPerStep: prop(2),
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
    focusChange: event<boolean>(),
  },
  setup(ctx) {
    const { props } = ctx;
    // Field comes before the number, so its form has it by the time a number
    // from before the start is committed (#623).

    // Hover, focus and typing on the input (Tooltip spec, Resolved
    // questions 2): a key closes the tooltip.
    // An input scrolls its text, so an overflow tooltip never opens (items
    // spec, The trigger's text).
    const tooltip = linkTooltip(ctx, {
      hover: 'input',
      focus: 'input',
      textFallback: null,
    });
    // Field reads such a number in the page's language.
    ctx.effect(() => input.api.readLanguage());
    const labelling = labelControl(ctx, {
      control: 'input',
      controlId: props.inputId,
      labelledBy: () => [tooltip.labelledBy()],
      describedBy: () => [tooltip.describedBy()],
    });
    // The field's own, or its form's.
    const { isDisabled, isReadOnly } = labelling.api;

    /**
     * Writes a value about to be reported to the hidden input, since the
     * binder writes parts only after the event: a `valueChange` listener's
     * `FormData` has the value, as a native field's has in its `change`.
     */
    const writeHidden = (value: number | null) => {
      const hidden = partElement(ctx, 'hiddenInput') as HTMLInputElement | null;
      if (hidden) hidden.value = formValue(value);
    };

    // Everything about numbers, on the box, the input and the buttons. The
    // buttons' default names end with the label, as the input's does.
    const input = ctx.use(
      numberInput,
      passProps(
        props,
        [
          'minValue',
          'maxValue',
          'step',
          'pageStep',
          'formatOptions',
          'locale',
          'isWheelDisabled',
          'incrementLabel',
          'decrementLabel',
          'roleDescription',
          'scrubOrientation',
          'pixelsPerStep',
        ],
        {
          // Adopted markup text arrives as a string, which NumberInput parses.
          get value() {
            return props.value.get();
          },
          onValueChange: (value: number | null, details: ChangeDetails) => {
            writeHidden(value);
            return props.value.set(value, details);
          },
          get isDisabled() {
            return isDisabled();
          },
          get isReadOnly() {
            return isReadOnly();
          },
          get labelledBy() {
            return references(
              labelling.api.isRendered('label') ? ctx.ids.label : undefined,
              props.labelledBy(),
            );
          },
          onFocusChange: (isFocused: boolean) =>
            ctx.emit('focusChange', isFocused),
        },
      ),
      { parts: { root: 'wrapper' } },
    );

    input.api.ownedBy(() => labelling.api.hasOwner());
    // In a form, the form holds the value (Form spec, Field binds), and
    // checks the range and step as the field steps.
    labelling.api.bindValue({
      value: props.value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      toField: (value) => (typeof value === 'number' ? value : null),
      // A default adopted from the markup is its text, read for the locale.
      toForm: (value) =>
        typeof value === 'string' ? input.api.numberOf(value) : value,
      kind: 'text',
      defaultTrigger: 'blur',
      isFocusWithin: () => input.state().isFocused,
      settle: () => input.api.takeTyped(),
      check: (value) => {
        const doc = partElement(ctx, 'input')?.ownerDocument;
        return typeof value === 'number' && doc
          ? checkNumber(doc, value, {
              min: input.api.min(),
              max: input.api.max(),
              step: input.api.stepValue(),
            })
          : null;
      },
      submitControls: () => {
        const hidden = partElement(ctx, 'hiddenInput');
        return hidden ? [hidden] : [];
      },
      isControlSubmitted: false,
      // Digits typed before the element upgraded, restored by the browser,
      // or typed before the field found its form.
      readControl: heldReader(
        ctx,
        'input',
        (element) => {
          const text = element as HTMLInputElement;
          return {
            value: input.api.numberOf(text.value),
            ownDefault: input.api.numberOf(text.defaultValue),
          };
        },
        () => input.api.numberOf(props.value.getDefault()),
      ),
    });

    // Form reset goes back to the default, as TextField's does: defaultValue
    // when uncontrolled, even one set after mount, and for a controlled
    // field without one, the value it mounted with, with the hidden input
    // written before it is reported. NumberInput drops its draft and writes
    // its text again after the native reset.
    let initial: number | null | undefined;
    partEffect(ctx, 'input', (element) => {
      if (initial === undefined) initial = input.api.committed();
      const onReset = (event: Event) => {
        // Batched, a page that answers at once does so after it was noted.
        ctx.batch(() =>
          resetAsked(
            props.value,
            {
              change: changeOf('reset', event),
              fallback: initial,
              readDefault: input.api.numberOf,
              beforeReport: writeHidden,
            },
            input.api.noteAsked,
          ),
        );
      };
      return followForm(element, { reset: onReset });
    });

    return {
      field: labelling,
      input,
      // The agent bridge's paths (agent bridge spec, Runtime changes 3).
      setNumber: input.api.setNumber,
      step: input.api.step,
      limits: input.api.limits,
    };
  },
  expose({ props, api }) {
    return {
      ...api.input.state(),
      isDisabled: api.field.api.isDisabled(),
      isReadOnly: api.field.api.isReadOnly(),
      isRequired: props.isRequired(),
      isInvalid: api.field.api.isInvalid(),
      isErrorShown: api.field.api.isErrorShown(),
    };
  },
  connect({ api }) {
    const { control, ...parts } = api.field.connect();
    const box = api.input.connect();
    const { isFocused, isFocusVisible, isHovered, isScrubbing } =
      api.input.state();
    // Every field part, so the box, the label and the messages can be styled.
    const state = {
      'data-hovered': flag(isHovered),
      'data-focused': flag(isFocused),
      'data-focus-visible': flag(isFocusVisible),
      'data-readonly': flag(api.field.api.isReadOnly()),
      'data-scrubbing': flag(isScrubbing),
    };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    const input = box.input as DomPartProps;
    const wrapper = box.root as DomPartProps;
    // A disabled fieldset disables the native controls itself (Field spec,
    // A disabled fieldset).
    const isNativelyDisabled = api.field.api.isNativelyDisabled();

    return {
      root: withState(parts.root),
      // The box around the input and the buttons, with Field's state
      // attributes as on the root.
      wrapper: {
        ...wrapper,
        attrs: { ...wrapper.attrs, ...parts.root.attrs, ...state },
      } satisfies DomPartProps,
      label: withState(parts.label),
      // Field labels and describes the input, over NumberInput's
      // `aria-labelledby`.
      input: nativelyDisabled(
        { ...input, attrs: { ...input.attrs, ...control.attrs, ...state } },
        isNativelyDisabled,
      ),
      increment: nativelyDisabled(box.increment, isNativelyDisabled),
      decrement: nativelyDisabled(box.decrement, isNativelyDisabled),
      // The field's state attributes, as on the wrapper.
      scrubArea: {
        ...(box.scrubArea as DomPartProps),
        attrs: { ...box.scrubArea.attrs, ...parts.root.attrs, ...state },
      } satisfies DomPartProps,
      scrubCursor: box.scrubCursor,
      hiddenInput: {
        attrs: {
          type: 'hidden',
          disabled: flag(isNativelyDisabled),
          ...api.field.api.submitAttrs(),
        },
        properties: { value: formValue(api.input.state().value) },
      },
      description: withState(parts.description),
      error: withState(parts.error),
      errorText: withState(parts.errorText),
    };
  },
  // The agent bridge's number input (agent bridge spec, Components).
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
