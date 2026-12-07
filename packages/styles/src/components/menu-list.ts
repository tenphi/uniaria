import type { Styles } from '@tenphi/tasty';

import { listBoxStyles } from '../shared/list';
import { menuItemPartStyles, menuSeparatorStyles } from '../shared/menu';

/**
 * MenuList: the root is the box Listbox's list draws (`../shared/list.ts`)
 * around the menu's items (`../shared/menu.ts`). The height is yours: give
 * it a block size or a maximum, and it scrolls. The empty part sits after
 * it, in soft text.
 */
export const menuListStyles = {
  // eslint-disable-next-line tasty/no-style-spread -- the list's box, as Listbox's
  ...listBoxStyles,
  display: 'block',
  margin: 0,
  listStyle: 'none',

  ...menuItemPartStyles,

  Separator: {
    $: '>hr',
    // eslint-disable-next-line tasty/no-style-spread -- the shared separator
    ...menuSeparatorStyles,
  },
} satisfies Styles;
