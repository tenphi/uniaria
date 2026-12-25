/*
 * Portions adapted from UI SDK (packages/core/src/testing/pattern-context.ts):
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
 * What every pattern check shares: the problems found so far, keys pressed
 * the way a person presses them and checked after each one, and the static
 * rules several patterns hold, like names, orientation and owned roles.
 * Adapted from UI SDK's `pattern-context.ts`; keys are real input
 * (`./input`).
 */

import {
  accessibleName,
  activeElementOf,
  byId,
  danglingReferences,
  describeElement,
  ids,
  isGone,
  isUndisplayed,
  isUnreachable,
  roleOf,
  withRole,
} from './aria';
import { pressKey, settle } from './input';

/**
 * Thrown to stop pressing keys once the rest would mean nothing, like after
 * focus falls to the body, where every later key would go.
 */
export const STOPPED = new Error('checkPattern stopped pressing keys.');

export type Orientation = 'horizontal' | 'vertical';

/** The orientation a role has when `aria-orientation` doesn't say. */
const DEFAULT_ORIENTATION: Readonly<Record<string, Orientation>> = {
  listbox: 'vertical',
  menu: 'vertical',
  menubar: 'horizontal',
  scrollbar: 'vertical',
  slider: 'horizontal',
  tablist: 'horizontal',
  toolbar: 'horizontal',
  tree: 'vertical',
};

/**
 * Widget roles a composite may not hold besides its own items, like a button in
 * a listbox.
 */
const WIDGET_ROLES: ReadonlySet<string> = new Set([
  'button',
  'checkbox',
  'combobox',
  'gridcell',
  'link',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'option',
  'radio',
  'slider',
  'switch',
  'tab',
  'textbox',
  'treeitem',
]);

export interface PressOptions {
  /** Whether focus may leave the page, as Tab does past its last stop. */
  readonly canLeavePage?: boolean;
}

/** What every pattern check receives. */
export interface PatternContext {
  /** The element `checkPattern` was given. */
  readonly root: Element;
  readonly doc: Document;
  /** Every problem found so far, each once. */
  readonly problems: ReadonlySet<string>;
  /** Records a problem with an element, once. */
  problem(el: Element | null | undefined, rule: string): void;
  /**
   * The element that has focus, as the root's tree sees it: in a shadow
   * root, the element there, not the host the document sees.
   */
  active(): Element | null;
  /**
   * Presses a key on the focused element, then checks focus wasn't lost or
   * hidden. With `canLeavePage`, focus may leave the page, as Tab past its
   * last stop moves it to the browser.
   */
  press(key: string, options?: PressOptions): Promise<void>;
  /**
   * Focuses an element, as Tab or a script would, and waits for what that
   * schedules. Stops the check when focus isn't on it or inside it then.
   */
  focus(el: Element): Promise<void>;
  /** Checks the id references in the root and every watched popup. */
  checkReferences(): void;
  /** Checks id references in a popup that renders outside the root too. */
  watch(el: Element): void;
}

export function createContext(root: Element): PatternContext {
  const doc = root.ownerDocument;
  const problems = new Set<string>();
  // Where id references are checked after every key: the root, and popups that
  // render elsewhere.
  const watched = new Set<Element>([root]);

  const problem = (el: Element | null | undefined, rule: string): void => {
    problems.add(`${describeElement(el)}: ${rule}`);
  };

  function checkReferences(): void {
    for (const scope of watched) {
      for (const { el, attribute, id } of danglingReferences(scope)) {
        problem(
          el,
          `${attribute} points at "${id}", which isn't in the page; every id reference names a real element (ARIA).`,
        );
      }
    }
  }

  const active = (): Element | null => activeElementOf(root);

  async function press(
    key: string,
    { canLeavePage = false }: PressOptions = {},
  ): Promise<void> {
    const before = active();
    await pressKey(key);
    const after = active();
    if (!after || after === doc.body || after === doc.documentElement) {
      // Focus on the body of a page that has lost focus is in the browser.
      if (canLeavePage && !doc.hasFocus()) return;
      problem(
        before,
        `after ${key}, focus fell to the body; a key never loses focus (APG: keyboard interface).`,
      );
      throw STOPPED;
    }
    if (isUnreachable(after)) {
      problem(
        after,
        `after ${key}, focus is inside aria-hidden or inert content, where a screen reader can't follow it.`,
      );
    }
    checkReferences();
  }

  async function focus(el: Element): Promise<void> {
    (el as HTMLElement).focus();
    await settle();
    // Focus on another element would send the next keys there.
    const now = activeElementOf(el);
    if (now && (now === el || el.contains(now))) return;
    problem(el, "can't take focus.");
    throw STOPPED;
  }

  return {
    root,
    doc,
    problems,
    problem,
    active,
    press,
    focus,
    checkReferences,
    watch: (el) => {
      watched.add(el);
    },
  };
}

/**
 * The pattern's element: the root, one inside it, or a popup its root or a part
 * of it controls.
 */
export function findWidget(
  context: PatternContext,
  roles: readonly string[],
): Element | undefined {
  const { root } = context;
  if (roles.includes(roleOf(root))) return root;
  const inside = withRole(root, roles)[0];
  if (inside) return inside;
  for (const el of [root, ...root.querySelectorAll('[aria-controls]')]) {
    for (const id of ids(el, 'aria-controls')) {
      const popup = byId(el, id);
      if (popup && roles.includes(roleOf(popup))) return popup;
    }
  }
  return undefined;
}

export function requireName(
  context: PatternContext,
  el: Element,
  source: string,
): void {
  if (!accessibleName(el)) {
    context.problem(
      el,
      `has no accessible name; give it aria-label or aria-labelledby (APG ${source}).`,
    );
  }
}

/**
 * The orientation assistive technology reads, from `aria-orientation` or
 * the role's default. A `data-orientation` that says otherwise is a
 * problem: the arrows a person is told to use aren't the ones that work.
 */
export function orientationOf(
  context: PatternContext,
  el: Element,
): Orientation {
  const fallback = DEFAULT_ORIENTATION[roleOf(el)];
  const aria = el.getAttribute('aria-orientation');
  const laidOut = el.getAttribute('data-orientation');
  const read =
    aria === 'horizontal' || aria === 'vertical'
      ? aria
      : (fallback ?? 'vertical');
  if (laidOut && fallback && laidOut !== read) {
    context.problem(
      el,
      `is ${laidOut} (data-orientation) but tells assistive technology it's ${read}; set aria-orientation="${laidOut}" (ARIA: aria-orientation).`,
    );
  }
  return read;
}

export interface Arrows {
  readonly next: string;
  readonly previous: string;
}

/**
 * The arrows that move forward and back along an orientation. Horizontal ones
 * swap right to left.
 */
export function arrowsFor(orientation: Orientation, isRtl: boolean): Arrows {
  if (orientation === 'vertical') {
    return { next: 'ArrowDown', previous: 'ArrowUp' };
  }
  return isRtl
    ? { next: 'ArrowLeft', previous: 'ArrowRight' }
    : { next: 'ArrowRight', previous: 'ArrowLeft' };
}

/**
 * Flags widgets inside a composite that it can't own, like a button in a
 * listbox, leaving out what isn't rendered or is hidden from screen readers.
 */
export function checkOwned(
  context: PatternContext,
  container: Element,
  allowed: readonly string[],
  source: string,
  /** Elements that may be there all the same. */
  isAllowed: (el: Element) => boolean = () => false,
): void {
  const known = new Map<Element, boolean>();
  for (const el of container.querySelectorAll('*')) {
    const role = roleOf(el);
    if (
      !WIDGET_ROLES.has(role) ||
      allowed.includes(role) ||
      isAllowed(el) ||
      isGone(el) ||
      isUnreachable(el) ||
      isUndisplayed(el, known)
    ) {
      continue;
    }
    context.problem(
      el,
      `is a ${role} inside a ${roleOf(container)}, which owns only ${allowed.join(' and ')} elements (APG ${source}).`,
    );
  }
}

/**
 * The element whose `aria-controls` names a popup, outside the popup itself.
 */
export function triggerOf(popup: Element): Element | undefined {
  if (!popup.id) return undefined;
  const tree = popup.getRootNode() as Document | ShadowRoot;
  return [...tree.querySelectorAll('[aria-controls]')].find(
    (el) => !popup.contains(el) && ids(el, 'aria-controls').includes(popup.id),
  );
}

/** The popup with one of `roles` that an element's `aria-controls` names. */
export function popupOf(
  el: Element,
  roles: readonly string[],
): Element | undefined {
  for (const id of ids(el, 'aria-controls')) {
    const popup = byId(el, id);
    if (popup && roles.includes(roleOf(popup))) return popup;
  }
  return undefined;
}

/**
 * Whether a popup is open: rendered, and not hidden by `hidden` or `display:
 * none`.
 */
export const isShown = (el: Element | null | undefined): boolean =>
  !!el && !isGone(el) && !isUndisplayed(el);
