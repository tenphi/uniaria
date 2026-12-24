/** The elements and default styles the Rating page's demos use. */

import '@uniaria/elements/rating';

import css from 'uniaria-styles:rating';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
