import type { Styles } from '@tenphi/tasty';

import {
  itemDescriptionStyles,
  itemExtrasStyles,
  itemLabelStyles,
} from '../shared/item';
import { buttonFrameStyles, buttonItemStyles } from './button';
import { dialogStyles } from './dialog';

/**
 * Drawer, as Dialog's panel at an edge of the screen: as wide as the screen up
 * to 40rem at the bottom and the top, 22.5rem wide and as tall as the screen
 * at the sides, with round corners on the side that faces the page. With
 * `side: 'none'` it is Dialog, its motion included.
 *
 * UniAria moves it, so nothing here transitions its `translate`; its backdrop
 * fades with `--drawer-progress`, under a finger too. Under reduced motion it
 * doesn't move and fades instead. The handle is a 36 by 4 pixel bar in a
 * taller area to drag, along the edge that faces the page; a drawer from the
 * side has none, and drags from anywhere.
 *
 * Typed `Styles`, as Dialog's.
 */
export const drawerStyles: Styles = {
  // eslint-disable-next-line tasty/no-style-spread -- Dialog's panel
  ...dialogStyles,
  inlineSize: {
    '': 'min(18rem, (100dvw - 8x)) 22.5rem (100dvw - 8x)',
    'side=bottom | side=top': 'min(100dvw, 40rem)',
    'side=start | side=end': 'initial 22.5rem (100dvw - 6x)',
  },
  blockSize: {
    '': 'initial fit-content (100dvh - 8x)',
    'side=bottom | side=top': 'initial fit-content (100dvh - 4x)',
    'side=start | side=end': '100dvh 100dvh',
  },
  margin: {
    '': 'auto',
    'side=bottom': 'auto auto 0 auto',
    'side=top': '0 auto auto auto',
  },
  // eslint-disable-next-line tasty/prefer-shorthand-property -- the sides follow the writing direction
  marginInline: {
    '': false,
    'side=start': '0 auto',
    'side=end': 'auto 0',
  },
  radius: {
    '': '(1r + .5x)',
    'side=bottom': '(1r + .5x) (1r + .5x) 0 0',
    'side=top': '0 0 (1r + .5x) (1r + .5x)',
    'side=start | side=end': 0,
  },
  opacity: {
    '': 1,
    '(entering | exiting) & (!side | @uni-reduced-motion)': 0,
  },
  translate: {
    '': false,
    '!side': 'none',
    '!side & (entering | exiting)': '0 -3x',
  },
  transition: {
    '': false,
    '!side':
      'opacity $uni-dialog-transition linear, translate $uni-dialog-transition $uni-dialog-easing',
    '@uni-reduced-motion': false,
    'side & @uni-reduced-motion': 'opacity $uni-dialog-transition linear',
  },

  '&::backdrop': {
    '$drawer-progress': 'inherit',
    fill: '#uni-backdrop',
    opacity: {
      '': 1,
      side: '$drawer-progress',
      '(entering | exiting) & (!side | @uni-reduced-motion)': 0,
    },
    transition: {
      '': false,
      '!side': 'opacity $uni-dialog-transition linear',
      '@uni-reduced-motion': false,
      'side & @uni-reduced-motion': 'opacity $uni-dialog-transition linear',
    },
  },

  Handle: {
    hide: { '': true, 'side=bottom | side=top': false },
    display: 'grid',
    placeItems: 'center',
    flexShrink: 0,
    blockSize: '3x',
    // Along the edge that faces the page.
    order: { '': 0, 'side=top': 1 },
    margin: {
      '': '-1.5x -1.5x 0 -1.5x',
      'side=top': '0 -1.5x -1.5x -1.5x',
    },
    cursor: { '': 'grab', dragging: 'grabbing', 'drag-disabled': 'default' },

    '&::before': {
      content: '""',
      inlineSize: '4.5x',
      blockSize: '.5x',
      radius: 'round',
      fill: {
        '': '#uni-text-soft',
        // Forced colors drop a fill, and the bar is nothing else.
        '@uni-forced-colors': 'CanvasText',
        '@uni-forced-colors & drag-disabled': 'GrayText',
      },
    },
  },
};

/** The trigger and its parts, outside the drawer: a Button, as Dialog's. */
export const drawerTriggerStyles = buttonItemStyles({
  label: '[data-uni-part="drawer-trigger-label"]',
  description: '[data-uni-part="drawer-trigger-description"]',
});
export const drawerTriggerLabelStyles = itemLabelStyles;
export const drawerTriggerDescriptionStyles = itemDescriptionStyles;
export const drawerTriggerFrameStyles = buttonFrameStyles;
export const drawerTriggerExtrasStyles = itemExtrasStyles;
