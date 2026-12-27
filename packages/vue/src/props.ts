/**
 * Neutral part props → Vue props (Vue adapter spec, Part props in Vue).
 * Vue's `v-bind` takes DOM names, so attributes and styles pass through as
 * they are, events become `on` and the capitalized DOM name, and live values
 * render once, as defaults.
 */

import type { PartProps } from '@uniaria/core';

/**
 * The Vue handler prop for a DOM event name: `keydown` → `onKeydown`. Vue
 * listens to the event named by the rest, lowercased, and DOM event names
 * have no capitals for it to split on.
 */
export function vueEventName(type: string): string {
  return `on${type.charAt(0).toUpperCase()}${type.slice(1)}`;
}

/**
 * The props for a part's live values, from the first render, so the
 * element starts with them and Vue never controls it after that. `checked`
 * goes through Vue's attribute-only binding (`^checked`, only while
 * checked: its attribute holds no value). `value` sets the default value,
 * which a `<textarea>` keeps as its content rather than in an attribute:
 * `.defaultValue` on the client, and on the server `value`, which Vue's
 * server renderer writes as an `<input>`'s attribute and a `<textarea>`'s
 * content.
 */
export function liveDefaults(
  props: PartProps,
  isServer = false,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const { value, checked } = props.properties ?? {};
  if (value !== undefined) {
    result[isServer ? 'value' : '.defaultValue'] = String(value);
  }
  if (checked === true) result['^checked'] = '';
  return result;
}

/** Attributes and style as Vue props, leaving out what is `undefined`. */
export function toVueAttrs(
  props: PartProps,
  result: Record<string, unknown>,
): Record<string, unknown> {
  for (const [name, value] of Object.entries(props.attrs)) {
    if (value !== undefined) result[name] = value;
  }
  if (props.style || props.baseStyle) {
    const style: Record<string, string> = {};
    const all = { ...props.baseStyle?.styles, ...props.style };
    for (const [name, value] of Object.entries(all)) {
      if (value !== undefined) style[name] = value;
    }
    result.style = style;
  }
  return result;
}

/** The attribute's text that Vue writes for a prop, or `null` for none. */
export function attributeOf(name: string, given: unknown): string | null {
  if (given === undefined || given === null) return null;
  // Vue leaves out `false`, but writes it for ARIA and data attributes.
  if (typeof given === 'boolean' && !/^(aria|data)-/.test(name)) {
    return given ? '' : null;
  }
  return String(given);
}
