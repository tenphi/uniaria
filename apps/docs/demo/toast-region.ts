/** The elements and default styles the toast region page's demos use. */

import { createToastQueue } from '@uniaria/core/toast-region';
// Button first: a host that upgrades before the elements nested in it are
// defined takes their parts for its own.
import '@uniaria/elements/button';
import '@uniaria/elements/toast-region';
import '@uniaria/elements/toggle-button';
import '@uniaria/elements/dialog';

import css from 'uniaria-styles:toast-region,dialog,button,toggle-button';

// The demo's script is a plain one, which can't import it.
Object.assign(window, { createToastQueue });

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
