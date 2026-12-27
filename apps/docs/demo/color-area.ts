/** The elements and default styles the ColorArea page's demos use. */

import '@uniaria/elements/color-area';

import css from 'uniaria-styles:color-area';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
