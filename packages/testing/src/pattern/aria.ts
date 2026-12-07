/*
 * Portions adapted from UI SDK (packages/core/src/testing/aria.ts and
 * packages/core/src/foundation/forms/form.ts):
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
 * Reading the DOM the way assistive technology does, for `checkPattern`:
 * roles, names, tab stops, id references, direction, and what a person
 * can't reach. Approximations from the DOM and computed styles, since a page
 * can't read the browser's accessibility tree. Adapted from UI SDK's
 * `aria.ts`, changed to UniAria's conventions.
 */

import { NAMED_BY_CONTENT, byId, roleOf } from './accessible-name';

export { accessibleName, byId, roleOf } from './accessible-name';

/** What takes focus, by Tab or by script. */
const FOCUSABLE =
  'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]:not([contenteditable=false])';

/** The attributes that name other elements by id. */
const REFERENCE_ATTRIBUTES = [
  'aria-controls',
  'aria-labelledby',
  'aria-describedby',
  'aria-activedescendant',
  'aria-owns',
];

/** Not rendered, so no person meets it: removed, `hidden`, or `inert`. */
export const isGone = (el: Element): boolean =>
  !el.isConnected || !!el.closest('[hidden], [inert]');

/**
 * Rendered but hidden from screen readers, or unreachable: focus must never
 * land here.
 */
export const isUnreachable = (el: Element): boolean =>
  !!el.closest('[aria-hidden="true"], [inert]');

/** Disabled natively or with `aria-disabled`, as UI SDK's forms read it. */
export const isDisabledElement = (el: Element): boolean =>
  el.matches(':disabled') || el.getAttribute('aria-disabled') === 'true';

/**
 * The parent the page renders an element in: the slot it's assigned to, or a
 * shadow root's host.
 */
const renderedParent = (el: Element): Element | null =>
  el.assignedSlot ??
  el.parentElement ??
  ((el.parentNode as ShadowRoot | null)?.host || null);

/**
 * Whether `display: none` on `el` or an element around it hides it.
 * `known` caches the answers of one pass.
 */
function isDisplayNone(
  el: Element | null,
  known: Map<Element, boolean>,
): boolean {
  if (!el) return false;
  let isHidden = known.get(el);
  if (isHidden === undefined) {
    isHidden =
      getComputedStyle(el).display === 'none' ||
      isDisplayNone(renderedParent(el), known);
    known.set(el, isHidden);
  }
  return isHidden;
}

/**
 * Whether styles hide `el`: `display: none` on it or an element around it,
 * like a closed branch its styles hide, or `visibility: hidden`, like an
 * action shown only on hover. Either takes it out of the tab order and
 * away from screen readers. `known` caches the answers of one pass.
 */
export function isUndisplayed(
  el: Element | null,
  known = new Map<Element, boolean>(),
): boolean {
  return (
    isDisplayNone(el, known) ||
    (!!el && getComputedStyle(el).visibility !== 'visible')
  );
}

interface WithRoleOptions {
  /**
   * Leave out what styles hide (the default). `false` keeps it, like a
   * collapsed tree branch's group, for structure checks.
   */
  readonly isDisplayedOnly?: boolean;
}

/**
 * Every element in `scope` with one of `roles`, in page order, leaving out
 * what isn't rendered or is hidden from screen readers, like a form's hidden
 * native input.
 */
export function withRole(
  scope: Element,
  roles: readonly string[],
  { isDisplayedOnly = true }: WithRoleOptions = {},
): Element[] {
  const known = new Map<Element, boolean>();
  return [...scope.querySelectorAll('*')].filter(
    (el) =>
      roles.includes(roleOf(el)) &&
      !isGone(el) &&
      !isUnreachable(el) &&
      (!isDisplayedOnly || !isUndisplayed(el, known)),
  );
}

/**
 * Whether an attribute is `"true"` or `"false"`, as a boolean state must be.
 */
export const hasBoolean = (el: Element, attribute: string): boolean =>
  ['true', 'false'].includes(el.getAttribute(attribute) ?? '');

/**
 * A checked state as a screen reader reads it: `aria-checked`, or a native
 * input's `checked`.
 */
export const checkedOf = (el: Element): string =>
  el instanceof HTMLInputElement && !el.hasAttribute('aria-checked')
    ? String(el.checked)
    : (el.getAttribute('aria-checked') ?? '');

/**
 * `aria-readonly` says a control keeps its state: it takes focus, never a
 * change.
 */
export const isReadOnly = (el: Element): boolean =>
  el.getAttribute('aria-readonly') === 'true';

function isTabStop(el: Element, known: Map<Element, boolean>): boolean {
  if (!el.matches(FOCUSABLE) || isGone(el)) return false;
  if ((el as HTMLElement).tabIndex < 0 || el.matches(':disabled')) {
    return false;
  }
  if (el instanceof HTMLInputElement && el.type === 'hidden') return false;
  if (isUndisplayed(el, known)) return false;
  // Native radios that share a name are one stop: the checked one, else the
  // first Tab can reach.
  if (el instanceof HTMLInputElement && el.type === 'radio' && el.name) {
    const tree = el.getRootNode() as Document | ShadowRoot;
    const group = [
      ...tree.querySelectorAll<HTMLInputElement>('input[type=radio]'),
    ].filter(
      (radio) =>
        radio.name === el.name &&
        radio.form === el.form &&
        !radio.matches(':disabled') &&
        !isUndisplayed(radio, known),
    );
    return el === (group.find((radio) => radio.checked) ?? group[0]);
  }
  return true;
}

/** The elements in `scope`, itself included, that Tab stops at. */
export function tabStops(scope: Element): Element[] {
  const known = new Map<Element, boolean>();
  return [scope, ...scope.querySelectorAll(FOCUSABLE)].filter((el) =>
    isTabStop(el, known),
  );
}

/**
 * The elements in `scope` that can take focus, by Tab or by script, like roving
 * items.
 */
export function focusables(scope: Element): Element[] {
  const known = new Map<Element, boolean>();
  return [...scope.querySelectorAll(FOCUSABLE)].filter(
    (el) =>
      !isGone(el) &&
      !el.matches(':disabled') &&
      !(el instanceof HTMLInputElement && el.type === 'hidden') &&
      !isUndisplayed(el, known),
  );
}

/**
 * The element that has focus, as the tree `node` is in sees it: inside a
 * shadow root, the element there that has focus or holds it, since the
 * document only sees the host. When focus is outside that tree, the one
 * the tree around it sees, out to the document's.
 */
export function activeElementOf(node: Node): Element | null {
  let tree = node.getRootNode();
  while (tree instanceof ShadowRoot) {
    if (tree.activeElement) return tree.activeElement;
    tree = tree.host.getRootNode();
  }
  return node.ownerDocument?.activeElement ?? null;
}

/** The ids an attribute lists. */
export const ids = (el: Element, attribute: string): string[] =>
  (el.getAttribute(attribute) ?? '').split(/\s+/).filter(Boolean);

const textOf = (el: Element): string =>
  (el.textContent ?? '').replace(/\s+/g, ' ').trim();

export interface DanglingReference {
  readonly el: Element;
  readonly attribute: string;
  readonly id: string;
}

/**
 * The id references in `scope` that point at nothing, with the attribute that
 * holds each.
 */
export function danglingReferences(scope: Element): DanglingReference[] {
  const dangling: DanglingReference[] = [];
  // What isn't rendered says nothing to anyone, like a popup that closed.
  const rendered = [scope, ...scope.querySelectorAll('*')].filter(
    (el) => !isGone(el),
  );
  for (const el of rendered) {
    for (const attribute of REFERENCE_ATTRIBUTES) {
      // A closed popup's trigger may point at a popup that isn't rendered,
      // as axe allows: aria-controls with aria-expanded=false.
      if (
        attribute === 'aria-controls' &&
        el.getAttribute('aria-expanded') === 'false'
      ) {
        continue;
      }
      for (const id of ids(el, attribute)) {
        if (!byId(el, id)) dangling.push({ el, attribute, id });
      }
    }
  }
  return dangling;
}

/**
 * Whether `el` reads right to left: the nearest `dir`, else its computed
 * direction.
 */
export function isRtl(el: Element): boolean {
  const dir = el.closest('[dir]')?.getAttribute('dir')?.toLowerCase();
  if (dir === 'rtl' || dir === 'ltr') return dir === 'rtl';
  return getComputedStyle(el).direction === 'rtl';
}

/**
 * A short selector that names an element in a problem, like
 * `button#tabs-b[role=tab]`.
 */
export function describeElement(el: Element | null | undefined): string {
  if (!el) return 'nothing';
  if (el === el.ownerDocument.body) return 'body';
  const role = el.getAttribute('role');
  const selector = `${el.localName}${el.id ? `#${el.id}` : ''}${role ? `[role=${role}]` : ''}`;
  // Without an id, the start of its text tells an item from its siblings. A
  // container's text is all its items', which tells nothing.
  if (el.id || (el.children.length && !NAMED_BY_CONTENT.has(roleOf(el)))) {
    return selector;
  }
  const text = textOf(el).slice(0, 24);
  return text ? `${selector} "${text}"` : selector;
}
