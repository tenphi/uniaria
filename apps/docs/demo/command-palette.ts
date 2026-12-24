/** The elements and default styles the command palette page's demos use. */

import '@uniaria/elements/command-palette';

import css from 'uniaria-styles:command-palette';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
