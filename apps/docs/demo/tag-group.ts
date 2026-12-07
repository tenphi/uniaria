/** The elements and default styles the tag group page's demos use. */

import '@uniaria/elements/tag-group';

import css from 'uniaria-styles:tag-group';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
