import type { Styles } from '@tenphi/tasty';

import { partButtonStyles } from '../shared/close';
import { fieldStackStyles } from '../shared/field';
import { boxButtonStyles } from '../shared/input';

/** A part on a row of its own: the first row holds two. */
const ROW = '1 / -1';

/**
 * Button's look for the trigger, a label that has no `data-pressed`: `:active`
 * tells it, from a press on the input over it too.
 */
const triggerButtonStyles: Styles = Object.fromEntries(
  Object.entries(partButtonStyles).map(([name, value]) => [
    name,
    typeof value === 'object' && value !== null
      ? Object.fromEntries(
          Object.entries(value).map(([state, at]) => [
            state.replace('@own(pressed)', '@own(:is(:active))'),
            at,
          ]),
        )
      : value,
  ]),
) as Styles;

/**
 * FileField: Field's column (`../shared/field.ts`), with the trigger as a
 * Button and what is chosen beside it. The files are boxes under them, 4
 * pixels apart, each with a quiet × at its end.
 *
 * The input lies over the trigger, and its text is out of sight, from the
 * page's first paint: UniAria writes the same inline, but a custom element's
 * markup is there before its scripts, and works.
 *
 * Typed `Styles`, not inferred: Button's states are built.
 */
export const fileFieldStyles: Styles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared field column
  ...fieldStackStyles,
  gridColumns: 'auto minmax(0, 1fr)',
  gap: '.5x 1x',

  Label: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared field text
    ...fieldStackStyles.Label,
    gridColumn: ROW,
  },
  Trigger: {
    // eslint-disable-next-line tasty/no-style-spread -- Button's look, on the part's own state
    ...triggerButtonStyles,
    position: 'relative',
    justifySelf: 'start',
    border: {
      '': '1bw #uni-border',
      invalid: '1bw #uni-danger-border',
      disabled: '1bw #uni-disabled-border',
      '@uni-forced-colors': '1bw ButtonText',
      '(@uni-forced-colors & disabled)': '1bw GrayText',
    },
    outline: {
      '': '0 #clear / 1bw',
      '@own(focus-visible)': '1ow #uni-accent-outline / 1bw',
      '@own(focus-visible) & invalid': '1ow #uni-danger-outline / 1bw',
      '@own(focus-visible) & @uni-forced-colors': '1ow Highlight / 1bw',
    },
    cursor: { '': 'pointer', 'disabled | readonly': 'default' },
  },
  Input: {
    position: 'absolute',
    inset: 0,
    boxSizing: 'border-box',
    inlineSize: '100%',
    blockSize: '100%',
    margin: 0,
    // Past the browser's own button.
    padding: 0,
    inlinePadding: '100% start',
    opacity: 0,
    cursor: 'inherit',
    overflow: 'hidden',
  },
  Value: {
    alignSelf: 'center',
    color: {
      '': '#uni-text-soft',
      disabled: '#uni-disabled-text',
      '@uni-forced-colors': 'CanvasText',
      '(@uni-forced-colors & disabled)': 'GrayText',
    },
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontSize: '$uni-font-size',
    lineHeight: '$uni-line-height',
    overflowWrap: 'anywhere',
  },

  List: {
    display: 'grid',
    hide: { '': false, '!:has(Item)': true },
    gap: '.5x',
    gridColumn: ROW,
    margin: 0,
    padding: 0,
    listStyle: 'none',
  },
  Item: {
    display: 'flex',
    alignItems: 'center',
    gap: '1x',
    boxSizing: 'border-box',
    // eslint-disable-next-line tasty/consistent-token-usage -- WCAG 2.5.8 counts CSS pixels, whatever the root font size
    blockSize: 'min max(24px, $uni-control-height)',
    padding: '(.5x - 1bw) (1x - 1bw)',
    radius: '1r',
    fill: { '': '#uni-surface', disabled: '#uni-disabled-surface' },
    border: {
      '': '1bw #uni-border',
      disabled: '1bw #uni-disabled-border',
      '@uni-forced-colors & disabled': '1bw GrayText',
    },
    color: {
      '': '#uni-text',
      disabled: '#uni-disabled-text',
      '@uni-forced-colors & disabled': 'GrayText',
    },
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontSize: '$uni-font-size',
    lineHeight: '$uni-line-height',
    overflowWrap: 'anywhere',
  },
  Remove: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared quiet button
    ...boxButtonStyles,
    inlineMargin: 'auto 0',
  },
  Clear: {
    // eslint-disable-next-line tasty/no-style-spread -- Button's look, on the part's own state
    ...partButtonStyles,
    // Set only while shown: UniAria hides it with `hidden`.
    display: { '': false, '!@own([hidden])': 'inline-flex' },
    // Only on the flex box: on another, Tasty turns a gap into margins.
    gap: { '': false, '!@own([hidden])': '.5x' },
    gridColumn: ROW,
    justifySelf: 'start',
  },

  Description: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared field text
    ...fieldStackStyles.Description,
    gridColumn: ROW,
  },
  Error: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared field text
    ...fieldStackStyles.Error,
    gridColumn: ROW,
  },
};
