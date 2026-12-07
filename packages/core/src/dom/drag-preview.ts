/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/drag-and-drop/drag-preview.ts):
 * Copyright 2026 Vercel, Inc.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * A copy of a dragged element that follows the pointer above everything
 * else (issue #111), UI SDK's `bindDragPreview`. The element stays in the
 * page, where it would land, so a framework keeps rendering it, and the
 * copy is never clipped by a scrolling list nor adds to its scroll area, as
 * a translated element in an `overflow` container does.
 *
 * - **The copy** sits in the top layer (a manual popover) where the browser
 *   has one, else fixed at the highest z-index. It starts at the element's
 *   place and size, keeps the styles it would lose away from its ancestors
 *   (font, color, wrapping, a list item's marker, padding, border,
 *   background), and has `data-drag-preview`.
 * - **Inert.** It is hidden from screen readers and from hit testing, has
 *   no ids, and leaves radio groups, named `<details>` and the forms its
 *   fields name with a `form` attribute, so nothing in the page reacts to
 *   it.
 * - **UniAria elements inside it** (a `<uni-checkbox>` in a row) become
 *   plain elements with the same attributes and children: a copy upgraded
 *   as a custom element would start an instance that joins its group or its
 *   form. Other custom elements (another library's icon) stay as they are,
 *   so they render in the copy as in the page.
 * - **Shadow roots.** A copy of an element in a shadow root goes into that
 *   root, so its styles still apply.
 */

import { isUniHost } from './parts';
import { supportsPopover } from './support';

/** Longhands, since a shorthand reads empty when its sides differ. */
const SIDES = ['top', 'right', 'bottom', 'left'];
/**
 * Styles the copy keeps from the element: inherited ones it would lose
 * away from its ancestors, and the box a popover's own styles replace.
 */
const KEPT = [
  'color',
  'font-family',
  'font-size',
  'font-style',
  'font-weight',
  'letter-spacing',
  'line-height',
  'text-align',
  'text-transform',
  'white-space',
  'direction',
  // A list item's marker, which the body's `disc` would show.
  'list-style-type',
  'background-color',
  ...SIDES.flatMap((side) => [
    `padding-${side}`,
    `border-${side}-width`,
    `border-${side}-style`,
    `border-${side}-color`,
  ]),
  ...['top-left', 'top-right', 'bottom-right', 'bottom-left'].map(
    (corner) => `border-${corner}-radius`,
  ),
];

/** Grouped controls a copy would join: a checked radio unchecks the rest. */
const GROUPED = 'input[type=radio][name], details[name]';
/** Controls a `form` attribute puts in a form wherever the copy is. */
const OWNED = '[form]';

export interface DragPreview {
  /** The copy, for styles a drag sets as it goes. */
  readonly element: HTMLElement;
  /** Moves the copy as far as the pointer moved from where the drag began. */
  move(x: number, y: number): void;
  /** Takes the copy out of the page. */
  remove(): void;
}

/**
 * Replaces each UniAria element in `copy` with a plain one, its display
 * read from the matching element in `source`. Other custom elements stay.
 */
function settle(source: Element, copy: Element, view: Window) {
  const sources = [source, ...source.querySelectorAll('*')];
  const copies = [copy, ...copy.querySelectorAll('*')];
  // Innermost first, so a stand-in takes children already settled.
  for (let index = copies.length - 1; index >= 0; index--) {
    const node = copies[index]!;
    if (!isUniHost(node)) continue;
    const plain = node.ownerDocument.createElement('div');
    for (const { name, value } of node.attributes) {
      plain.setAttribute(name, value);
    }
    const original = sources[index];
    plain.style.display = original
      ? view.getComputedStyle(original).display
      : 'contents';
    plain.append(...node.childNodes);
    if (node === copy) return plain;
    node.replaceWith(plain);
  }
  return copy;
}

/**
 * Shows a copy of `element` over the page at its place, and moves it with
 * the pointer from `from`, where the drag began, in viewport pixels.
 */
export function bindDragPreview(
  element: HTMLElement,
  from: { readonly x: number; readonly y: number },
): DragPreview {
  const doc = element.ownerDocument;
  const view = doc.defaultView as (Window & typeof globalThis) | null;
  const rect = element.getBoundingClientRect();
  const computed = view?.getComputedStyle(element);
  const cloned = element.cloneNode(true) as HTMLElement;
  const copy = (view ? settle(element, cloned, view) : cloned) as HTMLElement;
  for (const node of [copy, ...copy.querySelectorAll('[id]')]) {
    node.removeAttribute('id');
  }
  for (const node of [copy, ...copy.querySelectorAll(GROUPED)]) {
    if (node.matches(GROUPED)) node.removeAttribute('name');
  }
  // A field the copy holds would submit, and validate, with the form twice.
  for (const node of [copy, ...copy.querySelectorAll(OWNED)]) {
    node.removeAttribute('form');
  }
  copy.setAttribute('aria-hidden', 'true');
  copy.setAttribute('data-drag-preview', '');
  copy.removeAttribute('tabindex');
  copy.inert = true;
  if (computed) {
    for (const name of KEPT) {
      copy.style.setProperty(name, computed.getPropertyValue(name));
    }
  }
  const styles: Record<string, string> = {
    position: 'fixed',
    inset: 'auto',
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    margin: '0',
    'box-sizing': 'border-box',
    overflow: 'visible',
    'pointer-events': 'none',
    'z-index': '2147483647',
    translate: 'none',
  };
  for (const [name, value] of Object.entries(styles)) {
    copy.style.setProperty(name, value);
  }
  const root = element.getRootNode();
  const container =
    view && root instanceof view.ShadowRoot ? root : (doc.body ?? null);
  container?.append(copy);
  if (view && supportsPopover(view) && copy.isConnected) {
    copy.popover = 'manual';
    try {
      copy.showPopover();
    } catch {
      // Not shown (an element that can't be a popover): the fixed position
      // and the z-index stand in.
    }
  }
  return {
    element: copy,
    move(x, y) {
      copy.style.setProperty('translate', `${x - from.x}px ${y - from.y}px`);
    },
    remove() {
      copy.remove();
    },
  };
}
