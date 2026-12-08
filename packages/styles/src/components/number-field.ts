import type { Styles } from '@tenphi/tasty';

import { fieldStackStyles } from '../shared/field';
import { boxButtonStyles, wrappedInputStyles } from '../shared/input';

/**
 * NumberField: TextField's look (`../shared/input.ts`), the number at the
 * input's end as in UI Kit, in digits of one width, and the steppers
 * beside it as quiet buttons in the box. UI Kit stacks two half-height
 * steppers; here each keeps the 24-pixel target (WCAG 2.5.8). UI Kit has
 * no scrub area: it takes a resize cursor along its orientation, and the
 * cursor drawn while the pointer is locked is a glyph centered on the point.
 */
export const numberFieldStyles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared field column, the same as TextField's
  ...fieldStackStyles,
  ...wrappedInputStyles,

  Input: {
    // eslint-disable-next-line tasty/no-style-spread -- TextField's input; the alignment is NumberField's
    ...wrappedInputStyles.Input,
    textAlign: 'end',
    fontVariantNumeric: 'tabular-nums',
  },
  Increment: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared button in the box
    ...boxButtonStyles,
  },
  Decrement: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared button in the box
    ...boxButtonStyles,
  },
  // No resize cursor while the field can't scrub.
  ScrubArea: {
    cursor: {
      '': 'ew-resize',
      '@own(orientation=vertical)': 'ns-resize',
      'disabled | readonly': 'default',
    },
  },
  // UniAria places it from its margin box, so negative margins half its
  // size center the glyph on the point.
  ScrubCursor: {
    inlineSize: '2.5x',
    blockSize: '2.5x',
    margin: '-1.25x',
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontSize: '$uni-font-size',
    lineHeight: '2.5x',
    textAlign: 'center',
    color: '#uni-text',
  },
} satisfies Styles;
