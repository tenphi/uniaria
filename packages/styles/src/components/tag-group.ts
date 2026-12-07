import type { Styles } from '@tenphi/tasty';

import { fieldStackStyles } from '../shared/field';
import { optionPartStyles } from '../shared/option';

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
 * A tag that takes the pointer: a selectable one (only those carry
 * `aria-selected`), not disabled, in a group that isn't read-only. A tag
 * that can't be selected only reports `action`, which a static chip
 * doesn't show.
 */
const ACTIVE = '@own([aria-selected]) & !@own(disabled) & !readonly';

/**
 * TagGroup, after UI Kit's TagList: Field's column (`../shared/field.ts`)
 * with the list as a row of chips 4 pixels apart that wraps. A chip is a
 * pill with a 24-pixel content box, the least target (WCAG 2.5.8), at the
 * page's control text, in a button's colors: lighter under the pointer and
 * darker pressed while selectable, the accent fill once selected, whatever
 * the hover (UI Kit's light tint would show it mostly by hue, WCAG 1.4.1,
 * as ToggleButton), the disabled theme disabled, with the focus ring
 * around it on `focus-visible`. The remove part is a 24-pixel circle in
 * the chip's end cap, concentric with it, tinted with the chip's text
 * color under the pointer, so it reads on the accent fill too (UI Kit
 * fades its mark instead, which falls below 3:1 there). The list shows its
 * own ring only while it is the tab stop, which it is while empty.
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

  Tag: {
    display: 'flex',
    alignItems: 'center',
    boxSizing: 'border-box',
    // Narrows below its text, which wraps, and never past the list.
    inlineSize: '0 auto 100%',
    // eslint-disable-next-line tasty/consistent-token-usage -- WCAG 2.5.8 counts CSS pixels, whatever the root font size
    blockSize: 'min (max(24px, 3x) + 2bw)',
    margin: 0,
    padding: '0 (1.25x - 1bw)',
    // A pill while it holds one line; a long tag wraps under the same ends.
    // eslint-disable-next-line tasty/consistent-token-usage -- as above
    radius: '(max(24px, 3x) / 2 + 1bw)',
    fill: {
      '': '#uni-surface',
      [`${ACTIVE} & @own(hovered)`]: '#uni-surface-hover',
      [`${ACTIVE} & @own(pressed)`]: '#uni-surface-pressed',
      '@own(selected)': '#uni-accent-fill',
      [`@own(selected) & ${ACTIVE} & @own(hovered)`]: '#uni-accent-fill-hover',
      [`@own(selected) & ${ACTIVE} & @own(pressed)`]:
        '#uni-accent-fill-pressed',
      '@own(disabled)': '#uni-disabled-surface',
      '@own(selected) & @own(disabled)': '#uni-disabled-fill',
      '@uni-forced-colors': 'ButtonFace',
      '@own(selected) & @uni-forced-colors': 'Highlight',
      '@own(selected) & @own(disabled) & @uni-forced-colors': 'GrayText',
    },
    border: {
      '': '1bw #uni-border',
      '@own(selected)': '1bw #uni-accent-fill',
      [`@own(selected) & ${ACTIVE} & @own(hovered)`]:
        '1bw #uni-accent-fill-hover',
      [`@own(selected) & ${ACTIVE} & @own(pressed)`]:
        '1bw #uni-accent-fill-pressed',
      '@own(disabled)': '1bw #uni-disabled-border',
      '@own(selected) & @own(disabled)': '1bw #uni-disabled-fill',
      '@uni-forced-colors': '1bw ButtonText',
      '@own(selected) & @uni-forced-colors': '1bw Highlight',
      '(@uni-forced-colors & @own(disabled))': '1bw GrayText',
    },
    color: {
      '': '#uni-text',
      '@own(selected)': '#uni-accent-fill-text',
      '@own(disabled)': '#uni-disabled-text',
      '@own(selected) & @own(disabled)': '#uni-disabled-fill-text',
      '@uni-forced-colors': 'ButtonText',
      '@own(selected) & @uni-forced-colors': 'HighlightText',
      '(@uni-forced-colors & @own(disabled))': 'GrayText',
      '@own(selected) & @own(disabled) & @uni-forced-colors': 'ButtonFace',
    },
    // Every color is set for forced colors, the selected fill's included.
    forcedColorAdjust: { '': 'auto', '@uni-forced-colors': 'none' },
    outline: {
      '': '0 #clear / 1bw',
      '@own(focus-visible)': '1ow #uni-accent-outline / 1bw',
      '@own(focus-visible) & @uni-forced-colors': '1ow Highlight / 1bw',
    },
    // No presets: the type follows the page, sizes come from the uni tokens.
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontFamily: 'inherit',
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontSize: '$uni-font-size',
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontWeight: '500',
    lineHeight: '$uni-line-height',
    overflowWrap: 'anywhere',
    cursor: { '': 'default', [ACTIVE]: 'pointer' },
    transition: {
      '': 'fill $uni-transition, border $uni-transition, color $uni-transition',
      '@uni-reduced-motion': false,
    },
  },

  TagCell: {
    display: 'flex',
    alignItems: 'center',
    gap: '.25x',
    inlineSize: 'min 0',
    // eslint-disable-next-line tasty/consistent-token-usage -- WCAG 2.5.8 counts CSS pixels, whatever the root font size
    blockSize: 'min max(24px, 3x)',
  },

  TagRemove: {
    // Set only while shown: UniAria hides it with `hidden`.
    display: { '': false, '!@own([hidden])': 'grid' },
    placeItems: 'center',
    flexShrink: 0,
    boxSizing: 'border-box',
    // eslint-disable-next-line tasty/consistent-token-usage -- WCAG 2.5.8 counts CSS pixels, whatever the root font size
    inlineSize: 'fixed max(24px, 3x)',
    // eslint-disable-next-line tasty/consistent-token-usage -- as above
    blockSize: 'fixed max(24px, 3x)',
    blockMargin: 0,
    // At the chip's edge it fills the end cap, through the chip's padding.
    inlineMargin: {
      '': 0,
      '@own(@uni-first)': '(1bw - 1.25x) start',
      '@own(@uni-last)': '(1bw - 1.25x) end',
    },
    padding: 0,
    border: '0 #clear',
    radius: 'round',
    fill: {
      '': '#clear',
      '@own(hovered)': '#current.$uni-quiet-hover',
      '@own(pressed)': '#current.$uni-quiet-pressed',
      '@uni-forced-colors': '#clear',
    },
    color: '#current',
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontFamily: 'inherit',
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontSize: '$uni-font-size',
    lineHeight: 1,
    cursor: 'pointer',
    transition: {
      '': 'fill $uni-transition',
      '@uni-reduced-motion': false,
    },
  },

  Empty: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared empty state
    ...optionPartStyles.Empty,
    // eslint-disable-next-line tasty/no-style-spread -- the list's cell
    ...emptyCellStyles,
    // As high as a row of tags.
    // eslint-disable-next-line tasty/consistent-token-usage -- a tag's height, as above
    padding: '((max(24px, 3x) + 2bw - $uni-line-height) / 2) 0',
    pointerEvents: 'none',
  },
};
