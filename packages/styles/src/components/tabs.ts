import type { Styles } from '@tenphi/tasty';

import { fieldLabelStyles } from '../shared/field';

/**
 * Tabs, as UI Kit's default tabs: a row of tabs 8 pixels apart and 8 in
 * from the list's ends, over a border that sets the list off from the
 * panels, the shown panel under it. A tab is a control-height row of soft
 * text at weight 500, a 4-pixel margin above and below, lighter under the
 * pointer and darker pressed; the tab shown takes the accent's text and a
 * 2-pixel line in it along the list's border, where UI Kit's indicator
 * slides between tabs (Tabs spec, Resolved questions 6). Vertical, the list
 * is a column at the start, its border and the line at its inline end, and
 * the panels beside it. The label goes above the list.
 *
 * The list scrolls along its axis, so the ring is drawn inside the tab and
 * the line inside the list's padding, where neither is clipped. The line is
 * the tab's `::after`, a border in the tab's text color, switched with
 * `--uni-tab-indicator` (a pseudo-element has no state of its own, spec:
 * Tasty gaps 15); in forced colors it is the system's text color, which
 * tells the tab shown apart. Panels set no `display`: UniAria hides them
 * with `hidden`.
 */
export const tabsStyles = {
  display: 'grid',
  gridColumns: {
    '': 'minmax(0, 1fr)',
    'orientation=vertical': 'auto minmax(0, 1fr)',
  },
  alignItems: 'start',
  gap: '1x 2x',

  // Every part carries the tabs' state attributes, so the parts read
  // their own: a root's orientation would also reach the parts of tabs
  // nested in one of its panels.
  Label: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared field text
    ...fieldLabelStyles,
    gridColumn: { '': false, '@own(orientation=vertical)': '1' },
  },
  List: {
    display: 'flex',
    flow: { '': 'row', '@own(orientation=vertical)': 'column' },
    gridColumn: { '': false, '@own(orientation=vertical)': '1' },
    gap: { '': '1x', '@own(orientation=vertical)': '.5x' },
    padding: { '': '0 1x', '@own(orientation=vertical)': '.5x' },
    blockBorder: {
      '': '1bw #uni-border end',
      '@own(orientation=vertical)': false,
    },
    inlineBorder: {
      '': false,
      '@own(orientation=vertical)': '1bw #uni-border end',
    },
    overflow: {
      '': 'auto hidden',
      '@own(orientation=vertical)': 'hidden auto',
    },
  },
  Tab: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    flexShrink: 0,
    boxSizing: 'border-box',
    // eslint-disable-next-line tasty/consistent-token-usage -- WCAG 2.5.8 counts CSS pixels, whatever the root font size
    blockSize: 'min max(24px, $uni-control-height)',
    margin: { '': '.5x 0', '@own(orientation=vertical)': 0 },
    padding: '(($uni-control-height - $uni-line-height) / 2) 1.5x',
    border: '0 #clear',
    radius: '1r',
    fill: {
      '': '#clear',
      '@own(hovered)': '#uni-surface-hover',
      '@own(pressed)': '#uni-surface-pressed',
    },
    color: {
      '': '#uni-text-soft',
      '@own(selected)': '#uni-accent-text',
      '@own(disabled)': '#uni-disabled-text',
      '@uni-forced-colors': 'CanvasText',
      '(@uni-forced-colors & @own(disabled))': 'GrayText',
    },
    outline: {
      '': '0 #clear / (-1ow)',
      '@own(focus-visible)': '1ow #uni-accent-outline / (-1ow)',
      '@own(focus-visible) & @uni-forced-colors': '1ow Highlight / (-1ow)',
    },
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets: the type follows the page
    fontFamily: 'inherit',
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontSize: '$uni-font-size',
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontWeight: '500',
    lineHeight: '$uni-line-height',
    whiteSpace: 'nowrap',
    cursor: { '': 'pointer', '@own(disabled)': 'default' },
    transition: {
      '': 'fill $uni-transition, color $uni-transition',
      '@uni-reduced-motion': false,
    },

    '$uni-tab-indicator': { '': 'none', '@own(selected)': '""' },
    // The line's place and edge, from the tab's own orientation, since a
    // pseudo-element has no state of its own.
    '$uni-tab-line-inline-inset': {
      '': '0',
      '@own(orientation=vertical)': 'auto (-.5x)',
    },
    '$uni-tab-line-block-inset': {
      '': 'auto (-.5x)',
      '@own(orientation=vertical)': '0',
    },
    '$uni-tab-line-block-size': {
      '': '0',
      '@own(orientation=vertical)': 'auto',
    },
    '$uni-tab-line-inline-size': {
      '': 'auto',
      '@own(orientation=vertical)': '0',
    },
    '$uni-tab-line-block-width': {
      '': '1ow',
      '@own(orientation=vertical)': '0',
    },
    '$uni-tab-line-inline-width': {
      '': '0',
      '@own(orientation=vertical)': '1ow',
    },

    // The line along the list's border: under the tab, through its margin,
    // or at its inline end, through the list's padding.
    '&::after': {
      content: '$uni-tab-indicator',
      position: 'absolute',
      inlineInset: '$uni-tab-line-inline-inset',
      blockInset: '$uni-tab-line-block-inset',
      blockSize: '$uni-tab-line-block-size',
      inlineSize: '$uni-tab-line-inline-size',
      blockBorder: '$uni-tab-line-block-width #current end',
      inlineBorder: '$uni-tab-line-inline-width #current end',
      pointerEvents: 'none',
    },
  },
  Panel: {
    gridColumn: { '': false, '@own(orientation=vertical)': '2' },
  },
} satisfies Styles;
