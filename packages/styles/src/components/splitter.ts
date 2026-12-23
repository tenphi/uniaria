import type { Styles } from '@tenphi/tasty';

/**
 * Splitter, after UI Kit's layout panel handle: a hairline between the
 * panels in the border color, the accent's border while the pointer is
 * over it or drags it, and the focus ring around it on keyboard focus.
 * The line is the handle's border on a box of no size, so forced colors
 * keep it; there it turns `Highlight` in use. Disabled, it takes the
 * disabled theme's border (`GrayText` under forced colors).
 *
 * Nothing here widens the line for the pointer or sets a cursor: UniAria's
 * hit area takes the presses around it, and its cursor shows on the whole
 * page (Splitter spec, Hit area and cursor). Panels scroll their content, so
 * a panel collapsed to nothing shows none of it, and ease their size when a
 * key or a collapse changes it, never while a drag is on. UniAria writes the
 * layout itself inline: nothing here sizes a panel.
 */
export const splitterStyles = {
  userSelect: { '': false, dragging: 'none' },

  // Every part carries the splitter's state attributes, so the parts read
  // their own: a root's state would also reach the parts of a splitter
  // nested in one of its panels.
  Panel: {
    overflow: 'auto',
    transition: {
      '': 'flex-grow $uni-transition',
      '@own(dragging) | @uni-reduced-motion': false,
    },
  },
  Handle: {
    position: 'relative',
    zIndex: 1,
    flexGrow: 0,
    flexShrink: 0,
    boxSizing: 'content-box',
    // No size along the axis, the line being its border; across it, the
    // splitter's, which a fixed size would override.
    inlineSize: { '': 0, '@own(orientation=vertical)': false },
    blockSize: { '': false, '@own(orientation=vertical)': 0 },
    alignSelf: 'stretch',
    inlineBorder: {
      '': '1bw #uni-border start',
      '@own(hovered) | @own(dragging)': '1bw #uni-accent-border start',
      '@own(disabled)': '1bw #uni-disabled-border start',
      '@uni-forced-colors': '1bw CanvasText start',
      '@uni-forced-colors & (@own(hovered) | @own(dragging))':
        '1bw Highlight start',
      '@uni-forced-colors & @own(disabled)': '1bw GrayText start',
      '@own(orientation=vertical)': false,
    },
    blockBorder: {
      '': false,
      '@own(orientation=vertical)': '1bw #uni-border start',
      '@own(orientation=vertical) & (@own(hovered) | @own(dragging))':
        '1bw #uni-accent-border start',
      '@own(orientation=vertical) & @own(disabled)':
        '1bw #uni-disabled-border start',
      '@own(orientation=vertical) & @uni-forced-colors': '1bw CanvasText start',
      '@own(orientation=vertical) & @uni-forced-colors & (@own(hovered) | @own(dragging))':
        '1bw Highlight start',
      '@own(orientation=vertical) & @uni-forced-colors & @own(disabled)':
        '1bw GrayText start',
    },
    outline: {
      '': '0 #clear',
      '@own(focus-visible)': '1ow #uni-accent-outline',
      '@own(focus-visible) & @uni-forced-colors': '1ow Highlight',
    },
    transition: {
      '': 'border $uni-transition',
      '@uni-reduced-motion': false,
    },
  },
} satisfies Styles;
