/** The elements and default styles the calendar page's demos use. */

import '@uniaria/elements/calendar';

import css from 'uniaria-styles:calendar';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
