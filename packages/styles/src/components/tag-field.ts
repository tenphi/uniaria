import type { Styles } from '@tenphi/tasty';

import { fieldStackStyles } from '../shared/field';
import { boxButtonStyles, wrappedInputStyles } from '../shared/input';
import { chevronStyles } from '../shared/marks';
import { optionMatchStyles, optionStyles } from '../shared/option';
import { popupStyles } from '../shared/popup';
import { tagStyles } from '../shared/tag';
import { textFieldStyles } from './text-field';

/**
 * The tags inside the input's box, before the input, where the markup puts
 * the tag list in the wrapper (TagField spec: Tag placement); below it
 * otherwise.
 */
const INSIDE = ':has(Wrapper TagList)';

/**
 * TagField: TextField's look (`../shared/input.ts`), with the wrapper as
 * the input box, and TagGroup's chips (`../shared/tag.ts`) in a row 4
 * pixels apart that wraps.
 *
 * - **Below the box**, the tag list is a row of the field's column, under
 *   the wrapper; hidden while there are no tags, it takes no room.
 * - **Inside the box**, the box wraps: the tag list is a row of chips that
 *   narrows to the box, with the input after it, at least 6x wide, on the
 *   same line while it fits and on a line of its own otherwise. The box's
 *   block padding and the input's line are set from a chip's height, so
 *   one line of chips is exactly the box's height, as UI Kit's TagInput.
 *   The tag list stays a box of its own, where UI Kit lays its chips out
 *   with `display: contents`, so the grid keeps its role in every engine.
 *
 * A chip is TagGroup's, never selectable here: the surface at rest, the
 * danger theme's surface, border and text while `validateTag` refuses its
 * value (UI Kit's danger chip), the disabled theme while locked or
 * disabled. The remove part is TagGroup's.
 *
 * With suggestions, the button and the popup are Combobox's
 * (`./combobox.ts`): the quiet button in the box, drawing a chevron, and
 * the picker's popup, whose picked options take the accent theme and the
 * check.
 *
 * The clear button is TextField's. The create option is an option's row,
 * and shows its name while the markup leaves it empty, so its text follows
 * what is typed with no render.
 *
 * Typed `Styles`, not inferred: the declarations can't name the spread
 * column's type.
 */
export const tagFieldStyles: Styles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared field column, the same as Field's
  ...fieldStackStyles,

  Wrapper: {
    // eslint-disable-next-line tasty/no-style-spread -- TextField's wrapper
    ...wrappedInputStyles.Wrapper,
    flow: { '': false, [INSIDE]: 'row wrap' },
    padding: {
      '': '0 (1x - 1bw)',
      // A chip's height, centered in the control's.
      // eslint-disable-next-line tasty/consistent-token-usage -- WCAG 2.5.8 counts CSS pixels, whatever the root font size
      [INSIDE]: '(($uni-control-height - 4bw - max(24px, 3x)) / 2) (1x - 1bw)',
    },
  },

  Input: {
    // eslint-disable-next-line tasty/no-style-spread -- TextField's input
    ...wrappedInputStyles.Input,
    flexBasis: { '': false, [INSIDE]: '6x' },
    padding: {
      '': '(($uni-control-height - $uni-line-height) / 2 - 1bw) 0',
      // As high as a chip.
      // eslint-disable-next-line tasty/consistent-token-usage -- as above
      [INSIDE]: '((max(24px, 3x) + 2bw - $uni-line-height) / 2) 0',
    },
  },

  TagList: {
    // Set only while shown: UniAria hides it with `hidden`.
    display: { '': false, '!@own([hidden])': 'flex' },
    flow: 'row wrap',
    alignItems: 'center',
    // Only on the flex box: on another, Tasty turns a gap into margins.
    gap: { '': false, '!@own([hidden])': '.5x' },
    inlineSize: 'max 100%',
    margin: 0,
    padding: 0,
  },

  // eslint-disable-next-line tasty/no-style-spread -- TagGroup's chips
  ...tagStyles,

  Tag: {
    // eslint-disable-next-line tasty/no-style-spread -- TagGroup's chip
    ...tagStyles.Tag,
    fill: {
      '': '#uni-surface',
      '@own(invalid)': '#uni-danger-surface',
      '@own(disabled)': '#uni-disabled-surface',
      '@uni-forced-colors': 'ButtonFace',
    },
    border: {
      '': '1bw #uni-border',
      '@own(invalid)': '1bw #uni-danger-border',
      '@own(disabled)': '1bw #uni-disabled-border',
      '@uni-forced-colors': '1bw ButtonText',
      '(@uni-forced-colors & @own(disabled))': '1bw GrayText',
    },
    color: {
      '': '#uni-text',
      '@own(invalid)': '#uni-danger-text',
      '@own(disabled)': '#uni-disabled-text',
      '@uni-forced-colors': 'ButtonText',
      '(@uni-forced-colors & @own(disabled))': 'GrayText',
    },
    cursor: 'default',
  },

  Button: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared button in the box
    ...boxButtonStyles,
    // Combobox's: pressed while the list is open.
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

  Clear: {
    // eslint-disable-next-line tasty/no-style-spread -- TextField's clear button
    ...textFieldStyles.Clear,
  },

  // eslint-disable-next-line tasty/no-style-spread -- Combobox's popup
  ...popupStyles,
  Create: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared option
    ...optionStyles,
    // A property, as the option's check: Tasty writes an own state after
    // the pseudo-element, where it never matches.
    '$uni-create-text': { '': 'none', '@own(:is(:empty))': 'attr(aria-label)' },
    '&::before': { content: '$uni-create-text' },
  },
  OptionMatch: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared marks of a match
    ...optionMatchStyles,
  },
};
