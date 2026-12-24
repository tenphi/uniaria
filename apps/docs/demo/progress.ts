/** The elements and default styles the progress page's demos use. */

import '@uniaria/elements/progress';

import css from 'uniaria-styles:progress';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
