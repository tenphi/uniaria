import type { Styles } from '@tenphi/tasty';

import {
  itemDescriptionStyles,
  itemExtrasStyles,
  itemLabelStyles,
} from '../shared/item';
import { menuItemPartStyles, menuSeparatorStyles } from '../shared/menu';
import { popupStyles } from '../shared/popup';
import { buttonFrameStyles, buttonItemStyles } from './button';

/**
 * Menu: the root is a picker's popup (`../shared/popup.ts`): a gap from
 * the trigger, at least as wide as it, and as it moves in and out. The
 * header and the footer sit above and below the list, which scrolls
 * between them, and the items are MenuList's (`../shared/menu.ts`).
 *
 * Typed `Styles`, not inferred: the declarations can't name the popup's
 * spread type.
 */
export const menuStyles: Styles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared popup, Select's
  ...popupStyles.Popover,
  // Beside its trigger, as a submenu opens from its item: a gap of the
  // popup's padding from the item, and its first item level with it, the
  // padding and the border above it (or its last item, flipped above):
  // UI Kit's submenu offsets. Above or below, the popup's gap.
  margin: {
    '': '1x 0',
    '@own(placement=right)': '(-.5x - 1bw) top bottom, .5x left',
    '@own(placement=left)': '(-.5x - 1bw) top bottom, .5x right',
  },

  Arrow: popupStyles.Arrow,
  List: popupStyles.List,
  Header: {
    margin: 0,
    padding: '.5x 1x',
    color: '#uni-text-soft',
  },
  Footer: {
    margin: 0,
    padding: '.5x 1x',
    border: '1bw #uni-border top',
  },

  ...menuItemPartStyles,

  Separator: {
    $: 'List>hr',
    // eslint-disable-next-line tasty/no-style-spread -- the shared separator
    ...menuSeparatorStyles,
  },
};

/**
 * The trigger and its parts, outside the menu: a Button, with the item
 * look while it has a `triggerLabel` (`../shared/item.ts`), pressed while
 * the menu is open, as Popover's trigger.
 */
export const menuTriggerStyles = buttonItemStyles(
  {
    label: '[data-uni-part="menu-trigger-label"]',
    description: '[data-uni-part="menu-trigger-description"]',
  },
  '(pressed | open)',
);
export const menuTriggerLabelStyles = itemLabelStyles;
export const menuTriggerDescriptionStyles = itemDescriptionStyles;
export const menuTriggerFrameStyles = buttonFrameStyles;
export const menuTriggerExtrasStyles = itemExtrasStyles;
