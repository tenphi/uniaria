/**
 * The elements, default styles and agent bridge the home page's demo uses.
 * `createAgent` is this bundle's export, so the demo's own script reads it
 * from the global the bundle defines (`UniAriaDemo.createAgent`).
 */

import '@uniaria/elements/button';
import '@uniaria/elements/number-field';
import '@uniaria/elements/select';
import '@uniaria/elements/switch';
import '@uniaria/elements/tabs';
import '@uniaria/elements/text-field';

import css from 'uniaria-styles:tabs,text-field,select,number-field,switch,button';

export { createAgent } from '@uniaria/core/agent';

// First in the head, so the demo's own CSS comes after it.
document.head.prepend(
  Object.assign(document.createElement('style'), { textContent: css }),
);
