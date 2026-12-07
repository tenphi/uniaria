/**
 * `@uniaria/elements/tag-group` — registers `<uni-tag-group>` on import: a
 * grid of tags that may be selected and removed. Its tags are the
 * consumer's elements, keyed by `data-key`; without an `items` property it
 * reads them from the markup, a tag's text from `data-text-value`, else its
 * `TagLabel`, else the tag without its `TagRemove`. The element never
 * removes a tag itself: a `remove` listener removes the tags it names, and
 * the element reads the markup again.
 *
 * ```html
 * <uni-tag-group id="fruit" allows-removing>
 *   <span data-element="Label">Fruit</span>
 *   <div data-element="List">
 *     <div data-element="Tag" data-key="apple">
 *       <div data-element="TagCell" data-key="apple">
 *         <span data-element="TagLabel" data-key="apple">Apple</span>
 *         <button data-element="TagRemove" data-key="apple">×</button>
 *       </div>
 *     </div>
 *   </div>
 *   <p data-element="Empty">No fruit</p>
 * </uni-tag-group>
 * ```
 */

import { tagGroup } from '@uniaria/core/tag-group';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniTagGroupElement = UniElement<typeof tagGroup>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniTagGroup: UniElementConstructor<typeof tagGroup> | undefined =
  defineElement(tagGroup);

declare global {
  interface HTMLElementTagNameMap {
    'uni-tag-group': UniTagGroupElement;
  }
}
