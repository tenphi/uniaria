import type { Styles } from '@tenphi/tasty';

import { fieldStackStyles } from '../shared/field';
import { wrappedInputStyles } from '../shared/input';

/** ColorField: TextField's look, in digits of one width. */
export const colorFieldStyles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared field column, the same as TextField's
  ...fieldStackStyles,
  ...wrappedInputStyles,

  Input: {
    // eslint-disable-next-line tasty/no-style-spread -- TextField's input
    ...wrappedInputStyles.Input,
    fontVariantNumeric: 'tabular-nums',
  },
} satisfies Styles;
