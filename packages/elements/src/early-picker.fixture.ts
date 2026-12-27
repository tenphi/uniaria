/** The elements in the order of ColorPicker's docs, defined in one module. */

import './color-area';
import './color-picker';
import './color-slider';

export const heard: unknown[] = [];
// As a page's own: a listener added after the imports.
document
  .querySelector('uni-color-picker')
  ?.addEventListener('valuechange', (event) => {
    heard.push((event as CustomEvent).detail);
  });
