/**
 * Names, rows and sections (agent bridge spec, Labels, rows and sections):
 * what a screen reader reads for an element, the other text on the row a
 * component sits on, as "Jane Doe" names the menu on her row, and the
 * labelled regions around it, so two components with one label tell apart.
 * Text inside `data-agent-hidden` never counts, and a label inside
 * `data-agent-secret` names nothing outside that region.
 *
 * Adapted from UI SDK (https://github.com/vercel-labs/ui),
 * packages/core/src/page/observe/marks.ts and registry.ts, at
 * 0.1.0-beta.24. Copyright Vercel, Inc. Licensed under the Apache License,
 * Version 2.0: https://www.apache.org/licenses/LICENSE-2.0
 */

import {
  composedClosest,
  composedContains,
  isOffLimits,
  UNREAD,
} from './marks';

/**
 * Widgets whose text is no part of the text around them, as a submenu's
 * inside its item (Accessible Name Computation, step 2F: their roles take
 * no name from content).
 */
const NESTED_WIDGETS =
  '[role="menu"], [role="menubar"], [role="listbox"], [role="tree"], ' +
  '[role="treegrid"], [role="grid"], [role="tablist"], [role="dialog"], ' +
  '[role="alertdialog"]';

/** Roles whose name comes from their content (Accessible Name Computation). */
const NAMED_BY_CONTENT = new Set([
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
  'tooltip',
  'treeitem',
]);

/** The element's role: its own, else the one HTML gives it. */
export function roleOf(element: Element): string {
  const explicit = element.getAttribute('role')?.trim().split(/\s+/)[0];
  if (explicit) return explicit;
  switch (element.localName) {
    case 'button':
    case 'summary':
      return 'button';
    case 'a':
      return element.hasAttribute('href') ? 'link' : '';
    case 'option':
      return 'option';
    case 'h1':
    case 'h2':
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6':
      return 'heading';
    case 'td':
      return 'cell';
    case 'th':
      return 'columnheader';
    case 'input': {
      const type = element.getAttribute('type');
      if (type === 'checkbox' || type === 'radio') return type;
      return type === 'button' || type === 'submit' || type === 'reset'
        ? 'button'
        : 'textbox';
    }
    default:
      return '';
  }
}

/** Whether an element shows its text apart from what is around it. */
function isApart(element: Element): boolean {
  if (element.localName === 'br') return true;
  const view = element.ownerDocument.defaultView;
  const display = view?.getComputedStyle(element).display ?? 'inline';
  return !display.startsWith('inline') && display !== 'contents';
}

/**
 * An element's text as it reads, with its spaces collapsed and one between
 * its blocks, without what a field holds, what is hidden, what screen
 * readers skip, what `data-agent-hidden` keeps from agents and what a
 * `data-agent-secret` region inside it holds, without widgets nested in it
 * (a submenu in its item), and without the elements in `skip`.
 */
export function textOf(element: Element, skip: readonly Element[] = []) {
  let text = '';
  const walk = (node: Node) => {
    for (const child of node.childNodes) {
      if (child.nodeType === 3) {
        text += child.textContent ?? '';
      } else if (
        child.nodeType === 1 &&
        !skip.includes(child as Element) &&
        !(child as Element).matches(UNREAD) &&
        !(child as Element).matches(NESTED_WIDGETS) &&
        !(child as Element).hasAttribute('data-agent-hidden') &&
        !(child as Element).hasAttribute('data-agent-secret') &&
        (child as Element).getAttribute('aria-hidden') !== 'true'
      ) {
        const before = text;
        text = '';
        walk(child);
        const own =
          text.trim() && isApart(child as Element) ? ` ${text} ` : text;
        text = before + own;
      }
    }
  };
  walk(element);
  return text.replace(/\s+/g, ' ').trim();
}

/** The elements `aria-labelledby` names, in the element's root. */
function namersOf(element: Element): Element[] {
  const root = element.getRootNode() as Node & {
    getElementById?: (id: string) => Element | null;
  };
  return (element.getAttribute('aria-labelledby') ?? '')
    .split(/\s+/)
    .flatMap((id) => (id && root.getElementById?.(id)) || []);
}

/** The `<label>`s of a labelable element. */
function labelsOf(element: Element): Element[] {
  const labels = (element as HTMLInputElement).labels;
  return labels ? [...labels] : [];
}

/**
 * An element's accessible name, in the order Accessible Name Computation
 * reads it: `aria-labelledby`, `aria-label`, its `<label>`s or a
 * fieldset's legend, its content for a role named by its content, then
 * `title`. A source agents may not read names nothing: one inside
 * `data-agent-hidden`, or inside a `data-agent-secret` region the element
 * isn't in.
 */
export function nameOf(element: Element): string {
  const isReadable = (source: Element) => {
    if (isOffLimits([source])) return false;
    const region = composedClosest(source, '[data-agent-secret]');
    return !region || (source !== element && composedContains(region, element));
  };
  const read = (sources: readonly Element[]) =>
    sources
      .filter(isReadable)
      .map((source) => textOf(source))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  const byLabelledBy = read(namersOf(element));
  if (byLabelledBy) return byLabelledBy;
  const byLabel = element.getAttribute('aria-label')?.trim();
  if (byLabel) return byLabel;
  const byLabels = read(labelsOf(element));
  if (byLabels) return byLabels;
  if (element.localName === 'fieldset') {
    const legend = [...element.children].find(
      (child) => child.localName === 'legend',
    );
    const byLegend = legend ? read([legend]) : '';
    if (byLegend) return byLegend;
  }
  if (NAMED_BY_CONTENT.has(roleOf(element)) && isReadable(element)) {
    const byContent = textOf(element);
    if (byContent) return byContent;
  }
  return element.getAttribute('title')?.trim() ?? '';
}

/** A table's header row holds column titles, not a record. */
const isHeaderRow = (row: Element) =>
  !!row.closest('thead') ||
  (row.children.length > 0 &&
    [...row.children].every(
      (cell) =>
        cell.localName === 'th' || cell.getAttribute('role') === 'columnheader',
    ));

/**
 * The row a component is on, when it's on one that isn't a header's or its
 * own: the `li`, `tr`, `[role=row]` or `[role=listitem]` around `anchor`.
 */
export function rowElementOf(
  anchor: Element | undefined,
  elements: readonly Element[],
): Element | undefined {
  const row = anchor?.closest('li, tr, [role=row], [role=listitem]');
  if (
    !row ||
    isHeaderRow(row) ||
    elements.some((element) => element.contains(row))
  ) {
    return undefined;
  }
  return row;
}

/**
 * The text on a component's row that isn't its own, its parts' or its
 * labels', so an agent knows which row it is.
 */
export function rowOf(
  row: Element | undefined,
  elements: readonly Element[],
): string | undefined {
  if (!row) return undefined;
  const own = elements.flatMap((element) => [element, ...labelsOf(element)]);
  const words: string[] = [];
  const walker = row.ownerDocument.createTreeWalker(row, 4);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (
      parent &&
      !own.some((element) => element.contains(node)) &&
      !isOffLimits([parent]) &&
      !parent.closest(UNREAD) &&
      parent.closest('[aria-hidden="true"]') === null &&
      node.textContent?.trim()
    ) {
      words.push(node.textContent.trim());
    }
  }
  return words.join(' ').slice(0, 200) || undefined;
}

const REGIONS =
  '[role=tabpanel], [role=region], [role=group], fieldset, section';

/**
 * The names of the labelled regions around `anchor`, outermost first, like
 * a tab's panel and a section in it.
 */
export function sectionsOf(
  anchor: Element | undefined,
  elements: readonly Element[],
): string[] {
  const names: string[] = [];
  let region = anchor?.parentElement?.closest(REGIONS);
  while (region) {
    const name = !elements.includes(region) && nameOf(region).slice(0, 80);
    if (name) names.unshift(name);
    region = region.parentElement?.closest(REGIONS);
  }
  return names;
}
