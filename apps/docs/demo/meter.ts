/** The elements and default styles the meter page's demos use. */

import '@uniaria/elements/meter';

import css from 'uniaria-styles:meter';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
