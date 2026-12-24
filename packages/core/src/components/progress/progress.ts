/**
 * Progress, from the approved spec (`./spec.md`): how far a task has come, as
 * a `progressbar`. `null` is an unknown amount, which has no `aria-valuenow`
 * and no `--progress-value`. It announces nothing: the app knows what ended
 * and whether it worked. What it shares with Meter is in `./gauge.ts`.
 */

import { bindable, defineBehavior, prop } from '../../runtime';
import type { GaugeText } from './gauge';
import { GAUGE_PARTS, connectGauge, createGauge, gaugeProps } from './gauge';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

export const progress = defineBehavior({
  name: 'progress',
  parts: GAUGE_PARTS,
  props: {
    value: bindable<number | null>(null, { type: 'number' }),
    getValueText: prop<GaugeText<number | null> | undefined>(undefined, {
      attribute: false,
    }),
    ...gaugeProps,
  },
  setup(ctx) {
    return createGauge(ctx, {
      value: ctx.props.value,
      getValueText: ctx.props.getValueText,
      hasUnknown: true,
    });
  },
  actions: ['setValue'],
  expose({ api }) {
    return {
      value: api.value(),
      percent: api.percent(),
      valueText: api.valueText(),
      isIndeterminate: api.value() === null,
      isComplete: api.isComplete(),
    };
  },
  connect({ api, ids }) {
    return connectGauge(api, {
      role: 'progressbar',
      variable: '--progress-value',
      labelId: ids.label,
      state: {
        'data-indeterminate': flag(api.value() === null),
        'data-complete': flag(api.isComplete()),
      },
    });
  },
  // Read only: an agent reads how far it is, and only the app knows it.
  agent: {
    kind: 'progress',
    state: {
      value: (state) => state.value,
      min: (_state, api) => api.min(),
      max: (_state, api) => api.max(),
      text: (state) => state.valueText,
    },
  },
});
