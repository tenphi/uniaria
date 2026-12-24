import type { Styles } from '@tenphi/tasty';

import { buttonStyles } from './button';
import { commandListStyles } from './command-list';
import { dialogStyles } from './dialog';

/**
 * CommandPalette: Dialog's panel (`./dialog.ts`) around CommandList's field
 * and commands (`./command-list.ts`). It is wider, 32rem, and hangs from an
 * eighth of the viewport down instead of its middle, so it keeps its place
 * as typing makes the list shorter. The list has no box of its own, since
 * the panel is one, and it scrolls while the field stays.
 *
 * Typed `Styles`, not inferred, as Dialog's.
 */
export const commandPaletteStyles: Styles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared dialog panel
  ...dialogStyles,
  inlineSize: 'min(18rem, (100dvw - 8x)) 32rem (100dvw - 8x)',
  blockSize: 'initial fit-content 75dvh',
  margin: '12.5dvh auto auto',
  overflow: 'hidden',

  Label: commandListStyles.Label as Styles,
  Wrapper: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared box
    ...(commandListStyles.Wrapper as Styles),
    flexShrink: 0,
  },
  Back: commandListStyles.Back as Styles,
  Input: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared field
    ...(commandListStyles.Input as Styles),
    flexShrink: 0,
  },
  Scroller: {
    overflow: { '': false, '@own(virtualized)': 'auto' },
  },
  List: {
    display: 'block',
    margin: 0,
    padding: 0,
    listStyle: 'none',
    overflow: { '': 'auto', '@own(virtualized)': false },
  },

  Item: commandListStyles.Item as Styles,
  ItemLabel: commandListStyles.ItemLabel as Styles,
  ItemMatch: commandListStyles.ItemMatch as Styles,
  ItemDescription: commandListStyles.ItemDescription as Styles,
  ItemExtras: commandListStyles.ItemExtras as Styles,
  ItemShortcut: commandListStyles.ItemShortcut as Styles,
  GroupLabel: commandListStyles.GroupLabel as Styles,
  Separator: commandListStyles.Separator as Styles,
  Empty: {
    margin: 0,
    padding: '0 1x',
    color: '#uni-text-soft',
  },
};

// A trigger has no label or description part here.
const {
  Label: _label,
  Description: _description,
  ...triggerLookStyles
} = buttonStyles;

/** The trigger, outside the dialog: a Button. */
export const commandPaletteTriggerStyles: Styles = triggerLookStyles;
