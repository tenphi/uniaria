/**
 * TimeInput, from the DateField spec (`../date-field/spec.md`): a time of
 * day typed in segments, without a label or a form value. TimeField is Field
 * around it. `../date-input/control.ts` has the behavior and
 * `./time-model.ts` the time: nothing of a date is loaded.
 */

import { defineBehavior, prop } from '../../runtime';
import {
  connectSegment,
  connectSegments,
  controlProps,
  exposeSegments,
  setupSegments,
} from '../date-input/control';
import { timeModel } from './time-model';

/** What a time has of its own. */
export const timeProps = {
  granularity: prop<'minute' | 'second'>('minute'),
};

export const timeInput = defineBehavior({
  name: 'time-input',
  parts: ['root'],
  itemParts: ['segment', 'separator'],
  props: { ...controlProps, ...timeProps },
  setup: (ctx) => setupSegments(ctx, { name: 'time-input', model: timeModel }),
  expose: ({ props, api }) => exposeSegments(props, api),
  connect: ({ props, api }) => connectSegments(props, api),
  connectItem: (view, part, key) => connectSegment(view, part, key),
  // On its own; in a field, the field's entry lists it.
  agent: {
    kind: 'time-input',
    state: { value: (state) => state.value },
    actions: {
      setValue: { args: ['text'], run: (api, [value]) => api.setValue(value) },
      clear: { run: (api) => api.setValue(null, 'clear') },
    },
  },
});
