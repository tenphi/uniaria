/** The elements and default styles the ColorChannelField page's demos use. */

import '@uniaria/elements/color-channel-field';
import '@uniaria/elements/color-picker';

import css from 'uniaria-styles:color-picker,color-channel-field';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
