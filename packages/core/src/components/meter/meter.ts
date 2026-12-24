/**
 * Meter, from the approved Progress and Meter spec (`../progress/spec.md`): a
 * measurement in a known range, as a `meter`. It always has a value, its
 * minimum without one, so it is never unknown and never complete. What it
 * shares with Progress is in `../progress/gauge.ts`.
 */

import { bindable, defineBehavior, prop } from '../../runtime';
import type { GaugeText } from '../progress/gauge';
import {
  GAUGE_PARTS,
  connectGauge,
  createGauge,
  gaugeProps,
} from '../progress/gauge';

export const meter = defineBehavior({
  name: 'meter',
  parts: GAUGE_PARTS,
  props: {
    // Unset, the minimum.
    value: bindable<number | undefined>(undefined, { type: 'number' }),
    getValueText: prop<GaugeText<number> | undefined>(undefined, {
      attribute: false,
    }),
    ...gaugeProps,
  },
  setup(ctx) {
    return createGauge(ctx, {
      value: ctx.props.value,
      getValueText: ctx.props.getValueText,
      hasUnknown: false,
    });
  },
  actions: ['setValue'],
  expose({ api }) {
    return {
      value: api.value()!,
      percent: api.percent()!,
      valueText: api.valueText(),
    };
  },
  connect({ api, ids }) {
    return connectGauge(api, {
      role: 'meter',
      variable: '--meter-value',
      labelId: ids.label,
    });
  },
  // Read only, as Progress.
  agent: {
    kind: 'meter',
    state: {
      value: (state) => state.value,
      min: (_state, api) => api.min(),
      max: (_state, api) => api.max(),
      text: (state) => state.valueText,
    },
  },
});
