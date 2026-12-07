import { describe, expect, it } from 'vitest';

import { createInstance, defineBehavior, prop } from '../../runtime';
import { labelControl, labellingProps, validityProps } from './labelling';

/** A field on an input, with a group's disabled state and extra ids. */
const probe = defineBehavior({
  name: 'probe',
  parts: ['root', 'label', 'input', 'description', 'error', 'errorText'],
  props: {
    isDisabled: prop(false),
    isGroupDisabled: prop<boolean | undefined>(undefined, { type: 'boolean' }),
    extraId: prop<string | undefined>(undefined, { type: 'string' }),
    inputId: prop<string | undefined>(undefined, { attribute: false }),
    hasValidityAttributes: prop(true),
    ...validityProps,
    ...labellingProps('label'),
  },
  setup(ctx) {
    const { props } = ctx;
    const labelling = labelControl(ctx, {
      control: 'input',
      controlId: props.inputId,
      isDisabled: () => props.isGroupDisabled() ?? props.isDisabled(),
      labelledBy: () => [props.extraId(), undefined],
      describedBy: () => ['', props.extraId()],
      hasValidityAttributes: props.hasValidityAttributes(),
    });
    return { labelling };
  },
  expose: ({ api }) => api.labelling.state(),
  connect({ api }) {
    const { control, ...parts } = api.labelling.connect();
    return { ...parts, input: control };
  },
});

describe('labelControl', () => {
  it("puts the consumer's ids first, then the field's, and drops empty ones", () => {
    const field = createInstance(probe, {
      props: { labelledBy: 'title', describedBy: 'hint', extraId: 'tip' },
    });
    const { input } = field.connect();
    expect(input.attrs['aria-labelledby']).toBe('title tip');
    expect(input.attrs['aria-describedby']).toBe('hint tip');
    const bare = createInstance(probe, { props: {} });
    expect(bare.connect().input.attrs['aria-labelledby']).toBeUndefined();
    expect(bare.connect().input.attrs['aria-describedby']).toBeUndefined();
  });

  it("reads the field's own states, and an option replaces one", () => {
    const field = createInstance(probe, {
      props: {
        isRequired: true,
        isInvalid: true,
        isDisabled: true,
        isGroupDisabled: false,
        inputId: 'email',
        labelElementType: 'span',
      },
    });
    const { input, label } = field.connect();
    expect(input.attrs.id).toBe('email');
    expect(input.attrs['aria-required']).toBe('true');
    expect(input.attrs['aria-invalid']).toBe('true');
    expect(input.attrs['data-disabled']).toBeUndefined();
    expect(field.getState().isDisabled).toBe(false);
    // A `span` label takes no `for`.
    expect(label.attrs.for).toBeUndefined();
  });

  it('leaves aria-invalid and aria-required out on a control whose role takes neither', () => {
    const field = createInstance(probe, {
      props: {
        isRequired: true,
        isInvalid: true,
        hasValidityAttributes: false,
      },
    });
    const { input, error, root } = field.connect();
    expect(input.attrs).not.toHaveProperty('aria-invalid');
    expect(input.attrs).not.toHaveProperty('aria-required');
    // The error is still shown, and the state attributes stay.
    expect(error.attrs.hidden).toBeUndefined();
    expect(input.attrs['data-invalid']).toBe('');
    expect(input.attrs['data-required']).toBe('');
    expect(root.attrs['data-invalid']).toBe('');
    expect(field.getState()).toMatchObject({
      isInvalid: true,
      isErrorShown: true,
    });
  });

  it('shares its props: the label tag is read from markup, not an attribute', () => {
    const props = labellingProps('span');
    expect(props.labelElementType.defaultValue).toBe('span');
    expect(props.labelElementType.options).toMatchObject({
      attribute: false,
      adopt: { part: 'label', tag: true },
    });
    expect(validityProps.isInvalid.defaultValue).toBeUndefined();
  });
});
