import type { Styles } from '@tenphi/tasty';

import {
  itemDescriptionStyles,
  itemLabelStyles,
  smallTextStyles,
} from './item';

/**
 * An option, as UI Kit's items: one control-height row of soft text, 8
 * pixels inside its edge, lighter under the pointer or the focus, darker
 * pressed, and the accent theme once selected, with a check at its end
 * (the text or the mark on a fill identifies it, spec: Tokens → Colors).
 * The ring is drawn inside it, so neighbors and the scrolling list don't
 * cover or clip it. Read-only lists take no hover or press feedback. Its
 * text takes one line and ends in an ellipsis; with an `optionLabel`, it
 * is the item grid (`./item.ts`), its extras before the check.
 *
 * No margins: a virtualized list positions options absolutely, so the
 * spacing is inside each, and `inset-inline-end` gives a positioned option
 * the list's width. Its grid's `display` is set only while it isn't
 * `hidden`, which Combobox hides filtered options with. In forced colors
 * the system paints every fill as the canvas, so the check alone shows
 * the selection, and the row the hover fill marks takes the system's
 * highlight instead (`forcedHighlight`).
 *
 * The check is `::after`, drawn as Checkbox's (`./marks.ts`), and the
 * option switches it with `--uni-option-mark`: Tasty writes an own state
 * after the pseudo-element (`::after:where([data-selected])`), where it
 * never matches.
 */

/**
 * An option that shows the hover or pressed fill: under the focus, or
 * under the pointer or a press where the list isn't read-only, unless it is
 * disabled.
 */
const OPTION_HIGHLIGHTED =
  '(@own(focused) | ((@own(hovered) | @own(pressed)) & !readonly)) & !@own(disabled)';

/**
 * A row under forced colors while `highlighted`, a row's state that shows
 * its hover fill. The system paints that fill as the canvas, so the row
 * takes the system's `Highlight` with its `HighlightText`, as native lists
 * and menus mark the row under the focus or the pointer. While highlighted
 * it stops following the system's colors (`forced-color-adjust: none`), or
 * Chromium paints the canvas behind its text, and every color it shows is
 * a system color: its marks draw in `currentcolor`, and the focus ring is
 * the highlight's text color, a ring's width in from the edge so the
 * highlight shows around it. Only then: the other rows, and
 * what the consumer puts in them, keep the system's colors.
 */
export function forcedHighlight(highlighted: string): string {
  return `(${highlighted}) & @uni-forced-colors`;
}

const HIGHLIGHT = forcedHighlight(OPTION_HIGHLIGHTED);

export const optionStyles = {
  position: 'relative',
  inlineInset: '0 end',
  boxSizing: 'border-box',
  // eslint-disable-next-line tasty/consistent-token-usage -- WCAG 2.5.8 counts CSS pixels, whatever the root font size
  blockSize: 'min max(24px, $uni-control-height)',
  margin: 0,
  padding: '(($uni-control-height - $uni-line-height) / 2) 1x',
  // Room for the check at the end, half a gap from the text.
  inlinePadding: '1x 2.5x',
  radius: '1r',
  fill: {
    '': '#clear',
    '@own(focused) | (@own(hovered) & !readonly)': '#uni-surface-hover',
    '@own(pressed) & !readonly': '#uni-surface-pressed',
    '@own(selected)': '#uni-accent-surface',
    '@own(selected) & (@own(focused) | (@own(hovered) & !readonly))':
      '#uni-accent-surface-hover',
    '@own(selected) & @own(pressed) & !readonly': '#uni-accent-surface-pressed',
    '@own(disabled)': '#clear',
    [HIGHLIGHT]: 'Highlight',
  },
  color: {
    '': '#uni-text-soft',
    '@own(selected)': '#uni-accent-text',
    '@own(disabled)': '#uni-disabled-text',
    '@uni-forced-colors': 'CanvasText',
    '(@uni-forced-colors & @own(disabled))': 'GrayText',
    [HIGHLIGHT]: 'HighlightText',
  },
  outline: {
    '': '0 #clear / (-1ow)',
    '@own(focus-visible)': '1ow #uni-accent-outline / (-1ow)',
    '@own(focus-visible) & @uni-forced-colors': '1ow Highlight / (-1ow)',
    [`@own(focus-visible) & ${HIGHLIGHT}`]: '1ow HighlightText / (-2ow)',
  },
  forcedColorAdjust: { '': 'auto', [HIGHLIGHT]: 'none' },
  // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets: the type follows the page
  fontFamily: 'inherit',
  // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
  fontSize: '$uni-font-size',
  lineHeight: '$uni-line-height',
  textOverflow: 'ellipsis',
  display: {
    '': false,
    '@own(:has(> OptionLabel)) & !@own([hidden])': 'grid',
  },
  gridColumns: '[icon] auto [label] minmax(0, 1fr) [suffix] auto [extras] auto',
  // Explicit, or what spans an empty second row grows it.
  gridRows: { '': 'auto', '@own(:has(> OptionDescription))': 'auto auto' },
  alignItems: 'center',
  cursor: { '': 'pointer', '@own(disabled) | readonly': 'default' },
  transition: {
    '': 'fill $uni-transition, color $uni-transition',
    '@uni-reduced-motion': false,
  },

  '$uni-option-mark': { '': 'none', '@own(selected)': '""' },

  '&::after': {
    content: '$uni-option-mark',
    position: 'absolute',
    // Centered 1.25rem from the end, as far from the edge as the text.
    inlineInset: '(1x + .125rem) end',
    blockInset: '(50% - .3125rem) start',
    boxSizing: 'border-box',
    inlineSize: 'fixed .25rem',
    blockSize: 'fixed .5rem',
    border: '2bw #current right bottom',
    rotate: '45deg',
  },
} satisfies Styles;

/**
 * The letters a consumer marks in an option's text, Autocomplete's and
 * Combobox's `optionText` (a `<mark>` per match, from `matchSegments()`):
 * bold while the text matched, and in the option's own colors, so a mark
 * reads on a selected option's fill and under forced colors alike. While
 * it didn't (`data-matched` absent, as once the filter shows every
 * option), a mark not rendered again is plain text. Bold is weight 600,
 * as every bold text here: the package has no weight tokens.
 */
export const optionMatchStyles = {
  $: 'OptionText mark',
  fill: '#clear',
  color: '#current',
  // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
  fontWeight: { '': false, '@own(:is(OptionText[data-matched] *))': '600' },
} satisfies Styles;

/**
 * The option and the parts around it, as Listbox, Select and Combobox
 * share them: an option's label over its description, a group's label 8
 * pixels above its options, and the empty state in the option's place, in
 * soft text. The group itself takes nothing, and no part that UniAria
 * hides sets `display`.
 */
export const optionPartStyles = {
  Option: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared option, the same in every list
    ...optionStyles,
  },
  OptionLabel: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared item label
    ...itemLabelStyles,
  },
  // The option's color: soft, the accent's once selected, or disabled.
  OptionDescription: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared item description
    ...itemDescriptionStyles,
  },
  OptionExtras: {
    display: 'flex',
    alignItems: 'center',
    gap: '.5x',
    gridColumn: 'extras',
    gridRow: '1 / -1',
    inlineMargin: '.5x start',
  },
  // The element before the label and the one after it (`./item.ts`).
  OptionItem: {
    $: 'Option>*',
    gridColumn: {
      '': false,
      '@own(:has(~ OptionLabel))': 'icon',
      '@own(:is(OptionLabel ~ *)) & !@own(:is(OptionDescription, OptionExtras))':
        'suffix',
    },
    gridRow: {
      '': false,
      '@own(:has(~ OptionLabel)) | (@own(:is(OptionLabel ~ *)) & !@own(:is(OptionDescription, OptionExtras)))':
        '1 / -1',
    },
    inlineMargin: {
      '': false,
      '@own(:has(~ OptionLabel))': '.5x end',
      '@own(:is(OptionLabel ~ *)) & !@own(:is(OptionDescription, OptionExtras))':
        '.5x start',
    },
  },
  // UI Kit's section heading: small capitals in weight 600.
  GroupLabel: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared small text
    ...smallTextStyles,
    display: 'block',
    padding: '1x 1x .5x',
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontWeight: '600',
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    letterSpacing: '.01em',
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    textTransform: 'uppercase',
  },
  Empty: {
    margin: 0,
    padding: '(($uni-control-height - $uni-line-height) / 2) 1x',
    color: {
      '': '#uni-text-soft',
      disabled: '#uni-disabled-text',
      '@uni-forced-colors': 'CanvasText',
      '(@uni-forced-colors & disabled)': 'GrayText',
    },
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontSize: '$uni-font-size',
    lineHeight: '$uni-line-height',
  },
} satisfies Styles;
