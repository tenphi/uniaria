/**
 * TimeField, from the approved DateField spec (`../date-field/spec.md`) and
 * the Dates spec (`../dates.md`): Field and TimeInput composed, for a time
 * of day. `../date-field/segment-field.ts` has what it shares with
 * DateField.
 */

import { defineBehavior } from '../../runtime';
import {
  connectField,
  connectFieldSegment,
  fieldParts,
  fieldProps,
  setupField,
} from '../date-field/segment-field';
import { formLink } from '../form/link';
import { passProps } from '../pass-props';
import { timeInput, timeProps } from '../time-input/time-input';

export const timeField = defineBehavior({
  name: 'time-field',
  parts: fieldParts,
  itemParts: ['segment', 'separator'],
  links: [formLink],
  props: { ...fieldProps, ...timeProps },
  setup: (ctx) =>
    setupField(ctx, { badInput: 'Enter a valid time' }, (own) =>
      ctx.use(timeInput, passProps(ctx.props, ['granularity'], own), {
        parts: { root: 'wrapper' },
      }),
    ),
  expose: ({ api }) => api.input.state(),
  connect: ({ api }) => connectField(api),
  connectItem: ({ api }, part, key) => connectFieldSegment(api, part, key),
  // The agent bridge's time input (agent bridge spec, Components).
  agent: {
    kind: 'time-input',
    state: { value: (state) => state.value },
    actions: {
      setValue: { args: ['text'], run: (api, [value]) => api.setValue(value) },
      clear: { run: (api) => api.setValue(null, 'clear') },
    },
  },
});
