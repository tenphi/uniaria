/** The elements and default styles the date-picker page's demos use. */

import '@uniaria/elements/date-picker';

import css from 'uniaria-styles:date-picker';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
