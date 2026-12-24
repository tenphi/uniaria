/** The elements and default styles the command list page's demos use. */

import { formatShortcut } from '@uniaria/core/dom';
import '@uniaria/elements/command-list';

import css from 'uniaria-styles:command-list';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);

// Each shortcut as this platform shows it ("⌘C" on a Mac, "Ctrl+C"
// elsewhere); the item's `data-shortcut` gives its keys.
for (const shown of document.querySelectorAll(
  '[data-element="ItemShortcut"]',
)) {
  const keys = shown.closest('[data-shortcut]')?.getAttribute('data-shortcut');
  if (keys) shown.textContent = formatShortcut(keys);
}
