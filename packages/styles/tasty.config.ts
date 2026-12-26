/**
 * What the Tasty lint rules accept in this package's style source: the
 * `uni-` tokens, the units the build points at them, the state aliases,
 * and no presets or recipes (spec: Source of truth). Published as
 * `@uniaria/styles/tasty.config`, and through `tasty.config.js` for a
 * project's `extends: '@uniaria/styles'` (spec: Outputs → Tasty style
 * objects).
 */

import type { TastyValidationConfig } from '@tenphi/eslint-plugin-tasty';

import { colorToken, DEFAULT_ONLY, ROLES, THEMES } from './src/palette/themes';
import { SCHEME_STEPS, SIZES, STATES, UNITS } from './src/tokens';

export default {
  tokens: [
    ...THEMES.flatMap((theme) => ROLES.map((role) => colorToken(theme, role))),
    ...DEFAULT_ONLY.map((name) => colorToken('default', name)),
    ...Object.keys(SIZES),
    ...Object.keys(SCHEME_STEPS.light),
    // Tasty's own: `currentColor`, and `transparent` in the built CSS.
    '#current',
    '#clear',
    // A popover's room, which UniAria measures and writes on it.
    '$anchor-width',
    '$available-width',
    '$available-height',
    '$keyboard-inset',
    '$visual-viewport-height',
    // A slider's places, which UniAria writes on its root and thumbs.
    '$slider-start',
    '$slider-end',
    '$slider-position',
    // A color and its places, which UniAria writes on the color components.
    '$color-value',
    '$color-hue',
    '$color-stops',
    '$area-x',
    '$area-y',
    '#thumb',
    '#swatch',
    // How full a progress bar and a meter are, which UniAria writes on them.
    '$progress-value',
    '$meter-value',
    // A disclosure panel's height, which UniAria measures and writes on it.
    '$panel-height',
    // How far a toast is swiped, which UniAria writes on it.
    '$swipe-x',
    '$swipe-y',
    // Its place in a stack, which UniAria measures and writes.
    '$toast-index',
    '$toast-offset',
    '$toast-height',
    '$toast-front-height',
    '$stack-height',
    // Where the default look puts it, set by the toast's own styles.
    '$stack-y',
  ],
  units: Object.keys(UNITS),
  states: Object.keys(STATES),
  presets: [],
  recipes: [],
} satisfies TastyValidationConfig;
