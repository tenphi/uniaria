/**
 * DateField, from the approved spec (`./spec.md`) and the Dates spec
 * (`../dates.md`): Field and DateInput composed, for a date, or a date with
 * a time. `./segment-field.ts` has what it shares with TimeField.
 */

import { defineBehavior } from '../../runtime';
import { dateInput, dateProps } from '../date-input/date-input';
import { formLink } from '../form/link';
import { passProps } from '../pass-props';
import {
  connectField,
  connectFieldSegment,
  fieldParts,
  fieldProps,
  setupField,
} from './segment-field';

export const dateField = defineBehavior({
  name: 'date-field',
  parts: fieldParts,
  itemParts: ['segment', 'separator'],
  links: [formLink],
  props: { ...fieldProps, ...dateProps },
  setup: (ctx) =>
    setupField(
      ctx,
      {
        badInput: 'Enter a valid date',
        unavailable: "This date isn't available",
      },
      (own) =>
        ctx.use(
          dateInput,
          passProps(ctx.props, ['granularity', 'unavailableDates'], own),
          { parts: { root: 'wrapper' } },
        ),
    ),
  expose: ({ api }) => api.input.state(),
  connect: ({ api }) => connectField(api),
  connectItem: ({ api }, part, key) => connectFieldSegment(api, part, key),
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
