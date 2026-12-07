/** The elements and default styles the disclosure page's demos use. */

import '@uniaria/elements/disclosure-group';
import '@uniaria/elements/disclosure';

import css from 'uniaria-styles:disclosure-group,disclosure';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
