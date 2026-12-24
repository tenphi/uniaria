import type { Styles } from '@tenphi/tasty';

import { gaugeFillStyles, gaugeStyles } from '../shared/gauge';

/**
 * Progress: the fill is as wide as `--progress-value`. While the amount is
 * unknown it covers the whole track in stripes, which no color has to tell
 * from a complete one, and stands still, since the default styles have no
 * animations (spec: Web platform baseline).
 */
export const progressStyles = {
  // eslint-disable-next-line tasty/no-style-spread -- Progress's and Meter's look
  ...gaugeStyles,

  Fill: {
    // eslint-disable-next-line tasty/no-style-spread -- Progress's and Meter's look
    ...gaugeFillStyles,
    inlineSize: { '': '$progress-value', indeterminate: '100%' },
    fill: {
      '': '#uni-accent-fill',
      indeterminate: '#clear',
      '@uni-forced-colors': 'Highlight',
      '(@uni-forced-colors & indeterminate)': '#clear',
    },
    image: {
      '': 'none',
      indeterminate:
        'repeating-linear-gradient(135deg, #uni-accent-fill 0 1x, #clear 1x 2x)',
      '(@uni-forced-colors & indeterminate)':
        'repeating-linear-gradient(135deg, Highlight 0 1x, #clear 1x 2x)',
    },
  },
} satisfies Styles;
