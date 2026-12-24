/** The element, helper and default styles the pagination page's demo uses. */

import { paginationRange } from '@uniaria/core/collections';
import { announce } from '@uniaria/core/dom';
import '@uniaria/elements/button';

import css from 'uniaria-styles:button';

// The demo's script is a plain one, which can't import them.
Object.assign(window, { announce, paginationRange });

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
