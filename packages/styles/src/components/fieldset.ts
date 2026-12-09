import type { Styles } from '@tenphi/tasty';

import { fieldDescriptionStyles } from '../shared/field';

/**
 * A `<legend>` part, which the browser renders on the set's border, out of
 * its grid: the root's gap doesn't reach it, so its own margin does.
 */
const RENDERED_LEGEND = '@own(:is(legend))';

/**
 * Fieldset: the fields of a set in a column 16 pixels apart, as UI Kit's
 * form spaces them, under the legend as a heading (UI Kit's 16/22 `h5`)
 * 8 pixels above what follows it. The description is a field's, between
 * the legend and the fields. The browser's own look for a `<fieldset>`
 * goes: its margin, padding and border, and its minimum width, so the set
 * narrows with the page as a field does. A disabled set, by its own
 * `isDisabled`, by a set around it, or by its native `disabled` before a
 * custom element upgrades, dims its legend and description; the fields
 * dim themselves, and a control in the legend keeps its own colors and
 * size, though it takes the legend's weight unless it sets its own.
 */
export const fieldsetStyles = {
  display: 'grid',
  gridColumns: 'minmax(0, 1fr)',
  gap: '2x',
  inlineSize: 'min 0',
  margin: 0,
  padding: 0,
  border: '0 #clear',

  Legend: {
    // A `<legend>` sits out of the grid, so its margin is the whole gap to
    // what follows; any other element takes the root's gap less its own.
    blockMargin: { '': '0 (-1x)', [RENDERED_LEGEND]: '0 1x' },
    padding: 0,
    color: {
      '': '#uni-text',
      '@uni-disabled': '#uni-disabled-text',
      '@uni-forced-colors': 'CanvasText',
      '(@uni-forced-colors & @uni-disabled)': 'GrayText',
    },
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontSize: '1rem',
    lineHeight: '1.375rem',
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontWeight: '600',
  },
  Description: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared field text
    ...fieldDescriptionStyles,
    color: {
      '': '#uni-text-soft',
      '@uni-disabled': '#uni-disabled-text',
      '@uni-forced-colors': 'CanvasText',
      '(@uni-forced-colors & @uni-disabled)': 'GrayText',
    },
  },
} satisfies Styles;
