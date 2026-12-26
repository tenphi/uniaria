/** The elements and default styles the ColorSwatchGroup page's demos use. */

import '@uniaria/elements/color-swatch-group';

import css from 'uniaria-styles:color-swatch-group';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
