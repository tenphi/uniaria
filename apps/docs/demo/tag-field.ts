/** The elements and default styles the tag field page's demos use. */

import '@uniaria/elements/tag-field';

import css from 'uniaria-styles:tag-field';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
