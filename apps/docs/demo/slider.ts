/** The elements and default styles the slider page's demos use. */

import '@uniaria/elements/slider';

import css from 'uniaria-styles:slider';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
