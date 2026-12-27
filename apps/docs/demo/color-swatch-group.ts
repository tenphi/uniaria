/** The elements the ColorSwatchGroup page's demos use, and the default styles' tokens. */

import '@uniaria/elements/color-swatch-group';

import css from 'uniaria-styles:';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
