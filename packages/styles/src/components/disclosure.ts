import type { Styles } from '@tenphi/tasty';

import { chevronStyles } from '../shared/marks';

/**
 * Disclosure, as UI Kit's default shape: no border or fill of its own, a
 * trigger with the item look of UI Kit's `header` item (a quiet button the
 * width of the row), and the panel under it. The trigger's chevron sits at
 * its end and points up while expanded, as Select's does, so it needs no
 * mirroring in right-to-left text. The trigger's focus ring is drawn
 * inside it, so an outer panel, which clips, keeps a nested trigger's.
 *
 * The panel's height follows `--panel-height`, which UniAria measures, and
 * eases in `$uni-overlay-transition`, UI Kit's `$disclosure-transition`.
 * It clips its content, so a closed findable panel
 * (`hidden="until-found"`, which the browser hides by skipping its content,
 * not by `display: none`) shows nothing (Disclosure spec, Styling tokens).
 * It has no block padding, which would show while it is closed, and sets
 * no `display`: UniAria hides it with `hidden`. Its content lines up with
 * the trigger's text.
 *
 * Every part carries the disclosure's state attributes, so the parts read
 * their own: a root's `expanded` would also reach the parts of a
 * disclosure nested in its panel.
 */
export const disclosureStyles = {
  display: 'flex',
  flow: 'column',
  // A panel holding a wide table or code block takes the width it is given.
  inlineSize: 'min 0',

  // The trigger's heading and its extras, side by side.
  TriggerFrame: {
    display: 'grid',
    gridColumns: 'minmax(0, 1fr) auto',
    alignItems: 'center',
    gap: '.5x',
  },
  Trigger: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '1x',
    boxSizing: 'border-box',
    inlineSize: '100%',
    // eslint-disable-next-line tasty/consistent-token-usage -- WCAG 2.5.8 counts CSS pixels, whatever the root font size
    blockSize: 'min max(24px, $uni-control-height)',
    margin: 0,
    // Button's: one line of text centered in the control's height.
    padding: '.5x (($uni-control-height - $uni-line-height) / 2 - 1bw + .5x)',
    border: {
      '': '1bw #clear',
      '@uni-forced-colors': '1bw ButtonText',
      '(@uni-forced-colors & @own(disabled))': '1bw GrayText',
    },
    radius: '1r',
    // A quiet button's: its text color mixed in, hovered and pressed.
    fill: {
      '': '#clear',
      '@own(hovered)': '#current.$uni-quiet-hover',
      '@own(pressed)': '#current.$uni-quiet-pressed',
      '@own(disabled)': '#clear',
      '@uni-forced-colors': 'ButtonFace',
    },
    color: {
      '': '#uni-text',
      '@own(disabled)': '#uni-disabled-text',
      '@uni-forced-colors': 'ButtonText',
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
    textAlign: 'start',
    overflowWrap: 'anywhere',
    // A trigger its group keeps expanded is `aria-disabled`, not disabled
    // (Disclosure spec, Keeping one expanded): it takes no press either.
    cursor: {
      '': 'pointer',
      '@own(disabled) | @own([aria-disabled])': 'default',
    },
    transition: {
      '': 'fill $uni-transition, color $uni-transition',
      '@uni-reduced-motion': false,
    },

    // The chevron's flip, from the trigger's own state, since a
    // pseudo-element has no state of its own.
    '$uni-disclosure-flip': { '': '1', '@own(expanded)': '-1' },
    '&::after': {
      // eslint-disable-next-line tasty/no-style-spread -- the shared chevron
      ...chevronStyles,
      transform:
        'scaleY($uni-disclosure-flip) translateY(-.125rem) rotate(45deg)',
    },
  },
  TriggerExtras: {
    display: 'flex',
    alignItems: 'center',
    gap: '1bw',
  },
  Panel: {
    blockSize: '$panel-height',
    overflow: 'clip',
    inlinePadding: '((($uni-control-height - $uni-line-height) / 2) + .5x)',
    transition: {
      '': 'height $uni-overlay-transition',
      '@uni-reduced-motion': false,
    },
  },
} satisfies Styles;
