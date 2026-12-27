/** The elements and default styles the ColorField page's demos use. */

import '@uniaria/elements/color-field';

import css from 'uniaria-styles:color-field';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
