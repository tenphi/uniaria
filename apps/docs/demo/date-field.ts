/** The elements and default styles the date-field page's demos use. */

import '@uniaria/elements/button';
import '@uniaria/elements/date-field';

import css from 'uniaria-styles:date-field,button';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
