/** The elements and default styles the toolbar page's demos use. */

import '@uniaria/elements/button';
import '@uniaria/elements/toggle-button';
import '@uniaria/elements/toolbar';

import css from 'uniaria-styles:toolbar,button,toggle-button';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
