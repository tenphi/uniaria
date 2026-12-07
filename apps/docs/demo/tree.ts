/** The elements and default styles the tree page's demos use. */

import '@uniaria/elements/tree';

import css from 'uniaria-styles:tree';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
