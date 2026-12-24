/** The elements and default styles the code field page's demos use. */

import '@uniaria/elements/button';
import '@uniaria/elements/one-time-code-field';

import css from 'uniaria-styles:one-time-code-field,button';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
