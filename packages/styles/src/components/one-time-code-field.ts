import type { Styles } from '@tenphi/tasty';

import { fieldStackStyles } from '../shared/field';
import { controlBoxStyles } from '../shared/input';

/**
 * OneTimeCodeField: a box for each character, a control high and as wide, 8
 * pixels apart. Where the page has less room they get narrower, down to 24
 * pixels. The slot that typing goes to has the focus ring, and the caret: a line
 * before its character or after it, in the middle while it is empty. It doesn't
 * blink: the default styles have no animations (spec: Web platform baseline).
 * A selected slot is filled as DateField's segment with focus is, since typing
 * replaces it. The input lies over them with its text in sight until UniAria hides
 * it, so a page of custom elements doesn't move as its scripts start. React and
 * Vue have the same from the server's HTML.
 */
export const oneTimeCodeFieldStyles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared field column
  ...fieldStackStyles,

  Wrapper: {
    position: 'relative',
    display: 'flex',
    gap: '1x',
    justifySelf: 'start',
    inlineSize: '0 max-content 100%',
  },
  // The layout UniAria writes inline once it runs.
  Input: {
    position: 'absolute',
    inset: 0,
    boxSizing: 'border-box',
    inlineSize: '100%',
    blockSize: '100%',
    margin: 0,
    padding: 0,
    border: '0 #clear',
    fill: '#clear',
    color: '#uni-text',
    // eslint-disable-next-line tasty/prefer-shorthand-property, tasty/consistent-token-usage -- iOS zooms into a field with smaller text, whatever the page's
    fontSize: '16px',
  },
  Slot: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared control box
    ...controlBoxStyles,
    display: 'grid',
    placeItems: 'center',
    // eslint-disable-next-line tasty/consistent-token-usage -- WCAG 2.5.8 counts CSS pixels
    inlineSize: '24px max(24px, $uni-control-height) 100%',
    fill: {
      '': '#uni-surface',
      readonly: '#uni-surface-hover',
      disabled: '#uni-disabled-surface',
      '@own(selected)': '#uni-accent-fill',
      '@own(focused) & @uni-forced-colors': 'Canvas',
      '@own(selected) & @uni-forced-colors': 'Highlight',
    },
    color: {
      '': '#uni-text',
      disabled: '#uni-disabled-text',
      '@own(selected)': '#uni-accent-fill-text',
      '@uni-forced-colors & disabled': 'GrayText',
      '@own(focused) & @uni-forced-colors': 'CanvasText',
      '@own(selected) & @uni-forced-colors': 'HighlightText',
    },
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontSize: '$uni-font-size',
    lineHeight: '$uni-line-height',
    fontVariantNumeric: 'tabular-nums',
    outline: {
      '': '0 #clear / 1bw',
      '@own(focused)': '1ow #uni-accent-outline / 1bw',
      '@own(focused) & invalid': '1ow #uni-danger-outline / 1bw',
      '@own(focused) & @uni-forced-colors': '1ow Highlight / 1bw',
    },

    // Its own system colors: the browser would put a backdrop in the page's
    // color behind a selected digit, and drops the gradient of the caret.
    forcedColorAdjust: {
      '': 'auto',
      '(@own(selected) | @own(focused)) & @uni-forced-colors': 'none',
    },
    border: {
      // eslint-disable-next-line tasty/no-style-spread -- the shared control box
      ...controlBoxStyles.border,
      '(@own(selected) | @own(focused)) & @uni-forced-colors': '1bw CanvasText',
    },
    // The caret, beside a character one digit wide.
    // eslint-disable-next-line tasty/prefer-shorthand-property, tasty/consistent-token-usage -- a line one pixel wide, whatever the image
    backgroundSize: '1px $uni-line-height',
    // eslint-disable-next-line tasty/prefer-shorthand-property -- as above
    backgroundPosition: {
      '': 'center',
      '@own(filled) & @own(caret=before)': '(50% - 0.75ch) center',
      '@own(filled) & @own(caret=after)': '(50% + 0.75ch) center',
    },
    // eslint-disable-next-line tasty/prefer-shorthand-property -- as above
    backgroundRepeat: 'no-repeat',
    image: {
      '': 'none',
      '@own(caret)': 'linear-gradient(#uni-text, #uni-text)',
      '@own(caret) & @uni-forced-colors':
        'linear-gradient(CanvasText, CanvasText)',
    },
  },
} satisfies Styles;
