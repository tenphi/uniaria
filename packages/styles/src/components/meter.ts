import type { Styles } from '@tenphi/tasty';

import { gaugeFillStyles, gaugeStyles } from '../shared/gauge';

/** Meter: the fill is as wide as `--meter-value`. */
export const meterStyles = {
  // eslint-disable-next-line tasty/no-style-spread -- Progress's and Meter's look
  ...gaugeStyles,

  Fill: {
    // eslint-disable-next-line tasty/no-style-spread -- Progress's and Meter's look
    ...gaugeFillStyles,
    inlineSize: '$meter-value',
  },
} satisfies Styles;
