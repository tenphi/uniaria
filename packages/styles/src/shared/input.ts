import type { Styles } from '@tenphi/tasty';

/**
 * The input box, as UI Kit draws it: a control-height box with a 1-pixel
 * border, in the danger border while invalid and the disabled theme while
 * disabled. Its focus ring shows on any focus within it, as a text control
 * shows focus, in the danger theme's outline while invalid. `disabled` is
 * the state that says the box is disabled, and `readOnly`, if any, the one
 * that gives it UI Kit's read-only fill, a step off the surface; UI Kit
 * also halves its border then, which the border's floor rules out.
 */
function boxStyles(disabled: string, readOnly?: string) {
  // Inferred, not `Styles`: a declaration has to name the object's type,
  // and `Styles` reaches types the package doesn't export.
  return {
    boxSizing: 'border-box',
    // WCAG 2.5.8 counts CSS pixels, whatever the root font size.
    blockSize: 'min max(24px, $uni-control-height)',
    radius: '1r',
    fill: readOnly
      ? {
          '': '#uni-surface',
          [readOnly]: '#uni-surface-hover',
          [disabled]: '#uni-disabled-surface',
        }
      : { '': '#uni-surface', [disabled]: '#uni-disabled-surface' },
    border: {
      '': '1bw #uni-border',
      invalid: '1bw #uni-danger-border',
      [disabled]: '1bw #uni-disabled-border',
      [`@uni-forced-colors & ${disabled}`]: '1bw GrayText',
    },
    color: {
      '': '#uni-text',
      [disabled]: '#uni-disabled-text',
      [`@uni-forced-colors & ${disabled}`]: 'GrayText',
    },
    outline: {
      '': '0 #clear / 1bw',
      '@own(@uni-focused)': '1ow #uni-accent-outline / 1bw',
      '@own(@uni-focused) & invalid': '1ow #uni-danger-outline / 1bw',
      '@own(@uni-focused) & @uni-forced-colors': '1ow Highlight / 1bw',
    },
    transition: {
      '': 'border $uni-transition',
      '@uni-reduced-motion': false,
    },
  } satisfies Styles;
}

/**
 * The box of a component with an `Input` part: TextField's and
 * NumberField's wrapper, an input without a wrapper. Disabled with its
 * root, its native input before a custom element upgrades, or itself.
 * Read-only with its root, unless it shows a placeholder: the soft text
 * keeps 4.5:1 on the surface only (4.20:1 on the read-only fill in the
 * dark scheme).
 */
export const inputBoxStyles = boxStyles(
  '(@uni-input-disabled | @own(@uni-disabled))',
  '(readonly & !@own(:is(:placeholder-shown, :has(Input:placeholder-shown))))',
);

/**
 * The box of a component with no `Input` part: Field's control, Select's
 * trigger. Disabled with its root or itself (a native control before a
 * custom element upgrades), so no rule looks for an input that isn't its
 * part, or finds a nested component's.
 */
export const controlBoxStyles = boxStyles('(disabled | @own(@uni-disabled))');

/**
 * The box of a date's segments, which are inputs of their own: disabled with
 * its root, and read-only as an input box is, unless a segment shows its
 * placeholder.
 */
export const segmentsBoxStyles = boxStyles(
  '(disabled | @own(@uni-disabled))',
  '(readonly & !@own(:has(Segment:placeholder-shown)))',
);

/**
 * The text you type: one line of the page's type, a soft placeholder. A
 * disabled input's placeholder fades with its text, or it would read
 * darker than the text it stands for.
 */
export const inputTextStyles = {
  margin: 0,
  // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets: the type follows the page
  fontFamily: 'inherit',
  // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
  fontSize: '$uni-font-size',
  lineHeight: '$uni-line-height',

  // The root's state: a state of the input itself would follow the
  // pseudo-element in the selector, which no browser matches.
  '&::placeholder': {
    color: {
      '': '#uni-text-soft',
      '@uni-input-disabled': '#uni-disabled-text',
    },
  },
} satisfies Styles;

/**
 * TextField's and NumberField's wrapper and input. The wrapper is the box
 * (TextField spec: where a design system draws it), with 7 pixels inside
 * its border and 4 between what it holds, so your prefix or suffix sits
 * beside the input; a press on it focuses the input. The input is bare:
 * without a wrapper there is no box (Field draws one around a native
 * input), but focus still shows, as the box's ring on the input itself.
 */
export const wrappedInputStyles = {
  Wrapper: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared input box
    ...inputBoxStyles,
    display: 'flex',
    alignItems: 'center',
    gap: '.5x',
    padding: '0 (1x - 1bw)',
    cursor: { '': 'text', '@uni-input-disabled': 'default' },
  },

  Input: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared input text
    ...inputTextStyles,
    flexGrow: 1,
    // eslint-disable-next-line tasty/prefer-shorthand-property -- only the minimum: an input keeps its intrinsic width as a flex item otherwise
    minInlineSize: 0,
    padding: '(($uni-control-height - $uni-line-height) / 2 - 1bw) 0',
    border: '0 #clear',
    radius: 0,
    fill: '#clear',
    color: 'inherit',
    // The wrapper shows focus; without one, nothing else would.
    outline: {
      '': '0 #clear / 1bw',
      '!:has(Wrapper) & @own(@uni-focused)': '1ow #uni-accent-outline / 1bw',
      '!:has(Wrapper) & @own(@uni-focused) & invalid':
        '1ow #uni-danger-outline / 1bw',
      '!:has(Wrapper) & @own(@uni-focused) & @uni-forced-colors':
        '1ow Highlight / 1bw',
    },
    resize: 'vertical',
  },
} satisfies Styles;

/**
 * A quiet 24-pixel button inside the box, in markup order beside the
 * input: NumberField's steppers, Combobox's button. At the box's edge it
 * sits as far from the edge as from the top and bottom (the inset), its
 * corners concentric with the box's. It reads its own state, which
 * UniAria writes as Button's: a stepper is disabled while it can't step.
 */

export const boxButtonStyles = {
  display: 'grid',
  placeItems: 'center',
  flexShrink: 0,
  boxSizing: 'border-box',
  // eslint-disable-next-line tasty/consistent-token-usage -- WCAG 2.5.8 counts CSS pixels, whatever the root font size
  inlineSize: 'fixed max(24px, 3x)',
  // eslint-disable-next-line tasty/consistent-token-usage -- as above
  blockSize: 'fixed max(24px, 3x)',
  blockMargin: 0,
  // The wrapper's padding, less the inset, at the box's edge.
  inlineMargin: {
    '': 0,
    '@own(@uni-first)':
      // eslint-disable-next-line tasty/consistent-token-usage -- the button's size, as above
      '((($uni-control-height - 2bw - max(24px, 3x)) / 2) - (1x - 1bw)) start',
    '@own(@uni-last)':
      // eslint-disable-next-line tasty/consistent-token-usage -- as above
      '((($uni-control-height - 2bw - max(24px, 3x)) / 2) - (1x - 1bw)) end',
  },
  padding: 0,
  border: '0 #clear',
  // eslint-disable-next-line tasty/consistent-token-usage -- as above
  radius: '(1r - 1bw - (($uni-control-height - 2bw - max(24px, 3x)) / 2))',
  fill: {
    '': '#clear',
    '@own(hovered)': '#uni-surface-hover',
    '@own(pressed)': '#uni-surface-pressed',
    '@own(disabled)': '#clear',
    '@uni-forced-colors': 'ButtonFace',
  },
  color: {
    '': '#uni-text',
    '@own(disabled)': '#uni-disabled-text',
    '@uni-forced-colors': 'ButtonText',
    '(@uni-forced-colors & @own(disabled))': 'GrayText',
  },
  cursor: { '': 'pointer', '@own(disabled)': 'default' },
  // No presets: the type follows the page, sizes come from the uni tokens.
  // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
  fontFamily: 'inherit',
  // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
  fontSize: '$uni-font-size',
  lineHeight: '1',
  transition: {
    '': 'fill $uni-transition',
    '@uni-reduced-motion': false,
  },
} satisfies Styles;
