import type { Styles } from '@tenphi/tasty';

import { fieldStackStyles } from '../shared/field';
import { optionPartStyles } from '../shared/option';
import { tagStyles } from '../shared/tag';

/**
 * While the list is empty, the empty part shows in its place: both take
 * the same cell of the column, under the label if there is one, so the
 * list's ring goes around the text. A click on the text reaches the list,
 * which then takes focus. As Listbox's.
 */
const emptyCellStyles = {
  gridColumn: { '': false, empty: '1' },
  gridRow: { '': false, empty: '1', 'empty & @uni-labelled': '2' },
} satisfies Styles;

/**
 * TagGroup, after UI Kit's TagList: Field's column (`../shared/field.ts`)
 * with the list as a row of chips 4 pixels apart that wraps, the chips
 * shared with TagField (`../shared/tag.ts`). The list shows its own ring
 * only while it is the tab stop, which it is while empty.
 *
 * Typed `Styles`, not inferred: the declarations can't name the spread
 * column's type.
 */
export const tagGroupStyles: Styles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared field column, the same as Field's
  ...fieldStackStyles,

  List: {
    // eslint-disable-next-line tasty/no-style-spread -- the empty part's cell
    ...emptyCellStyles,
    display: 'flex',
    flow: 'row wrap',
    alignItems: 'center',
    gap: '.5x',
    margin: 0,
    padding: 0,
    radius: '1r',
    outline: {
      '': '0 #clear / 1bw',
      'focus-visible & @uni-list-tab-stop': '1ow #uni-accent-outline / 1bw',
      'focus-visible & @uni-list-tab-stop & invalid':
        '1ow #uni-danger-outline / 1bw',
      'focus-visible & @uni-list-tab-stop & @uni-forced-colors':
        '1ow Highlight / 1bw',
    },
  },

  // eslint-disable-next-line tasty/no-style-spread -- the chips TagField shares
  ...tagStyles,

  Empty: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared empty state
    ...optionPartStyles.Empty,
    // eslint-disable-next-line tasty/no-style-spread -- the list's cell
    ...emptyCellStyles,
    // As high as a row of tags.
    // eslint-disable-next-line tasty/consistent-token-usage -- a tag's height, which WCAG 2.5.8 counts in CSS pixels
    padding: '((max(24px, 3x) + 2bw - $uni-line-height) / 2) 0',
    pointerEvents: 'none',
  },
};
