/** The elements and default styles the fieldset page's demos use. */

import '@uniaria/elements/checkbox';
import '@uniaria/elements/fieldset';
import '@uniaria/elements/text-field';

import css from 'uniaria-styles:checkbox,fieldset,text-field';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
