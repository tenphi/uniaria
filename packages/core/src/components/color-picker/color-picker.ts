/**
 * ColorPicker, from the approved spec (`./spec.md`): it holds a color for the
 * area, the sliders and the fields inside, which find it through
 * `colorPickerLink`, and submits it. Field gives it a label, a description, an
 * error and its form.
 *
 * It writes the color to CSS variables on its root, so a drag renders nothing.
 * The trigger with its popover, the eye dropper and `clear` come next: until
 * then every picker is inline.
 */

import {
  changeOf,
  createFocusWithin,
  elementEffect,
  partElement,
} from '../../dom';
import type { DomPartProps } from '../../dom';
import { focusableWalker } from '../../dom/focusable';
import { followForm } from '../../dom/control-form';
import type { PartProps } from '../../runtime';
import { defineBehavior, prop } from '../../runtime';
import { formFieldProps, readFormProps } from '../field/binding';
import {
  labelControl,
  labellingProps,
  validityProps,
} from '../field/labelling';
import { formLink } from '../form/link';
import type { Name } from '../form/values';
import { cssColor } from './channels';
import { colorEvents, colorProps, createColorHolder } from './holder';
import { colorPickerLink } from './link';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

export const colorPicker = defineBehavior({
  name: 'color-picker',
  parts: ['root', 'label', 'hiddenInput', 'description', 'error', 'errorText'],
  links: [formLink],
  provides: [colorPickerLink],
  props: {
    ...colorProps,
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
  events: colorEvents,
  setup(ctx) {
    const { props } = ctx;
    const labelling = labelControl(ctx, {
      control: 'root',
      // A group takes neither `aria-invalid` nor `aria-required`.
      hasValidityAttributes: false,
    });
    const field = labelling.api;
    const { isDisabled, isReadOnly } = field;
    /** Before the event, so a listener's `FormData` has the new color. */
    const writeHidden = (text: string | null) => {
      const hidden = partElement(ctx, 'hiddenInput') as HTMLInputElement | null;
      if (hidden) hidden.value = text ?? '';
    };
    const holder = createColorHolder(ctx, {
      isDisabled,
      isReadOnly,
      onAsk: writeHidden,
    });

    const focusWithin = createFocusWithin(ctx, { part: 'root' });
    ctx.watch(focusWithin.isFocusWithin, (isFocusWithin) => {
      if (!isFocusWithin) holder.leave();
    });
    /** The first control inside. */
    const focusTarget = () => {
      const root = partElement(ctx, 'root');
      return (
        root &&
        (focusableWalker(root, {
          isTabbable: true,
        }).nextNode() as HTMLElement | null)
      );
    };

    field.bindValue<string | null>({
      value: props.value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      toField: (value) => (typeof value === 'string' ? value : null),
      kind: 'text',
      defaultTrigger: 'blur',
      isFocusWithin: focusWithin.isFocusWithin,
      holdsFocus: focusWithin.holdsFocus,
      focusTarget,
      submitControls: () => {
        const hidden = partElement(ctx, 'hiddenInput');
        return hidden ? [hidden] : [];
      },
      isControlSubmitted: false,
    });

    let first: { readonly value: string | null } | undefined;
    elementEffect(
      ctx,
      () => partElement(ctx, 'hiddenInput') ?? partElement(ctx, 'root'),
      (element) => {
        const initial = (first ??= { value: props.value.get() }).value;
        // Without a hidden input it is no control: the form around it.
        return followForm(
          element,
          {
            reset(event) {
              ctx.batch(() => {
                props.value.reset({
                  change: changeOf('reset', event),
                  fallback: initial,
                  beforeReport: writeHidden,
                });
              });
            },
          },
          'form' in element ? undefined : () => [],
        );
      },
    );

    return {
      // The link's: what the pieces inside read and call.
      ...holder,
      field: labelling,
      focusWithin,
      labelHandlers: {
        click: () => {
          if (!isDisabled()) focusTarget()?.focus();
        },
      },
      clear: () => holder.setValue(null, { reason: 'action' }),
    };
  },
  actions: ['clear'],
  expose({ props, api }) {
    const field = api.field.api;
    return {
      value: api.value(),
      isEmpty: api.view().color === null,
      isDisabled: field.isDisabled(),
      isReadOnly: field.isReadOnly(),
      isRequired: props.isRequired(),
      isInvalid: field.isInvalid(),
      isErrorShown: field.isErrorShown(),
    };
  },
  connect({ api }) {
    const field = api.field.api;
    const { root, control, ...parts } = api.field.connect();
    const { color } = api.view();
    const state = {
      ...root.attrs,
      'data-readonly': flag(field.isReadOnly()),
      'data-empty': flag(color === null),
      'data-focus-within': flag(api.focusWithin.isFocusWithin()),
      'data-focus-visible': flag(api.focusWithin.isFocusVisible()),
    };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    const css = (alpha: number) =>
      color ? cssColor({ ...color, alpha }, api.gamut()) : undefined;
    return {
      root: {
        attrs: { ...control.attrs, role: 'group', ...state },
        style: {
          '--color-value': css(api.hasAlpha() ? (color?.alpha ?? 1) : 1),
          '--color-opaque': css(1),
        },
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
        properties: { value: api.value() ?? '' },
      },
      description: withState(parts.description),
      error: withState(parts.error),
      errorText: withState(parts.errorText),
    };
  },
  // The agent bridge's (agent bridge spec, Components).
  agent: {
    kind: 'color-picker',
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
