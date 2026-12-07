/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/text/accessible-name.ts):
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
 * An element's role and accessible name, close to how browsers compute them
 * (https://www.w3.org/TR/accname-1.2/#computation-steps), for
 * `checkPattern`. It reads the DOM and computed styles, not the browser's
 * accessibility tree, which a page can't read: an approximation that covers
 * what the patterns use. Adapted from UI SDK's accessible name, changed to
 * UniAria's conventions.
 */

/**
 * The roles elements have without a `role` attribute, for the ones patterns
 * use.
 */
const IMPLICIT_ROLES: readonly (readonly [selector: string, role: string])[] = [
  ['button', 'button'],
  [
    'input[type=button], input[type=submit], input[type=reset], input[type=image]',
    'button',
  ],
  ['a[href]', 'link'],
  ['input[type=checkbox][switch]', 'switch'],
  ['input[type=checkbox]', 'checkbox'],
  ['input[type=radio]', 'radio'],
  ['input[type=range]', 'slider'],
  ['dialog', 'dialog'],
  ['h1, h2, h3, h4, h5, h6', 'heading'],
];

/**
 * Roles whose name can come from the element's text. The others need
 * `aria-label`, `aria-labelledby`, a label element or `title`.
 */
export const NAMED_BY_CONTENT: ReadonlySet<string> = new Set([
  'button',
  'cell',
  'checkbox',
  'columnheader',
  'gridcell',
  'heading',
  'link',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'option',
  'radio',
  'row',
  'rowheader',
  'switch',
  'tab',
  'treeitem',
]);

/**
 * The element's role: its first `role` token, else its implicit role, else
 * `''`.
 */
export function roleOf(el: Element): string {
  const explicit = el.getAttribute('role')?.trim().split(/\s+/)[0];
  if (explicit) return explicit;
  return IMPLICIT_ROLES.find(([selector]) => el.matches(selector))?.[1] ?? '';
}

/**
 * The element an id names in the tree `el` is in, so an id inside a shadow root
 * is found.
 */
export function byId(el: Element, id: string): Element | null {
  const root = el.getRootNode();
  return root instanceof Document || root instanceof ShadowRoot
    ? root.getElementById(id)
    : null;
}

/** Hidden from everyone, by attribute or by styles. */
function isHiddenFromAll(el: Element): boolean {
  if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') {
    return true;
  }
  const style = el.ownerDocument.defaultView?.getComputedStyle(el);
  return style?.display === 'none' || style?.visibility === 'hidden';
}

/**
 * The text of the elements `aria-labelledby` names, each by its `aria-label` or
 * its content.
 */
function labelledByOf(el: Element): string {
  return (el.getAttribute('aria-labelledby') ?? '')
    .split(/\s+/)
    .map((id) => (id ? byId(el, id) : null))
    .filter((label): label is Element => label !== null)
    .map(
      (label) =>
        label.getAttribute('aria-label')?.trim() || contentOf(label, true),
    )
    .join(' ');
}

/** The labels a browser gives submit and reset buttons without a value. */
const DEFAULT_BUTTON_LABELS: Readonly<Record<string, string>> = {
  submit: 'Submit',
  reset: 'Reset',
};

/**
 * What an element is called by its own markup: an image's alt, a button
 * input's value, a fieldset's legend, an icon's `<title>`.
 */
function embeddedName(el: Element): string {
  if (el.localName === 'img') return el.getAttribute('alt') ?? '';
  if (el instanceof HTMLInputElement) {
    if (el.type === 'image') return el.alt || el.value;
    if (!/^(button|submit|reset)$/.test(el.type)) return '';
    return el.value || (DEFAULT_BUTTON_LABELS[el.type] ?? '');
  }
  if (el.localName === 'fieldset') {
    const legend = [...el.children].find(
      (child) => child.localName === 'legend',
    );
    return legend ? contentOf(legend) : '';
  }
  if (el.localName !== 'svg') return '';
  return (
    [...el.children].find((child) => child.localName === 'title')
      ?.textContent ?? ''
  );
}

/**
 * What an element inside another's content adds to its name
 * (https://www.w3.org/TR/accname-1.2/#step2): its `aria-labelledby`, unless
 * this is already one's text, its `aria-label`, its image's alt, its
 * content, then its title. A field inside a label adds nothing, so a label
 * doesn't repeat the name of the field it names.
 */
function nameWithin(
  el: Element,
  isLabelling: boolean,
  isWithinHidden: boolean,
): string {
  if (el.matches('input, select, textarea')) return '';
  const own =
    (!isLabelling && labelledByOf(el)) ||
    el.getAttribute('aria-label')?.trim() ||
    embeddedName(el);
  if (own) return ` ${own} `;
  // An icon's drawing isn't text.
  if (el.localName === 'svg') return '';
  const content = contentOf(el, isLabelling, isWithinHidden);
  const title = el.getAttribute('title');
  return content || (title ? ` ${title} ` : '');
}

/**
 * The text an element's content names it with, without its hidden
 * descendants. A hidden element can still name another through
 * `aria-labelledby`, and then gives all its text, as browsers do.
 */
function contentOf(
  el: Element,
  isLabelling = false,
  isWithinHidden?: boolean,
): string {
  let text = '';
  for (const node of el.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.nodeValue;
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const child = node as Element;
      // Asked only here, since it reads computed styles and plain text never
      // needs them.
      isWithinHidden ??= isHiddenFromAll(el);
      if (!isWithinHidden && isHiddenFromAll(child)) continue;
      const name = nameWithin(child, isLabelling, isWithinHidden);
      text += isApart(child, name) ? ` ${name} ` : name;
    }
  }
  return text;
}

/**
 * Whether an element stands apart from its neighbors in a name, as Chromium
 * joins them: anything but plain inline content, like a flex item or an
 * inline-block. An empty inline-block doesn't, so an icon between two words
 * leaves them joined.
 */
function isApart(el: Element, name: string): boolean {
  const display = el.ownerDocument.defaultView?.getComputedStyle(el).display;
  return (
    !!display &&
    display !== 'inline' &&
    (!display.startsWith('inline') || !!name.trim())
  );
}

const collapse = (text: string): string => text.replace(/\s+/g, ' ').trim();

/**
 * The labels of a labelable element. A custom element can hold its own value
 * in a `labels` property, so it is read only when it is a `NodeList`.
 */
function labelElements(el: Element): HTMLLabelElement[] {
  const labels = (el as { labels?: unknown }).labels;
  return labels instanceof NodeList
    ? [...(labels as NodeListOf<HTMLLabelElement>)]
    : [];
}

const labelsOf = (el: Element): string =>
  labelElements(el)
    .map((label) => contentOf(label))
    .join(' ');

/** Where a name comes from, in the order browsers take them. */
const NAME_SOURCES: readonly ((el: Element) => string)[] = [
  labelledByOf,
  (el) => el.getAttribute('aria-label') ?? '',
  labelsOf,
  embeddedName,
  (el) => (NAMED_BY_CONTENT.has(roleOf(el)) ? contentOf(el) : ''),
  (el) => el.getAttribute('title') ?? '',
];

/**
 * An approximate accessible name: what `aria-labelledby`, `aria-label`,
 * labels, an image's alt, a button input's value, content for roles named
 * by it, or `title` give,
 * with whitespace collapsed. Content counts its images' alt, its icons'
 * names and its elements' own labels.
 */
export function accessibleName(el: Element): string {
  for (const source of NAME_SOURCES) {
    const name = collapse(source(el));
    if (name) return name;
  }
  return '';
}
