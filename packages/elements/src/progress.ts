/**
 * `@uniaria/elements/progress` — registers `<uni-progress>` on import: how far a task
 * has come. Without a value, the amount is unknown. UniAria writes
 * the value's text, and `--progress-value` on the root, which the fill follows.
 * `element.setValue(40)` moves it.
 *
 * ```html
 * <uni-progress default-value="37">
 *   <div data-uni="progress">
 *     <span data-element="Label">Uploading</span>
 *     <span data-element="ValueText"></span>
 *     <div data-element="Track"><div data-element="Fill"></div></div>
 *   </div>
 * </uni-progress>
 * ```
 */

import { progress } from '@uniaria/core/progress';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniProgressElement = UniElement<typeof progress>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniProgress: UniElementConstructor<typeof progress> | undefined =
  defineElement(progress);

declare global {
  interface HTMLElementTagNameMap {
    'uni-progress': UniProgressElement;
  }
}
