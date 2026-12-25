/** The elements and default styles the file field page's demos use. */

import '@uniaria/elements/file-field';

import css from 'uniaria-styles:file-field';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
