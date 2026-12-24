import type { Styles } from '@tenphi/tasty';

import { itemDescriptionStyles, itemLabelStyles } from './item';
import { forcedHighlight, optionPartStyles, optionStyles } from './option';

/**
 * An item with a mark at its end: a checkbox or a radio item, for its
 * check, or one that opens a submenu, for its chevron. Menu writes
 * `aria-haspopup="menu"` on that one while it is enabled (Menu spec, ARIA).
 */
const marked =
  '@own(:is([role="menuitemcheckbox"], [role="menuitemradio"], [aria-haspopup="menu"]))';

/** An item that opens a submenu. */
const opensSubmenu = '@own([aria-haspopup="menu"])';

/** An item that shows the hover fill, its submenu's item while open too. */
const HIGHLIGHT = forcedHighlight(
  '(@own(focused) | @own(hovered) | @own(pressed) | @own(open)) & !@own(disabled)',
);

/**
 * A menu item, MenuList's and Menu's: an option's row (`./option.ts`), as
 * UI Kit's menu items share its list items' look, with the shortcut in a
 * column at its end. A checked item keeps the row's colors and shows the
 * option's check, a radio's too, as React Spectrum's menus do; only
 * checkable items keep room for it. A link item is a row like the others,
 * without its underline.
 *
 * An item that opens a submenu shows a chevron where the check would be,
 * pointing to the end of the reading direction, as UI Kit's right icon,
 * and keeps the hover fill while its submenu is open (`data-open`), so the
 * row it came from stays marked; under forced colors that row, and the
 * one under the focus or the pointer, take the system's highlight
 * (`./option.ts`). The chevron is `::before`, Tree's toggle
 * drawn the same way, switched by custom properties as the option's check
 * is (`./option.ts`). Its box sits a little past the check's toward the
 * end, so the turned borders center on the check's column.
 */
export const menuItemStyles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared row, the same as an option's
  ...optionStyles,
  inlinePadding: { '': '1x', [marked]: '1x 2.5x' },
  fill: {
    '': '#clear',
    '@own(focused) | @own(hovered) | @own(open)': '#uni-surface-hover',
    '@own(pressed)': '#uni-surface-pressed',
    '@own(disabled)': '#clear',
    [HIGHLIGHT]: 'Highlight',
  },
  color: {
    '': '#uni-text',
    '@own(disabled)': '#uni-disabled-text',
    '@uni-forced-colors': 'CanvasText',
    '(@uni-forced-colors & @own(disabled))': 'GrayText',
    [HIGHLIGHT]: 'HighlightText',
  },
  forcedColorAdjust: { '': 'auto', [HIGHLIGHT]: 'none' },
  textDecoration: 'none',
  display: { '': 'block', '@own(:has(> ItemLabel))': 'grid' },
  gridColumns:
    '[icon] auto [label] minmax(0, 1fr) [suffix] auto [extras] auto [shortcut] auto',
  gridRows: { '': 'auto', '@own(:has(> ItemDescription))': 'auto auto' },
  cursor: { '': 'pointer', '@own(disabled)': 'default' },

  '$uni-menu-chevron': { '': 'none', [opensSubmenu]: '""' },
  '$uni-menu-chevron-turn': { '': '-45deg', '@own(:dir(rtl))': '135deg' },

  // Two borders of a 6-pixel square, turned to point.
  '&::before': {
    content: '$uni-menu-chevron',
    position: 'absolute',
    inlineInset: '(1x + .1875rem) end',
    blockInset: '(50% - .1875rem) start',
    boxSizing: 'border-box',
    inlineSize: 'fixed .375rem',
    blockSize: 'fixed .375rem',
    border: '1.5bw #current right bottom',
    rotate: '$uni-menu-chevron-turn',
  },
} satisfies Styles;

/**
 * The item and the parts around it: the label over its description, the
 * extras and the shortcut after them in small soft text, a group's label
 * as an option group's, and the empty state in an item's place. An `<hr>`
 * between items, the consumer's separator, is a hairline half a gap from
 * the items around it. Under forced colors the soft text takes its row's
 * color: a highlighted row stops following the system's colors, so nothing
 * else keeps it readable on the highlight (#519).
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
      '@own(:is([data-disabled] > *)) | @uni-forced-colors': 'inherit',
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
      '@own(:is([data-disabled] > *)) | @uni-forced-colors': 'inherit',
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
