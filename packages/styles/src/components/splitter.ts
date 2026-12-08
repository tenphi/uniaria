import type { Styles } from '@tenphi/tasty';

/**
 * Splitter, after UI Kit's layout panel handle: a hairline between the
 * panels in the border color, the accent's border while the pointer is
 * over it or drags it, and the focus ring around it on keyboard focus.
 * The line is the handle's border on a box of no size, so forced colors
 * keep it; there it turns `Highlight` in use. Disabled, it takes the
 * disabled theme's border (`GrayText` under forced colors) and the default
 * cursor, as other controls show disabled.
 *
 * The handle is what the pointer presses, so a `::before` widens it to 8
 * pixels across, centered on the line, and to 24 under a coarse pointer
 * (WCAG 2.5.8), over the panels' edges; a disabled handle, the splitter's
 * or one on its own, keeps only the line. The cursor is the resize one on
 * the handle, and on the whole splitter while a drag is on. Panels scroll
 * their content, so a panel collapsed to nothing shows none of it, and
 * ease their size when a key or a collapse changes it, never while a drag
 * is on. UniAria writes the layout itself inline: nothing here sizes a
 * panel.
 */
export const splitterStyles = {
  cursor: {
    '': false,
    dragging: 'col-resize',
    'dragging & orientation=vertical': 'row-resize',
  },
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
    cursor: {
      '': 'col-resize',
      '@own(orientation=vertical)': 'row-resize',
      '@own(disabled)': 'default',
    },
    transition: {
      '': 'border $uni-transition',
      '@uni-reduced-motion': false,
    },

    // The area a press reaches, centered on the line. A pseudo-element has
    // no state of its own, so the handle sets its insets. A disabled handle
    // takes no press, so it leaves the panels' edges to them.
    '$uni-handle-inline-inset': {
      '': '-4px',
      '@uni-coarse-pointer': '-12px',
      '@own(orientation=vertical) | @own(disabled)': '0',
    },
    '$uni-handle-block-inset': {
      '': '0',
      '@own(orientation=vertical)': '-4px',
      '@own(orientation=vertical) & @uni-coarse-pointer': '-12px',
      '@own(disabled)': '0',
    },
    '&::before': {
      content: '""',
      position: 'absolute',
      inlineInset: '$uni-handle-inline-inset',
      blockInset: '$uni-handle-block-inset',
    },
  },
} satisfies Styles;
