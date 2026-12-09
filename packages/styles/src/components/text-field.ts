import type { Styles } from '@tenphi/tasty';

import { fieldStackStyles } from '../shared/field';
import { boxButtonStyles, wrappedInputStyles } from '../shared/input';

/**
 * TextField: the shared column (`../shared/field.ts`), with the wrapper as
 * the input box and the input bare inside it (`../shared/input.ts`);
 * without a wrapper there is no box. A `textarea` grows from the same box
 * and can be resized vertically.
 *
 * The clear button is the quiet 24-pixel button in the box, as UI Kit's
 * clear action, in the box's text color: at its end, beside the input.
 * UniAria hides it with `hidden` while there is nothing to clear, so its
 * `display` is set only while shown. It carries the field's states, not
 * its own (TextField spec, Anatomy): its `data-hovered` is the input's, so
 * it takes no hover or press fill.
 */
export const textFieldStyles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared field column, the same as Field's
  ...fieldStackStyles,
  ...wrappedInputStyles,

  Clear: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared button in the box
    ...boxButtonStyles,
    display: { '': false, '!@own([hidden])': 'grid' },
    fill: { '': '#clear', '@uni-forced-colors': 'ButtonFace' },
    color: { '': '#current', '@uni-forced-colors': 'ButtonText' },
    cursor: 'pointer',
  },
} satisfies Styles;
