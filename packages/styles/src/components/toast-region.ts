import type { Styles } from '@tenphi/tasty';

import { partButtonStyles } from '../shared/close';
import { toastMotionStyles } from '../shared/motion';

/**
 * The toast types with a theme of their own: an error takes an invalid
 * field's. The build can leave the other themes out (`extraThemes`), and
 * those toasts look neutral then.
 */
const TYPES = {
  error: 'danger',
  success: 'success',
  warning: 'warning',
  note: 'note',
} as const;

/**
 * A stack (`isStacked`), where a pointer can hover over it to open it; on a
 * touch screen the toasts stay a column.
 */
const STACK = 'stacked & !@uni-coarse-pointer';
const PILE = `${STACK} & !expanded`;

/** A role's color in a toast: neutral, or its type's (`TYPES`). */
function typed(role: 'surface' | 'border' | 'text', prefix = '') {
  const neutral = `#uni-${role}`;
  return Object.fromEntries([
    ['', `${prefix}${neutral}`],
    ...Object.entries(TYPES).map(([type, theme]) => [
      `@own(type=${type})`,
      `${prefix}(#uni-${theme}-${role}, ${neutral})`,
    ]),
  ]) as Record<string, string>;
}

/**
 * ToastRegion, after UI Kit's toasts: a column at the bottom end of the
 * screen, 16 pixels from its edges and as wide as Dialog, the newest toast
 * at the bottom, 8 pixels apart. Place it elsewhere with `inset`, and turn
 * the column over with `flow` where it hangs from the top. The browser's
 * own popover look goes: the region is only a box for its toasts, and
 * takes its place only while it has any.
 *
 * A toast is Popover's surface: its message in a column, its action and
 * its close button beside it. Its `type` picks a theme of the palette
 * (`TYPES`); any other type is the consumer's, and looks neutral. It rises
 * into place as it fades in, and fades out (`../shared/motion.ts`).
 *
 * A stack piles its toasts up behind the newest, each a little narrower,
 * with 8 pixels of it showing above the one in front. The pointer over it,
 * or keyboard focus in it, spreads it out into the column. Its toasts share
 * one spot, the region's bottom edge, and move from there by the variables
 * UniAria measures, so opening the pile lays nothing out again. It is for a
 * region at the bottom of the screen.
 *
 * Typed `Styles`, not inferred: the buttons' styles are built, and the
 * declarations can't name their type.
 */
export const toastRegionStyles: Styles = {
  // Only with toasts: an empty one is hidden by its own element's rule.
  display: { '': 'flex', empty: false },
  flow: 'column-reverse',
  // As `display`, or Tasty writes the gap as margins while empty.
  gap: { '': '1x', empty: false },
  position: 'fixed',
  blockInset: 'auto 2x',
  inlineInset: 'auto 2x',
  boxSizing: 'border-box',
  inlineSize: 'fixed min(22.5rem, (100dvw - 4x))',
  blockSize: { '': 'auto', [STACK]: 0 },
  margin: 0,
  padding: 0,
  border: '0 #clear',
  // The toasts' shadows and focus rings show outside it.
  overflow: 'visible',
  fill: '#clear',
  color: '#uni-text',
  // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets: the type follows the page
  fontSize: '$uni-font-size',
  lineHeight: '$uni-line-height',
  // Above the page without the Popover API; the top layer ignores it.
  zIndex: '$uni-z-overlay',

  Toast: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared toast motion
    ...toastMotionStyles,
    // How far its place in the stack is from the bottom edge: spread out,
    // past the toasts in front; in the pile, with 1x of its top showing.
    '$stack-y': {
      '': '0px',
      [STACK]: '(0px - ($toast-offset, 0px) - ($toast-index, 0) * 1x)',
      [PILE]:
        '(($toast-height, 0px) - ($toast-front-height, 0px) - ($toast-index, 0) * 1x)',
    },
    scale: { '': 'none', [PILE]: '(1 - ($toast-index, 0) * .05) 1' },
    position: { '': 'static', [STACK]: 'absolute' },
    inset: { '': 'auto', [STACK]: 'auto 0 0' },
    zIndex: {
      '': 'auto',
      [STACK]: '(0 - ($toast-index, 0))',
      [`${STACK} & @own(exiting)`]: 1,
    },
    // What is taller than the front toast doesn't show below it.
    clipPath: {
      '': 'none',
      [`${PILE} & !@own(front | exiting)`]:
        'inset(-4x -4x max(0px, (($toast-height, 0px) - ($toast-front-height, 0px))) -4x)',
    },
    // The gap above it counts as the toast, so the pointer can cross it on
    // the way up an open stack.
    '$stack-bridge': { '': 'none', [`${STACK} & expanded`]: '""' },
    '&::before': {
      content: '$stack-bridge',
      position: 'absolute',
      inset: 'auto 0 100%',
      blockSize: '1x',
    },
    display: 'grid',
    gridColumns: 'minmax(0, 1fr) auto auto',
    // The title's row takes what the buttons need beyond the text, so a
    // title alone is centered beside them.
    gridRows: '1fr auto',
    alignItems: 'center',
    boxSizing: 'border-box',
    padding: '1x 1x 1x 1.5x',
    border: typed('border', '1bw '),
    radius: '(1r + .5x)',
    fill: typed('surface'),
    color: typed('text'),
    shadow: '0 .5x 2x #uni-shadow',
    outline: {
      '': '0 #clear / 1bw',
      '@own(focus-visible)': '1ow #uni-accent-outline / 1bw',
      '@own(focus-visible) & @uni-forced-colors': '1ow Highlight / 1bw',
    },
    overflowWrap: 'anywhere',
  },
  ToastTitle: {
    gridColumn: 1,
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontWeight: '600',
  },
  ToastDescription: {
    gridColumn: 1,
    // Soft text keeps its contrast on the neutral surface only.
    color: {
      '': '#uni-text-soft',
      '@own(type=error | type=success | type=warning | type=note)': 'inherit',
    },
  },
  ToastAction: {
    // eslint-disable-next-line tasty/no-style-spread -- Button's look, on the part's own state
    ...partButtonStyles,
    // Hidden by the consumer in a toast without an action.
    display: { '': false, '!@own([hidden])': 'inline-flex' },
    gap: { '': false, '!@own([hidden])': '.5x' },
    gridColumn: 2,
    gridRow: '1 / span 2',
    // Its own margin: a gap would stay around a column with no button.
    inlineMargin: '1x start',
  },
  ToastClose: {
    display: 'grid',
    gridColumn: 3,
    gridRow: '1 / span 2',
    placeItems: 'center',
    boxSizing: 'border-box',
    // eslint-disable-next-line tasty/consistent-token-usage -- WCAG 2.5.8 counts CSS pixels, whatever the root font size
    inlineSize: 'fixed max(24px, 3x)',
    // eslint-disable-next-line tasty/consistent-token-usage -- as above
    blockSize: 'fixed max(24px, 3x)',
    blockMargin: 0,
    inlineMargin: '1x start',
    padding: 0,
    border: '0 #clear',
    radius: '1r',
    fill: {
      '': '#clear',
      '@own(hovered)': '#current.$uni-quiet-hover',
      '@own(pressed)': '#current.$uni-quiet-pressed',
      '@uni-forced-colors': '#clear',
    },
    color: '#current',
    outline: {
      '': '0 #clear / 1bw',
      '@own(focus-visible)': '1ow #uni-accent-outline / 1bw',
      '@own(focus-visible) & @uni-forced-colors': '1ow Highlight / 1bw',
    },
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontFamily: 'inherit',
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontSize: '$uni-font-size',
    lineHeight: '1',
    cursor: 'pointer',
    transition: {
      '': 'fill $uni-transition',
      '@uni-reduced-motion': false,
    },
  },
};
