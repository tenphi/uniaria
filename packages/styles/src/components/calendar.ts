import type { Styles } from '@tenphi/tasty';

import { fieldStackStyles } from '../shared/field';
import { controlBoxStyles } from '../shared/input';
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

/** The month and the year: a field's box around a native select. */
const selectStyles: Styles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared field box
  ...controlBoxStyles,
  margin: 0,
  padding: '0 .5x',
  // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets: the type follows the page
  fontFamily: 'inherit',
  // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
  fontSize: '$uni-font-size',
  lineHeight: '$uni-line-height',
  // eslint-disable-next-line tasty/prefer-shorthand-property -- only the minimum: a long month's name shrinks with the grid
  minInlineSize: 0,
};

/** A month's name: the heading's, and each grid's own. */
const headingStyles: Styles = {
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
};

/** A day no one can pick now: outside the limits, or unavailable. */
const DAY_OFF = '@own(disabled) | @own(unavailable)';

/** A picked day with a square of its own: every one but a range's inside. */
const PICKED =
  '@own(selected) & (!@own(in-range) | @own(range-start) | @own(range-end))';

/**
 * Calendar, after UI Kit's: Previous, the month and Next in a row over the
 * grid, a control-height square for each day, 2 pixels apart. The size
 * comes from the content, so the seven columns never stretch.
 *
 * The look is on the day's number, and the cell only makes room for it: a
 * range fills the cells as a band behind the squares that mark its ends, and
 * so does its preview, whose other end has no square yet. A day is
 * lighter hovered and darker pressed, today is bold in the accent's text,
 * and a picked day takes the accent fill. An unavailable day is struck
 * through, so it differs from one outside the limits by more than a color,
 * and the days of the months around are soft. The ring is around the square.
 *
 * Under forced colors the system paints every fill as the canvas, so a
 * picked day takes its highlight, as a native calendar does, and a preview
 * an outline.
 *
 * The month and year selects take the heading's place, side by side.
 *
 * Typed `Styles`, not inferred: a part button's states are built.
 */
export const calendarStyles: Styles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared field column
  ...fieldStackStyles,
  gridColumns: {
    '': 'auto minmax(0, 1fr) auto',
    ':has(MonthSelect) & :has(YearSelect)':
      'auto minmax(0, 1fr) minmax(0, 1fr) auto',
  },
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
    // eslint-disable-next-line tasty/no-style-spread -- the shared month's name
    ...headingStyles,
  },
  GridHeading: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared month's name
    ...headingStyles,
    gridColumn: '1 / -1',
  },
  MonthSelect: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared select
    ...selectStyles,
  },
  YearSelect: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared select
    ...selectStyles,
  },

  Grid: {
    gridColumn: '1 / -1',
    // Not collapsed, where the band's round ends aren't defined.
    borderCollapse: 'separate',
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
    fill: {
      '': '#clear',
      '@own(in-range)': '#uni-accent-surface-pressed',
      '@own(in-range) & disabled': '#uni-disabled-surface',
      '@uni-forced-colors': 'Canvas',
    },
    borderStartStartRadius: { '': '0', '@own(range-start)': '1r' },
    borderEndStartRadius: { '': '0', '@own(range-start)': '1r' },
    borderStartEndRadius: { '': '0', '@own(range-end)': '1r' },
    borderEndEndRadius: { '': '0', '@own(range-end)': '1r' },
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
      '@own(in-range) & @own(hovered)': '#uni-accent-surface',
      '@own(in-range) & @own(pressed)': '#uni-accent-surface-hover',
      [PICKED]: '#uni-accent-fill',
      [`${PICKED} & @own(hovered)`]: '#uni-accent-fill-hover',
      [`${PICKED} & @own(pressed)`]: '#uni-accent-fill-pressed',
      [`${PICKED} & (${DAY_OFF})`]: '#uni-disabled-fill',
      '@own(selected) & @uni-forced-colors': 'Highlight',
      [`@own(selected) & (${DAY_OFF}) & @uni-forced-colors`]: 'GrayText',
    },
    color: {
      '': '#uni-text',
      '@own(adjacent)': '#uni-text-soft',
      '@own(adjacent) & @own(in-range)': '#uni-text',
      '@own(today)': '#uni-accent-text',
      [DAY_OFF]: '#uni-disabled-text',
      [PICKED]: '#uni-accent-fill-text',
      [`${PICKED} & (${DAY_OFF})`]: '#uni-disabled-fill-text',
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
      '@own(in-range) & !@own(selected) & @uni-forced-colors':
        '1bw Highlight / -1bw',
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
