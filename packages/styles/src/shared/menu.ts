import type { Styles } from '@tenphi/tasty';

import { itemDescriptionStyles, itemLabelStyles } from './item';
import { optionPartStyles, optionStyles } from './option';

/** A checkbox or a radio item: room for its check at the end. */
const checkable =
  '@own(:is([role="menuitemcheckbox"], [role="menuitemradio"]))';

/**
 * A menu item, MenuList's and Menu's: an option's row (`./option.ts`), as
 * UI Kit's menu items share its list items' look, with the shortcut in a
 * column at its end. A checked item keeps the row's colors and shows the
 * option's check, a radio's too, as React Spectrum's menus do; only
 * checkable items keep room for it. A link item is a row like the others,
 * without its underline.
 */
export const menuItemStyles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared row, the same as an option's
  ...optionStyles,
  inlinePadding: { '': '1x', [checkable]: '1x 2.5x' },
  fill: {
    '': '#clear',
    '@own(focused) | @own(hovered)': '#uni-surface-hover',
    '@own(pressed)': '#uni-surface-pressed',
    '@own(disabled)': '#clear',
  },
  color: {
    '': '#uni-text',
    '@own(disabled)': '#uni-disabled-text',
    '@uni-forced-colors': 'CanvasText',
    '(@uni-forced-colors & @own(disabled))': 'GrayText',
  },
  textDecoration: 'none',
  display: { '': 'block', '@own(:has(> ItemLabel))': 'grid' },
  gridColumns:
    '[icon] auto [label] minmax(0, 1fr) [suffix] auto [extras] auto [shortcut] auto',
  gridRows: { '': 'auto', '@own(:has(> ItemDescription))': 'auto auto' },
  cursor: { '': 'pointer', '@own(disabled)': 'default' },
} satisfies Styles;

/**
 * The item and the parts around it: the label over its description, the
 * extras and the shortcut after them in small soft text, a group's label
 * as an option group's, and the empty state in an item's place. An `<hr>`
 * between items, the consumer's separator, is a hairline half a gap from
 * the items around it.
 */
export const menuItemPartStyles = {
  Item: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared menu item
    ...menuItemStyles,
  },
  ItemLabel: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared item label
    ...itemLabelStyles,
  },
  ItemDescription: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared item description
    ...itemDescriptionStyles,
    color: {
      '': '#uni-text-soft',
      '@own(:is([data-disabled] > *))': 'inherit',
    },
  },
  ItemExtras: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared extras of an option
    ...optionPartStyles.OptionExtras,
  },
  ItemShortcut: {
    gridColumn: 'shortcut',
    gridRow: '1 / -1',
    inlineMargin: '1x start',
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets: the type follows the page
    fontFamily: 'inherit',
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontSize: '$uni-font-size-small',
    lineHeight: '$uni-line-height-small',
    color: {
      '': '#uni-text-soft',
      '@own(:is([data-disabled] > *))': 'inherit',
    },
  },
  GroupLabel: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared group label, an option group's
    ...optionPartStyles.GroupLabel,
  },
  Empty: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared empty state
    ...optionPartStyles.Empty,
  },
} satisfies Styles;

/** An `<hr>` between items, the consumer's: a hairline in the border's color. */
export const menuSeparatorStyles = {
  display: 'block',
  blockSize: 0,
  margin: '.5x 0',
  padding: 0,
  border: '1bw #uni-border top',
} satisfies Styles;
