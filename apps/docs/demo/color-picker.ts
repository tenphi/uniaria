/** The elements and default styles the ColorPicker page's demos use. */

import '@uniaria/elements/color-area';
import '@uniaria/elements/color-picker';
import '@uniaria/elements/color-slider';

import css from 'uniaria-styles:color-picker,color-area,color-slider';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
