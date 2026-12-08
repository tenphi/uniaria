/**
 * `@uniaria/elements/tag-field` — registers `<uni-tag-field>` on import: a
 * text input whose values show as tags. The element never creates a tag:
 * a `tagschange` listener renders one per value from the event's `detail`
 * (and once from `element.instance.getState().tags`), each part keyed by
 * `data-key`, and the element finds them as they attach. Set the values
 * with the `value` or `defaultValue` property. UniAria writes the hidden
 * select's options.
 *
 * ```html
 * <uni-tag-field id="recipients">
 *   <div data-uni="tag-field">
 *     <label data-element="Label">Recipients</label>
 *     <div data-element="Wrapper">
 *       <input data-element="Input" />
 *     </div>
 *     <div data-element="TagList">
 *       <div data-element="Tag" data-key="ana@acme.com">
 *         <div data-element="TagCell" data-key="ana@acme.com">
 *           ana@acme.com
 *           <button data-element="TagRemove" data-key="ana@acme.com">×</button>
 *         </div>
 *       </div>
 *     </div>
 *     <p data-element="Error"><span data-element="ErrorText"></span></p>
 *     <select data-element="HiddenSelect" name="recipients"></select>
 *   </div>
 * </uni-tag-field>
 * ```
 *
 * with `recipients.defaultValue = ['ana@acme.com']`.
 */

import { tagField } from '@uniaria/core/tag-field';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniTagFieldElement = UniElement<typeof tagField>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniTagField: UniElementConstructor<typeof tagField> | undefined =
  defineElement(tagField);

declare global {
  interface HTMLElementTagNameMap {
    'uni-tag-field': UniTagFieldElement;
  }
}
