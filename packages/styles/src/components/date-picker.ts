import type { Styles } from '@tenphi/tasty';

import { partToggleStyles } from '../shared/close';
import { fieldStackStyles } from '../shared/field';
import { boxButtonStyles } from '../shared/input';
import { chevronStyles } from '../shared/marks';
import { popupStyles } from '../shared/popup';
import { calendarStyles } from './calendar';
import { dateFieldStyles } from './date-field';
import { selectStyles } from './select';
import { textFieldStyles } from './text-field';

/** A part's styles as another component has them. */
const part = (styles: Styles, name: string) => styles[name] as Styles;

/** A date's segments, one of a range's two or the only one. */
const dateStyles = {
  display: 'flex',
  alignItems: 'center',
  // Left to right in a right-to-left page (UniAria's `dir`), the segments
  // still sit at the page's start.
  justifyContent: { '': 'start', ':dir(rtl) & @own([dir="ltr"])': 'end' },
} satisfies Styles;

/**
 * DatePicker: DateField's box with Combobox's quiet button at its end, and
 * the pickers' popup (`../shared/popup.ts`) with Calendar inside, each part
 * as that component has it. The segments keep the page's start while the
 * button keeps its end, so the start input takes the room between them.
 * In a range that is the end input, and what stands between the two dates is
 * the page's own, in the box's text color. The clear button is TextField's,
 * and a preset is a ToggleButton.
 *
 * The calendar is as wide as its content, so the popup is too, unless the
 * box is wider: the calendar then sits in its middle. It scrolls where the
 * page leaves it less room than a month needs.
 *
 * Typed `Styles`, not inferred, as Calendar's are.
 */
export const datePickerStyles: Styles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared field column, the same as Field's
  ...fieldStackStyles,

  Wrapper: {
    // eslint-disable-next-line tasty/no-style-spread -- DateField's box
    ...part(dateFieldStyles, 'Wrapper'),
    justifyContent: 'start',
    gap: '.5x',
  },
  StartInput: {
    // eslint-disable-next-line tasty/no-style-spread -- both dates of a range
    ...dateStyles,
    flexGrow: { '': 1, range: 0 },
  },
  EndInput: {
    // eslint-disable-next-line tasty/no-style-spread -- both dates of a range
    ...dateStyles,
    display: { '': false, '!@own([hidden])': 'flex' },
    flexGrow: 1,
  },
  Segment: {
    // eslint-disable-next-line tasty/no-style-spread -- DateField's segment
    ...part(dateFieldStyles, 'Segment'),
  },
  Separator: {
    // eslint-disable-next-line tasty/no-style-spread -- DateField's separator
    ...part(dateFieldStyles, 'Separator'),
  },
  Clear: {
    // eslint-disable-next-line tasty/no-style-spread -- TextField's clear button
    ...textFieldStyles.Clear,
  },
  Trigger: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared button in the box
    ...boxButtonStyles,
    // Pressed while the calendar is open, as Combobox's.
    fill: {
      '': '#clear',
      '@own(hovered)': '#uni-surface-hover',
      '@own(hovered) & readonly': '#uni-surface-pressed',
      '@own(pressed) | open': '#uni-surface-pressed',
      '@own(disabled)': '#clear',
      '@uni-forced-colors': 'ButtonFace',
    },
    // A tab stop of its own, unlike Combobox's: its ring inside the box's.
    outline: {
      '': '0 #clear',
      '@own(focus-visible)': '1ow #uni-accent-outline / (-1ow)',
      '@own(focus-visible) & @uni-forced-colors': '1ow Highlight / (-1ow)',
    },

    '&::before': {
      // eslint-disable-next-line tasty/no-style-spread -- the shared chevron
      ...chevronStyles,
    },
  },

  Popover: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared popup
    ...popupStyles.Popover,
    alignItems: 'center',
    blockSize: 'max ($available-height, 100dvh)',
  },
  Arrow: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared arrow
    ...popupStyles.Arrow,
  },
  Close: {
    // eslint-disable-next-line tasty/no-style-spread -- Select's, hidden until it has focus
    ...selectStyles.Close,
    alignSelf: 'stretch',
  },
  Preset: {
    // eslint-disable-next-line tasty/no-style-spread -- ToggleButton's look, on the part's own state
    ...partToggleStyles,
  },

  Calendar: {
    display: 'grid',
    boxSizing: 'border-box',
    gap: '.5x',
    gridColumns: {
      '': 'auto minmax(0, 1fr) auto',
      '@own(:has(MonthSelect)) & @own(:has(YearSelect))':
        'auto minmax(0, 1fr) minmax(0, 1fr) auto',
    },
    alignItems: 'center',
    inlineSize: 'max-content max 100%',
    // Room for the ring of a day at the edge, which scrolling cuts off.
    padding: '.5x',
    overflow: 'auto',
  },
  ...Object.fromEntries(
    [
      'Previous',
      'Next',
      'Heading',
      'GridHeading',
      'MonthSelect',
      'YearSelect',
      'Grid',
      'Weekday',
      'Day',
      'DayNumber',
    ].map((name) => [name, part(calendarStyles, name)]),
  ),
};
