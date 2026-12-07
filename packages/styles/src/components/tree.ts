import type { Styles } from '@tenphi/tasty';

import { itemDescriptionStyles, itemLabelStyles } from '../shared/item';
import { checkMarkStyles } from '../shared/marks';
import {
  forcedHighlight,
  optionPartStyles,
  optionStyles,
} from '../shared/option';

/**
 * A row the tree marks: selected without a checkbox, or the current page's,
 * as UI Kit's tree marks its selected row.
 */
const marked = '(@own(selected) & !@own(checkable)) | @own(current)';

/** A row that shows the hover fill, under the focus, the pointer or a press. */
const HIGHLIGHTED =
  '(@own(focused) | @own(hovered) | @own(pressed)) & !@own(disabled)';

const HIGHLIGHT = forcedHighlight(HIGHLIGHTED);

/** A part of such a row, its checkbox. */
const IN_HIGHLIGHTED_ROW =
  '@own(:is(:is([data-focused], [data-hovered], [data-pressed]):not([data-disabled]) > *))';

/** Room for the toggle before a leaf's text: its target less a half gap. */
const TOGGLE_ROOM = '2.5x';

/** A branch's padding before its toggle: a gap, and the room per level. */
const BRANCH_INDENT = `(1x + (var(--tree-level, 1) - 1) * ${TOGGLE_ROOM})`;

/** A leaf's: a branch's, and the toggle's room. */
const LEAF_INDENT = `(1x + (var(--tree-level, 1) - 1) * ${TOGGLE_ROOM} + ${TOGGLE_ROOM})`;

/**
 * Tree: no box of its own, as UI Kit's tree, and rows drawn as an option's
 * (`../shared/option.ts`), indented by their level (`--tree-level`, which
 * UniAria writes) 2.5 gaps a level, as UI Kit's. A leaf keeps the
 * toggle's room, so its text lines up with a branch's. A selected row, and
 * the current page's, take the option's accent fill without its check (but
 * under forced colors, which drop the fill, and take the system's highlight
 * for the row under the focus or the pointer); a checked row keeps the row's
 * colors, since its checkbox shows it. A row's grid exists only while it
 * isn't `hidden`, which closed rows are.
 *
 * The toggle is a chevron that points at the reading direction's end
 * while closed and down while open, turning linearly. The checkbox is
 * Checkbox's box, with its check or dash on its own pseudo-element each,
 * switched by custom properties, since Tasty writes a part's own state
 * after its pseudo-element (`../shared/option.ts`).
 */
export const treeStyles = {
  display: 'block',
  margin: 0,
  padding: 0,
  listStyle: 'none',
  radius: '1r',
  outline: {
    '': '0 #clear / 1bw',
    // The tree itself takes focus only while it is empty.
    'focus-visible & empty': '1ow #uni-accent-outline / 1bw',
    'focus-visible & empty & @uni-forced-colors': '1ow Highlight / 1bw',
  },

  Item: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared row, the same as an option's
    ...optionStyles,
    // The level is UniAria's, on the row: a leaf adds the toggle's room.
    // Forced colors drop the fill, so a marked row shows the option's
    // check there, with the option's room for it at the end.
    inlinePadding: {
      '': `${LEAF_INDENT} 1x`,
      '@own(branch)': `${BRANCH_INDENT} 1x`,
      '@uni-forced-colors': `${LEAF_INDENT} 2.5x`,
      '@own(branch) & @uni-forced-colors': `${BRANCH_INDENT} 2.5x`,
    },
    fill: {
      '': '#clear',
      '@own(focused) | @own(hovered)': '#uni-surface-hover',
      '@own(pressed)': '#uni-surface-pressed',
      [marked]: '#uni-accent-surface',
      [`(${marked}) & (@own(focused) | @own(hovered))`]:
        '#uni-accent-surface-hover',
      [`(${marked}) & @own(pressed)`]: '#uni-accent-surface-pressed',
      '@own(disabled)': '#clear',
      [HIGHLIGHT]: 'Highlight',
    },
    color: {
      '': '#uni-text',
      [marked]: '#uni-accent-text',
      '@own(disabled)': '#uni-disabled-text',
      '@uni-forced-colors': 'CanvasText',
      '(@uni-forced-colors & @own(disabled))': 'GrayText',
      [HIGHLIGHT]: 'HighlightText',
    },
    forcedColorAdjust: { '': 'auto', [HIGHLIGHT]: 'none' },
    textDecoration: 'none',
    display: { '': false, '!@own([hidden])': 'grid' },
    gridColumns:
      '[toggle] auto [check] auto [label] minmax(0, 1fr) [extras] auto',
    gridRows: { '': 'auto', '@own(:has(> ItemDescription))': 'auto auto' },
    alignItems: 'center',
    cursor: {
      '': 'pointer',
      '@own(loading)': 'progress',
      '@own(disabled)': 'default',
    },

    // The option's check stays off: a checkbox or the fill shows a mark,
    // but for the fill under forced colors.
    '$uni-option-mark': {
      '': 'none',
      [`(${marked}) & @uni-forced-colors`]: '""',
    },
  },
  ItemLabel: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared item label
    ...itemLabelStyles,
  },
  ItemDescription: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared item description
    ...itemDescriptionStyles,
    gridColumn: 'label',
    color: {
      '': '#uni-text-soft',
      '@own(:is([data-disabled] > *))': 'inherit',
    },
  },
  ItemExtras: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared extras of an option
    ...optionPartStyles.OptionExtras,
  },
  ItemToggle: {
    display: 'grid',
    placeItems: 'center',
    gridColumn: 'toggle',
    gridRow: '1 / -1',
    // A 24-pixel target (WCAG 2.5.8) that reaches into the row's padding
    // by half a gap, so it takes the toggle's room and keeps the row's
    // height.
    inlineSize: 'fixed 3x',
    blockSize: 'fixed 3x',
    inlineMargin: '-.5x start',
    blockMargin: '-.5x',

    // A chevron: two borders of a 6-pixel square, turned to point.
    '&::before': {
      content: '""',
      boxSizing: 'border-box',
      inlineSize: 'fixed .375rem',
      blockSize: 'fixed .375rem',
      border: '1.5bw #current right bottom',
      rotate: '$uni-tree-turn',
      transition: {
        '': 'rotate $uni-transition linear',
        '@uni-reduced-motion': false,
      },
    },
    '$uni-tree-turn': {
      '': '-45deg',
      '@own(:dir(rtl))': '135deg',
      '@own(expanded)': '45deg',
    },
  },
  ItemCheckbox: {
    position: 'relative',
    display: 'grid',
    placeItems: 'center',
    gridColumn: 'check',
    gridRow: '1 / -1',
    boxSizing: 'border-box',
    // Checkbox's 14-pixel box.
    inlineSize: 'fixed (2x - 2bw)',
    blockSize: 'fixed (2x - 2bw)',
    inlineMargin: '.5x end',
    radius: '.5r',
    fill: {
      '': '#uni-surface',
      '@own(selected) | @own(indeterminate)': '#uni-accent-fill',
      '@own(disabled)': '#uni-disabled-surface',
      '(@own(selected) | @own(indeterminate)) & @own(disabled)':
        '#uni-disabled-fill',
      '@uni-forced-colors': 'Canvas',
      '(@own(selected) | @own(indeterminate)) & @uni-forced-colors':
        'Highlight',
      '(@own(selected) | @own(indeterminate)) & @own(disabled) & @uni-forced-colors':
        'GrayText',
    },
    border: {
      '': '1bw #uni-border',
      '@own(selected) | @own(indeterminate)': '1bw #uni-accent-fill',
      '@own(disabled)': '1bw #uni-disabled-border',
      '(@own(selected) | @own(indeterminate)) & @own(disabled)':
        '1bw #uni-disabled-fill',
      '@uni-forced-colors': '1bw CanvasText',
      '(@own(selected) | @own(indeterminate)) & @uni-forced-colors':
        '1bw Highlight',
      // Its row's highlight is its own fill: the edge takes the text's.
      [`(@own(selected) | @own(indeterminate)) & @uni-forced-colors & ${IN_HIGHLIGHTED_ROW}`]:
        '1bw HighlightText',
      '(@uni-forced-colors & @own(disabled))': '1bw GrayText',
    },
    color: {
      '': '#uni-accent-fill-text',
      '@own(disabled)': '#uni-disabled-fill-text',
      '@uni-forced-colors': 'HighlightText',
      '(@uni-forced-colors & @own(disabled))': 'Canvas',
    },
    // Every color is set for forced colors too, the marks' included.
    forcedColorAdjust: { '': 'auto', '@uni-forced-colors': 'none' },
    transition: {
      '': 'fill $uni-transition, border $uni-transition',
      '@uni-reduced-motion': false,
    },

    '$uni-tree-check': { '': 'none', '@own(selected)': '""' },
    '$uni-tree-dash': { '': 'none', '@own(indeterminate)': '""' },

    // Out of the flow, still centered by the grid.
    '&::before': {
      // eslint-disable-next-line tasty/no-style-spread -- the shared check
      ...checkMarkStyles,
      content: '$uni-tree-check',
      position: 'absolute',
      inlineSize: 'fixed .25rem',
      blockSize: 'fixed .5rem',
      blockMargin: '-.125rem start',
      border: '2bw #current right bottom',
      rotate: '45deg',
    },
    '&::after': {
      content: '$uni-tree-dash',
      position: 'absolute',
      boxSizing: 'border-box',
      inlineSize: 'fixed .5rem',
      blockSize: 'fixed 0',
      border: '2bw #current bottom',
    },
  },
  Empty: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared empty state
    ...optionPartStyles.Empty,
  },
} satisfies Styles;
