import type { Styles } from '@tenphi/tasty';

import { partButtonStyles } from '../shared/close';
import { colorSurface } from '../shared/color';
import { fieldStackStyles } from '../shared/field';
import { popupStyles } from '../shared/popup';
import { selectStyles } from './select';

/**
 * ColorPicker: a field's column. The trigger is a Button with a swatch of the
 * color before what it shows, and the popup is the pickers' (`../shared/popup.ts`),
 * 256 pixels wide, with its pieces in a column. Inline the pieces stand in the
 * field's own column.
 *
 * Typed `Styles`, not inferred, as DatePicker's are.
 */
export const colorPickerStyles: Styles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared field column, the same as Field's
  ...fieldStackStyles,
  // Inline, the pieces stand further apart than a label and its trigger.
  gap: { '': '1.5x', ':has(Trigger)': '.5x' },

  Trigger: {
    // eslint-disable-next-line tasty/no-style-spread -- Button's look, on the part's own state
    ...partButtonStyles,
    justifySelf: 'start',
    border: {
      // eslint-disable-next-line tasty/no-style-spread -- Button's, and a field's while invalid
      ...(partButtonStyles.border as Record<string, string>),
      'invalid & !disabled & !@uni-forced-colors': '1bw #uni-danger-border',
    },

    // Without a color, only its edge.
    '&::before': {
      // eslint-disable-next-line tasty/no-style-spread -- the shared color surface
      ...colorSurface('linear-gradient($color-value, $color-value)'),
      content: '""',
      boxSizing: 'border-box',
      inlineSize: 'fixed 2.5x',
      blockSize: 'fixed 2.5x',
      radius: '.5r',
      border: {
        '': '1bw #uni-border',
        '@uni-forced-colors': '1bw ButtonText',
      },
    },
  },
  Value: {
    fontVariantNumeric: 'tabular-nums',
  },
  Popover: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared popup
    ...popupStyles.Popover,
    // It takes focus itself as it opens, and is no control.
    outline: '0 #clear',
    // As `display`, or Tasty writes the gap as margins while closed.
    gap: { '': false, 'open | exiting': '1.5x' },
    padding: '1.5x',
    inlineSize: 'min(32x, $available-width, 100dvw)',
    blockSize: 'max ($available-height, 100dvh)',
    // It scrolls when the page leaves it less room; an arrow needs the overflow.
    overflow: { '': 'auto', '@own(@uni-arrowed)': 'visible' },
  },
  Arrow: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared arrow
    ...popupStyles.Arrow,
  },
  Close: {
    // eslint-disable-next-line tasty/no-style-spread -- Select's, hidden until it has focus
    ...selectStyles.Close,
  },
  EyeDropper: {
    // eslint-disable-next-line tasty/no-style-spread -- Button's look, on the part's own state
    ...partButtonStyles,
    display: { '': false, '!@own([hidden])': 'inline-flex' },
    gap: { '': false, '!@own([hidden])': '.5x' },
    justifySelf: 'start',
  },
  Clear: {
    // eslint-disable-next-line tasty/no-style-spread -- Button's look, on the part's own state
    ...partButtonStyles,
    display: { '': false, '!@own([hidden])': 'inline-flex' },
    gap: { '': false, '!@own([hidden])': '.5x' },
    justifySelf: 'start',
  },
};
