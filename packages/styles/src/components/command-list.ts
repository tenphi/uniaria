import type { Styles } from '@tenphi/tasty';

import { fieldStackStyles } from '../shared/field';
import {
  boxButtonStyles,
  inputBoxStyles,
  inputTextStyles,
  wrappedInputStyles,
} from '../shared/input';
import { listBoxStyles, onlyWhen } from '../shared/list';
import { menuItemPartStyles, menuSeparatorStyles } from '../shared/menu';
import { optionMatchStyles } from '../shared/option';

/**
 * Listbox's box without its ring: the list is never a tab stop, and focus
 * stays in the field, which shows it, as in Autocomplete.
 */
const { outline: _listRing, ...inlineListBoxStyles } = listBoxStyles;

/** A field's column without a message: a command list has none. */
const {
  Description: _description,
  Error: _error,
  ...stackStyles
} = fieldStackStyles;

/**
 * While nothing matches, the empty part shows inside the list's box, in a
 * command's place, as in Autocomplete: both take the cell after the field,
 * so the box grows to hold the text.
 */
const emptyCellStyles = {
  gridColumn: { '': false, empty: '1' },
  gridRow: { '': false, empty: '2', 'empty & @uni-labelled': '3' },
} satisfies Styles;

/** The input's own box, which it has only without a wrapper around it. */
const ownBoxStyles = onlyWhen('!:has(Wrapper)', inputBoxStyles);

/** One of its styles, with what the bare input has in a wrapper. */
const orBare = (name: 'border' | 'outline' | 'radius' | 'fill', bare: string) =>
  ({
    ...(ownBoxStyles[name] as Record<string, string>),
    ':has(Wrapper)': bare,
  }) satisfies Styles;

/** A command that opens a page (Pages): it shows an arrow while enabled. */
const opensPage = '@own([data-page]) & !@own(disabled)';

/**
 * CommandList: Autocomplete's column (`./autocomplete.ts`), its field as the
 * input box and Listbox's box under it, around a menu's items
 * (`../shared/menu.ts`), so a command looks the same in a menu and here.
 * The field keeps its ring while the keys move the highlight, since focus
 * stays in it. Virtualized, the scroller is the box. The list's height is
 * yours, as Listbox's.
 *
 * With a wrapper, that is the input box, as TextField's, with the back
 * button in it: the quiet 24-pixel button, there while a page is open. A
 * command that opens a page has the chevron of a menu's submenu.
 *
 * Typed `Styles`, not inferred: the declarations can't name the narrowed
 * box's type.
 */
export const commandListStyles: Styles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared field column, the same as Field's
  ...stackStyles,

  Wrapper: wrappedInputStyles.Wrapper as Styles,
  Back: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared button in the box
    ...boxButtonStyles,
    display: { '': false, '!@own([hidden])': 'grid' },
  },
  Input: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared input box, as Field's native input; the wrapper is it when there is one
    ...ownBoxStyles,
    border: orBare('border', '0 #clear'),
    outline: orBare('outline', '0 #clear / 1bw'),
    radius: orBare('radius', '0'),
    fill: orBare('fill', '#clear'),
    // eslint-disable-next-line tasty/no-style-spread -- the shared input text
    ...inputTextStyles,
    flexGrow: 1,
    // eslint-disable-next-line tasty/prefer-shorthand-property -- only the minimum, as TextField's
    minInlineSize: 0,
    padding: {
      '': '(($uni-control-height - $uni-line-height) / 2 - 1bw) (1x - 1bw)',
      ':has(Wrapper)': '(($uni-control-height - $uni-line-height) / 2 - 1bw) 0',
    },
  },

  Scroller: {
    // eslint-disable-next-line tasty/no-style-spread -- the list's box, here while virtualized
    ...onlyWhen('@own(virtualized)', inlineListBoxStyles),
    // eslint-disable-next-line tasty/no-style-spread -- the empty part's cell
    ...emptyCellStyles,
  },
  List: {
    // eslint-disable-next-line tasty/no-style-spread -- the list's box, on the scroller while virtualized
    ...onlyWhen('!@own(virtualized)', inlineListBoxStyles),
    // eslint-disable-next-line tasty/no-style-spread -- the empty part's cell
    ...emptyCellStyles,
    display: 'block',
    margin: 0,
    padding: { '': '.5x', '@own(virtualized)': 0 },
    listStyle: 'none',
  },

  ...menuItemPartStyles,
  Item: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared menu item
    ...menuItemPartStyles.Item,
    inlinePadding: { '': '1x', [opensPage]: '1x 2.5x' },
    '$uni-menu-chevron': { '': 'none', [opensPage]: '""' },
    // The filter hides a command, which no menu does with its items.
    hide: { '': false, '@own([hidden])': true },
  },
  ItemMatch: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared marks of a match
    ...optionMatchStyles,
    $: 'ItemText mark',
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontWeight: { '': false, '@own(:is(ItemText[data-matched] *))': '600' },
  },
  Separator: {
    $: 'List>hr',
    // eslint-disable-next-line tasty/no-style-spread -- the shared separator
    ...menuSeparatorStyles,
    // Nothing to separate, and the empty part takes its place.
    hide: { '': false, empty: true },
  },

  Empty: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared empty state
    ...menuItemPartStyles.Empty,
    // eslint-disable-next-line tasty/no-style-spread -- the box's cell
    ...emptyCellStyles,
    // Inside the box's padding and border.
    margin: '(.5x + 1bw)',
    pointerEvents: 'none',
  },
};
