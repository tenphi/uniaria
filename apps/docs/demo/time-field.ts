/** The elements and default styles the time-field page's demos use. */

import '@uniaria/elements/button';
import '@uniaria/elements/date-field';
import '@uniaria/elements/time-field';

import css from 'uniaria-styles:time-field,date-field,button';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
