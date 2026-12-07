import type { Styles } from '@tenphi/tasty';

import { fieldStackStyles } from '../shared/field';
import { boxButtonStyles, wrappedInputStyles } from '../shared/input';
import { chevronStyles } from '../shared/marks';
import { optionMatchStyles } from '../shared/option';
import { popupStyles } from '../shared/popup';

/**
 * Combobox: TextField's look (`../shared/input.ts`) with the wrapper as
 * the box around the input and the button, which is NumberField's quiet
 * button in the box, drawing a chevron; and the picker's popup
 * (`../shared/popup.ts`). The box keeps its ring while the keys move the
 * highlight through the list, since focus stays in the input.
 */
export const comboboxStyles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared field column, the same as Field's
  ...fieldStackStyles,

  Wrapper: {
    // eslint-disable-next-line tasty/no-style-spread -- TextField's wrapper
    ...wrappedInputStyles.Wrapper,
  },
  Input: {
    // eslint-disable-next-line tasty/no-style-spread -- TextField's input
    ...wrappedInputStyles.Input,
  },
  Button: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared button in the box
    ...boxButtonStyles,
    // Pressed while the list is open, as UI Kit's. A read-only box takes
    // the hover's fill, so the button, which still opens the list, steps
    // on to the pressed one under the pointer.
    fill: {
      '': '#clear',
      '@own(hovered)': '#uni-surface-hover',
      '@own(hovered) & readonly': '#uni-surface-pressed',
      '@own(pressed) | open': '#uni-surface-pressed',
      '@own(disabled)': '#clear',
      '@uni-forced-colors': 'ButtonFace',
    },

    '&::before': {
      // eslint-disable-next-line tasty/no-style-spread -- the shared chevron
      ...chevronStyles,
    },
  },

  ...popupStyles,
  OptionMatch: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared marks of a match
    ...optionMatchStyles,
  },
} satisfies Styles;
