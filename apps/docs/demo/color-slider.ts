/** The elements and default styles the ColorSlider page's demos use. */

import '@uniaria/elements/color-slider';

import css from 'uniaria-styles:color-slider';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
