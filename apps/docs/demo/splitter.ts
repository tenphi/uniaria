/** The elements and default styles the splitter page's demos use. */

import '@uniaria/elements/splitter';

import css from 'uniaria-styles:splitter';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
