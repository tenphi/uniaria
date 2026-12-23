import type { Styles } from '@tenphi/tasty';

import { fieldStackStyles } from '../shared/field';
import { smallTextStyles } from '../shared/item';
import { partButtonStyles } from '../shared/close';

/** Previous and Next: quiet buttons, at the ends of the heading's row. */
const pagerStyles: Styles = {
  // eslint-disable-next-line tasty/no-style-spread -- Button's look, on the part's own state
  ...partButtonStyles,
  padding: 0,
  fill: {
    '': '#clear',
    '@own(hovered)': '#uni-surface-hover',
    '@own(pressed)': '#uni-surface-pressed',
    '@own(disabled)': '#clear',
    '@uni-forced-colors': 'ButtonFace',
  },
  border: {
    '': '1bw #clear',
    '@uni-forced-colors': '1bw ButtonText',
    '(@uni-forced-colors & @own(disabled))': '1bw GrayText',
  },
};

/** A day no one can pick now: outside the limits, or unavailable. */
const DAY_OFF = '@own(disabled) | @own(unavailable)';

/**
 * Calendar, after UI Kit's: Previous, the month and Next in a row over the
 * grid, a control-height square for each day, 2 pixels apart. The size
 * comes from the content, so the seven columns never stretch.
 *
 * The look is on the day's number, and the cell only makes room for it: a
 * range will fill the cell behind the squares that mark its ends. A day is
 * lighter hovered and darker pressed, today is bold in the accent's text,
 * and a picked day takes the accent fill. An unavailable day is struck
 * through, so it differs from one outside the limits by more than a color,
 * and the days of the months around are soft. The ring is around the square.
 *
 * Under forced colors the system paints every fill as the canvas, so a
 * picked day takes its highlight, as a native calendar does.
 *
 * Typed `Styles`, not inferred: a part button's states are built.
 */
export const calendarStyles: Styles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared field column
  ...fieldStackStyles,
  gridColumns: 'auto minmax(0, 1fr) auto',
  alignItems: 'center',
  inlineSize: 'max-content',

  Label: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared field text
    ...fieldStackStyles.Label,
    gridColumn: '1 / -1',
  },
  Description: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared field text
    ...fieldStackStyles.Description,
    gridColumn: '1 / -1',
    // The text wraps in the grid's width instead of widening it.
    inlineSize: '0 100%',
  },
  Error: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared field text
    ...fieldStackStyles.Error,
    gridColumn: '1 / -1',
    inlineSize: '0 100%',
  },

  Previous: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared pager
    ...pagerStyles,
  },
  Next: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared pager
    ...pagerStyles,
  },
  Heading: {
    margin: 0,
    textAlign: 'center',
    color: {
      '': '#uni-text',
      disabled: '#uni-disabled-text',
      '@uni-forced-colors': 'CanvasText',
      '(@uni-forced-colors & disabled)': 'GrayText',
    },
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontSize: '$uni-font-size',
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontWeight: '600',
    lineHeight: '$uni-line-height',
  },

  Grid: {
    gridColumn: '1 / -1',
    borderCollapse: 'collapse',
    borderSpacing: 0,
  },
  Weekday: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared small text
    ...smallTextStyles,
    padding: '.5x 0',
    textAlign: 'center',
  },
  Day: {
    padding: '1bw',
    outline: '0 #clear',
    cursor: {
      '': 'pointer',
      [`@own(empty) | ${DAY_OFF} | readonly`]: 'default',
    },
  },
  DayNumber: {
    display: 'grid',
    placeItems: 'center',
    boxSizing: 'border-box',
    // eslint-disable-next-line tasty/consistent-token-usage -- WCAG 2.5.8 counts CSS pixels, whatever the root font size
    inlineSize: 'min max(24px, $uni-control-height)',
    // eslint-disable-next-line tasty/consistent-token-usage -- as above
    blockSize: 'min max(24px, $uni-control-height)',
    radius: '1r',
    fill: {
      '': '#clear',
      '@own(hovered)': '#uni-surface-hover',
      '@own(pressed)': '#uni-surface-pressed',
      '@own(selected)': '#uni-accent-fill',
      '@own(selected) & @own(hovered)': '#uni-accent-fill-hover',
      '@own(selected) & @own(pressed)': '#uni-accent-fill-pressed',
      [`@own(selected) & (${DAY_OFF})`]: '#uni-disabled-fill',
      '@own(selected) & @uni-forced-colors': 'Highlight',
      [`@own(selected) & (${DAY_OFF}) & @uni-forced-colors`]: 'GrayText',
    },
    color: {
      '': '#uni-text',
      '@own(adjacent)': '#uni-text-soft',
      '@own(today)': '#uni-accent-text',
      [DAY_OFF]: '#uni-disabled-text',
      '@own(selected)': '#uni-accent-fill-text',
      [`@own(selected) & (${DAY_OFF})`]: '#uni-disabled-fill-text',
      '@uni-forced-colors': 'CanvasText',
      [`(@uni-forced-colors & (${DAY_OFF}))`]: 'GrayText',
      '@own(selected) & @uni-forced-colors': 'HighlightText',
      [`@own(selected) & (${DAY_OFF}) & @uni-forced-colors`]: 'Canvas',
    },
    forcedColorAdjust: {
      '': 'auto',
      '@own(selected) & @uni-forced-colors': 'none',
    },
    outline: {
      '': '0 #clear / 1bw',
      '@own(focus-visible)': '1ow #uni-accent-outline / 1bw',
      '@own(focus-visible) & @uni-forced-colors': '1ow Highlight / 1bw',
    },
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontSize: '$uni-font-size',
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontWeight: { '': '400', '@own(today)': '700' },
    lineHeight: '$uni-line-height',
    fontVariantNumeric: 'tabular-nums',
    textDecoration: { '': 'none', '@own(unavailable)': 'line-through' },
    transition: {
      '': 'fill $uni-transition, color $uni-transition',
      '@uni-reduced-motion': false,
    },
  },
};
