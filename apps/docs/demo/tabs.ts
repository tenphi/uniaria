/** The elements and default styles the tabs page's demos use. */

import '@uniaria/elements/tabs';

import css from 'uniaria-styles:tabs';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
