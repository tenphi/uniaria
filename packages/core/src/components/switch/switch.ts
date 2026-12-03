/**
 * Switch, from the approved spec (`./spec.md`): Checkbox's core on a native
 * `<input type="checkbox" role="switch">`, without the indeterminate state
 * or a group. Exported as `toggleSwitch`, since `switch` is a reserved word.
 */

import { changeOf } from '../../dom';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { connectToggle, createToggle, toggleState } from '../checkbox/toggle';
import { formFieldProps } from '../field/binding';
import { formLink } from '../form/link';
import type { Name } from '../form/values';
import { tooltipLink } from '../tooltip/link';

export const toggleSwitch = defineBehavior({
  name: 'switch',
  parts: [
    'root',
    'wrapper',
    'input',
    'indicator',
    'label',
    'description',
    'error',
    'errorText',
  ],
  links: [tooltipLink, formLink],
  props: {
    // The element adopts the input's checked state: the markup's `checked`,
    // or a click before upgrade.
    isSelected: bindable(false, {
      adopt: { part: 'input', property: 'checked' },
    }),
    isDisabled: prop(false),
    // As Radio's: `aria-disabled` instead of `disabled`, so a tooltip can
    // explain it (Tooltip spec, Resolved questions 12).
    isFocusableWhenDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    isRequired: prop(false),
    // Unset, a field in a form shows the form's state.
    isInvalid: prop<boolean | undefined>(undefined, { type: 'boolean' }),
    // Field's `controlId`: the input's id where it has none of its own.
    inputId: prop<string | undefined>(undefined, {
      attribute: false,
      idOf: 'input',
    }),
    // The element reads the label's tag instead of taking an attribute.
    labelElementType: prop('label', {
      attribute: false,
      adopt: { part: 'label', tag: true },
    }),
    labelledBy: prop<string | undefined>(undefined, { type: 'string' }),
    describedBy: prop<string | undefined>(undefined, { type: 'string' }),
    ...formFieldProps,
    // The element reads the name from the input's (Form spec).
    name: prop<Name | undefined>(undefined, {
      type: 'string',
      adopt: { part: 'input', attribute: 'name' },
    }),
  },
  events: {
    focusChange: event<boolean>(),
  },
  setup(ctx) {
    return createToggle(ctx);
  },
  expose({ api }) {
    return toggleState(api);
  },
  connect({ api }) {
    return connectToggle(api, { input: { role: 'switch' } });
  },
  // The agent bridge's switch (agent bridge spec, Components): set through
  // `select()`, as a person's toggle is.
  agent: {
    kind: 'switch',
    state: { checked: (state) => state.isSelected },
    actions: {
      setChecked: {
        args: ['boolean'],
        run: (api, [isOn]) => api.select(isOn as boolean, changeOf('action')),
      },
    },
  },
});
