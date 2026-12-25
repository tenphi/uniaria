/** The element, helper and default styles the file field page's demo uses. */

import { getFileKey } from '@uniaria/core/file-field';
import '@uniaria/elements/file-field';

import css from 'uniaria-styles:file-field';

// The demo's script is a plain one, which can't import it.
Object.assign(window, { getFileKey });

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
