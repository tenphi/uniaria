/**
 * `@uniaria/elements/file-field` — registers `<uni-file-field>` on import:
 * files chosen in the browser's own dialog, listed, checked and submitted.
 * The input lies unseen over the trigger, a label that looks like the button.
 * The element never creates an item: a `fileschange` listener renders one per
 * file from the event's `detail`, each part keyed by `data-key`. Set the files
 * with the `value` or `defaultValue` property.
 *
 * ```html
 * <uni-file-field multiple max-size="5000000">
 *   <div data-uni="file-field">
 *     <label data-element="Label">Attachments</label>
 *     <label data-element="Trigger">
 *       Choose files
 *       <input data-element="Input" type="file" name="files" multiple />
 *     </label>
 *     <span data-element="Value">No file chosen</span>
 *     <ul data-element="List"></ul>
 *     <p data-element="Error"><span data-element="ErrorText"></span></p>
 *   </div>
 * </uni-file-field>
 * ```
 */

import { fileField } from '@uniaria/core/file-field';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniFileFieldElement = UniElement<typeof fileField>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniFileField: UniElementConstructor<typeof fileField> | undefined =
  defineElement(fileField);

declare global {
  interface HTMLElementTagNameMap {
    'uni-file-field': UniFileFieldElement;
  }
}
