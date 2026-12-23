/**
 * DateField, from the approved spec (`./spec.md`) and the Dates spec
 * (`../dates.md`): Field and DateInput composed. DateInput holds everything
 * about segments: their order, typing, stepping and pasting. DateField adds
 * Field's labelling, the hidden input that submits the date, the form
 * binding with its messages, and the reset.
 *
 * - The label names a group, which a `<label>` can't, so a press on it
 *   focuses a segment here.
 * - Outside a form, a date that can't be accepted is invalid at once. In
 *   one, the form says when its errors show.
 */

import type { UnavailableDates } from '../../collections';
import type { ISODate } from '../../collections/dates';
import { changeOf, elementEffect, partElement } from '../../dom';
import type { DomPartProps } from '../../dom';
import { onFormReset } from '../../dom/form-reset';
import type { ChangeDetails, Composed, PartProps } from '../../runtime';
import { bindable, defineBehavior, prop } from '../../runtime';
import { dateInput } from '../date-input/date-input';
import type { DateProblem, SegmentTexts } from '../date-input/date-input';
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

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter(Boolean).join(' ') || undefined;

/** English, since a script can't read the browser's or there is none. */
const MESSAGES: Partial<Record<DateProblem, string>> = {
  badInput: 'Enter a valid date',
  unavailable: "This date isn't available",
};

export const dateField = defineBehavior({
  name: 'date-field',
  parts: [
    'root',
    'label',
    'wrapper',
    'hiddenInput',
    'description',
    'error',
    'errorText',
  ],
  itemParts: ['segment', 'separator'],
  links: [formLink],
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
  setup(ctx) {
    const { props } = ctx;
    // The field's own, or its form's, once Field is composed below.
    const formed: { field?: Composed<typeof fieldDefinition>['api'] } = {};

    /**
     * Writes a date about to be reported to the hidden input, since the
     * binder writes parts only after the event: a `valueChange` listener's
     * `FormData` has it, as a native field's has in its `change`.
     */
    const writeHidden = (value: ISODate | null) => {
      const hidden = partElement(ctx, 'hiddenInput') as HTMLInputElement | null;
      if (hidden) hidden.value = value ?? '';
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
            return props.value.get();
          },
          onValueChange: (value: ISODate | null, details: ChangeDetails) => {
            writeHidden(value);
            props.value.set(value, details);
          },
          get isDisabled() {
            return formed.field?.isDisabled() ?? props.isDisabled();
          },
          get isReadOnly() {
            return formed.field?.isReadOnly() ?? props.isReadOnly();
          },
          get isInvalid() {
            return formed.field?.isInvalid() ?? props.isInvalid();
          },
          get labelledBy() {
            return references(
              formed.field?.isRendered('label') ? ctx.ids.label : undefined,
              props.labelledBy(),
            );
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
      { parts: { root: 'wrapper' } },
    );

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

    const check = (value: unknown): Issue | null => {
      const key = input.api.problem();
      if (key === null) return null;
      const message = MESSAGES[key];
      if (message !== undefined) return { key, message };
      const document = partElement(ctx, 'wrapper')?.ownerDocument;
      return document && typeof value === 'string'
        ? checkDate(document, value, {
            min: input.api.min(),
            max: input.api.max(),
          })
        : null;
    };
    field.bindValue<ISODate | null>({
      value: props.value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      toField: (value) => (typeof value === 'string' ? value : null),
      kind: 'text',
      defaultTrigger: 'blur',
      isFocusWithin: input.api.isFocusWithin,
      focusTarget: input.api.focusTarget,
      check,
      submitControls: () => {
        const hidden = partElement(ctx, 'hiddenInput');
        return hidden ? [hidden] : [];
      },
      isControlSubmitted: false,
    });

    // Form reset goes back to the default, as NumberField's does.
    let initial: ISODate | null | undefined;
    elementEffect(
      ctx,
      () => (ctx.itemElement('segment', '0') as HTMLElement | null) ?? null,
      (element) => {
        if (initial === undefined) initial = input.api.value();
        const { form } = element as HTMLInputElement;
        if (!form) return;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const stop = onFormReset(form, (event) => {
          ctx.batch(() => {
            input.api.forget();
            props.value.reset({
              change: changeOf('reset', event),
              fallback: initial,
              beforeReport: writeHidden,
            });
            input.api.writeAgain();
          });
          // The native reset runs after this event and puts back the value
          // attributes, so the segments are written again after it.
          clearTimeout(timer);
          timer = setTimeout(() => ctx.batch(input.api.writeAgain));
        });
        // A submit that leaves focus in a segment, such as code's: before
        // anything on the form reads the date.
        const settle = (event: Event) =>
          ctx.batch(() => input.api.settle(event));
        form.addEventListener('submit', settle, true);
        return () => {
          stop();
          form.removeEventListener('submit', settle, true);
          clearTimeout(timer);
        };
      },
    );

    // A disabled fieldset disables the native controls itself (Field spec,
    // A disabled fieldset).
    ctx.watch(field.isNativelyDisabled, () => ctx.invalidateItems());

    return {
      field: labelling,
      input,
      labelHandlers: {
        click: () => {
          if (!field.isDisabled()) input.api.focusTarget()?.focus();
        },
      },
      setValue: input.api.setValue,
    };
  },
  expose({ api }) {
    return api.input.state();
  },
  connect({ api }) {
    const field = api.field.api;
    const { root, control, ...parts } = api.field.connect();
    const box = api.input.connect().root as DomPartProps;
    const { isPartial, isFocusWithin, isReadOnly, value } = api.input.state();
    // Every field part, so the box, the label and the messages can be styled.
    const state = {
      'data-hovered': box.attrs['data-hovered'],
      'data-focused': flag(isFocusWithin),
      'data-focus-visible': box.attrs['data-focus-visible'],
      'data-readonly': flag(isReadOnly),
      'data-partial': flag(isPartial),
    };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    return {
      root: withState(root),
      wrapper: {
        ...box,
        attrs: { ...control.attrs, ...box.attrs },
      } satisfies DomPartProps,
      label: {
        attrs: { ...parts.label.attrs, ...state, for: undefined },
        on: api.labelHandlers,
      } satisfies DomPartProps,
      hiddenInput: {
        attrs: {
          type: 'hidden',
          disabled: flag(field.isNativelyDisabled()),
          ...field.submitAttrs(),
        },
        properties: { value: value ?? '' },
      },
      description: withState(parts.description),
      error: withState(parts.error),
      errorText: withState(parts.errorText),
    };
  },
  connectItem({ api }, part, key) {
    return nativelyDisabled(
      api.input.connectItem(part, key),
      api.field.api.isNativelyDisabled(),
    );
  },
  // The agent bridge's date input (agent bridge spec, Components).
  agent: {
    kind: 'date-input',
    state: { value: (state) => state.value },
    actions: {
      setValue: { args: ['text'], run: (api, [value]) => api.setValue(value) },
      clear: { run: (api) => api.setValue(null, 'clear') },
    },
  },
});
