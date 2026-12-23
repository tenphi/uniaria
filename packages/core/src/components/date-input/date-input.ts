/**
 * DateInput, from the DateField spec (`../date-field/spec.md`): a date typed
 * in segments, with a time when `granularity` asks for one, without a label
 * or a form value. DateField is Field around it, and DatePicker composes it
 * too. `./control.ts` has the behavior and `./date-model.ts` the dates.
 */

import { isUnavailable } from '../../collections/dates';
import type { UnavailableDates } from '../../collections/dates';
import { defineBehavior, prop } from '../../runtime';
import {
  connectSegment,
  connectSegments,
  controlProps,
  exposeSegments,
  setupSegments,
} from './control';
import { dateModel } from './date-model';
import type { Granularity } from './segments';

/** What only a date has. */
export const dateProps = {
  granularity: prop<Granularity>('day'),
  unavailableDates: prop<UnavailableDates | undefined>(undefined, {
    type: 'json',
  }),
};

export const dateInput = defineBehavior({
  name: 'date-input',
  parts: ['root'],
  itemParts: ['segment', 'separator'],
  props: { ...controlProps, ...dateProps },
  setup: (ctx) =>
    setupSegments(ctx, {
      name: 'date-input',
      model: dateModel,
      // The day counts, whatever its time.
      isUnavailable: (value) =>
        isUnavailable(value.slice(0, 10), ctx.props.unavailableDates()),
    }),
  expose: ({ props, api }) => exposeSegments(props, api),
  connect: ({ props, api }) => connectSegments(props, api),
  connectItem: (view, part, key) => connectSegment(view, part, key),
  // On its own; in a field, the field's entry lists it.
  agent: {
    kind: 'date-input',
    state: { value: (state) => state.value },
    actions: {
      setValue: { args: ['text'], run: (api, [value]) => api.setValue(value) },
      clear: { run: (api) => api.setValue(null, 'clear') },
    },
  },
});
