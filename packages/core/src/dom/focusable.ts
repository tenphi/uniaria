/*
 * Portions adapted from React Spectrum (isFocusable.ts, isElementVisible.ts,
 * FocusScope.tsx):
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR REPRESENTATIONS OF ANY KIND, either express or implied. See
 * the License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * What can take focus, and in which order Tab visits it
 * (`docs/_internal/interaction-layer.md` §5.2, 5.44-48), after React Aria.
 *
 * - Focusable: a natively focusable element or any `[tabindex]`, not
 *   disabled, not `hidden`, not inside `inert`, and rendered and visible
 *   (`checkVisibility`, which also hides a closed `<details>` except its
 *   `<summary>`).
 * - Tabbable: focusable without `tabindex="-1"`. Of a radio group, only the
 *   checked radio is tabbable, or the first one when none is checked.
 */

import { deepActiveElement, stepAcross } from './shadow';
import type { InteractionContext } from './types';

const FOCUSABLE = [
  'input:not([type=hidden])',
  'select',
  'textarea',
  'button',
  'a[href]',
  'area[href]',
  // Only as the label of its `<details>`: any other one is plain text.
  'details > summary:first-of-type',
  'iframe',
  'object',
  'embed',
  'audio[controls]',
  'video[controls]',
  '[contenteditable]:not([contenteditable^="false"])',
];

// `:disabled` is also a control in a disabled `<fieldset>`; the attribute, a
// custom element that is no form control.
const FOCUSABLE_SELECTOR = [...FOCUSABLE, '[tabindex]:not([disabled])']
  .map((selector) => `${selector}:not(:disabled):not([hidden])`)
  .join(',');

const TABBABLE_SELECTOR = FOCUSABLE_SELECTOR.replaceAll(
  ':not([hidden])',
  ':not([hidden]):not([tabindex="-1"])',
);

export interface FocusableOptions {
  /** Only elements Tab reaches. */
  readonly isTabbable?: boolean;
  /** Further filter, such as skipping one part. */
  accept?(element: Element): boolean;
}

function isVisible(element: Element): boolean {
  return element.checkVisibility({ visibilityProperty: true });
}

function isInert(element: Element): boolean {
  return element.closest('[inert]') !== null;
}

export function isFocusable(element: Element): boolean {
  return (
    element.matches(FOCUSABLE_SELECTOR) &&
    !isInert(element) &&
    isVisible(element)
  );
}

/**
 * Whether the browser shows focus: what has it matches `:focus-visible`, or
 * nothing has it, when focus a script moves would match.
 */
export function isFocusShown(doc: Document): boolean {
  const active = deepActiveElement(doc);
  return !active || active === doc.body || active.matches(':focus-visible');
}

/**
 * Focuses `element` for a pointer press, as the browser's own press focus
 * would: without `:focus-visible`. A script's `focus()` turns it on when
 * nothing had focus before, as on the first press on a page, or when what
 * had it matched, so CSS that binds to it would show a ring that
 * `data-focus-visible` doesn't. Only then is it turned off by hand:
 * Chromium keeps it off until focus moves, where a key would otherwise turn
 * it on. `focusVisible` is only newly Baseline (February 2026): an older
 * browser ignores it, and the press still focuses.
 */
export function focusFromPress(element: HTMLElement): void {
  element.focus({
    preventScroll: true,
    ...(isFocusShown(element.ownerDocument) && { focusVisible: false }),
  });
}

/**
 * Whether `element` is or holds something that could take focus, shown or
 * not: for development checks on content that may be hidden, such as the
 * options of a closed Select.
 */
export function holdsFocusable(element: Element): boolean {
  return (
    element.matches(FOCUSABLE_SELECTOR) ||
    element.querySelector(FOCUSABLE_SELECTOR) !== null
  );
}

export function isTabbable(element: Element): boolean {
  return (
    element.matches(TABBABLE_SELECTOR) &&
    !isInert(element) &&
    isVisible(element)
  );
}

function radiosInGroup(radio: HTMLInputElement): HTMLInputElement[] {
  const { form } = radio;
  if (!form) {
    const selector = `input[type="radio"][name="${CSS.escape(radio.name)}"]`;
    return [
      ...(
        radio.getRootNode() as Document | ShadowRoot
      ).querySelectorAll<HTMLInputElement>(selector),
    ].filter((other) => !other.form);
  }
  // One radio comes back as the element itself, several as a RadioNodeList.
  const named = form.elements.namedItem(radio.name);
  if (!named) return [];
  if ('length' in named) {
    return [...(named as RadioNodeList)].filter(
      (node): node is HTMLInputElement =>
        (node as Element).localName === 'input',
    );
  }
  return [named as HTMLInputElement];
}

function isRadio(node: Node | null): node is HTMLInputElement {
  return (
    (node as Element | null)?.localName === 'input' &&
    (node as HTMLInputElement).type === 'radio'
  );
}

/**
 * A tree walker over the focusable (or tabbable) elements inside `root`,
 * in document order, starting at `from` when given. A walk never enters
 * `from` itself, so `nextNode()` from a container skips its contents.
 */
export function focusableWalker(
  root: Element,
  options: FocusableOptions & { readonly from?: Element } = {},
): TreeWalker {
  const { isTabbable: isTabbableOnly = false, accept, from } = options;
  const matches = isTabbableOnly ? isTabbable : isFocusable;
  const walker = root.ownerDocument.createTreeWalker(
    root,
    NodeFilter.SHOW_ELEMENT,
    {
      acceptNode(node) {
        const element = node as Element;
        if (from?.contains(element)) return NodeFilter.FILTER_REJECT;
        if (isTabbableOnly && isRadio(element)) {
          const group = radiosInGroup(element);
          const hasChecked = group.some((radio) => radio.checked);
          if (hasChecked ? !element.checked : false) {
            return NodeFilter.FILTER_REJECT;
          }
          // With none checked, the group is one stop: skip the rest of it.
          const current = walker.currentNode;
          if (
            !hasChecked &&
            isRadio(current) &&
            current.name === element.name
          ) {
            return NodeFilter.FILTER_REJECT;
          }
        }
        if (matches(element) && (!accept || accept(element))) {
          return NodeFilter.FILTER_ACCEPT;
        }
        return NodeFilter.FILTER_SKIP;
      },
    },
  );
  if (from) walker.currentNode = from;
  return walker;
}

/** The first focusable (or tabbable) element inside `root`. */
export function firstFocusable(
  root: Element,
  options: FocusableOptions = {},
): HTMLElement | null {
  return focusableWalker(root, options).nextNode() as HTMLElement | null;
}

/** The last focusable (or tabbable) element inside `root`. */
export function lastFocusable(
  root: Element,
  options: FocusableOptions = {},
): HTMLElement | null {
  const walker = focusableWalker(root, options);
  let last: Node | null = null;
  for (let node = walker.lastChild(); node; node = walker.lastChild()) {
    last = node;
  }
  return last as HTMLElement | null;
}

/**
 * Where Tab stops next in `root` after `from`, or first without one. It also
 * looks inside open shadow roots and slots, which `focusableWalker()` doesn't
 * enter. A radio group is one stop, as there. With `isWrapping`, it goes on
 * from the other end, up to `from`.
 */
export function nextTabStop(
  root: Element,
  from: Element | null,
  options: {
    readonly isBackward?: boolean;
    readonly isWrapping?: boolean;
    /** `false` also takes what only a script can focus. */
    readonly isTabbable?: boolean;
    accept?(element: Element): boolean;
  } = {},
): HTMLElement | null {
  const { isBackward = false, isWrapping = false, accept } = options;
  const matches = options.isTabbable === false ? isFocusable : isTabbable;
  const isStop = (element: Element) => {
    if (accept && !accept(element)) return false;
    // It hands focus to what is in it, which the walk visits itself.
    if (element.shadowRoot?.delegatesFocus) return false;
    if (matches === isFocusable || !isRadio(element)) return true;
    // The group, not the name: another form or root can have one of that name.
    const group = radiosInGroup(element);
    // A checked radio that Tab can't reach leaves the group to the others.
    return group.some((radio) => radio.checked && matches(radio))
      ? element.checked
      : !group.includes(from as HTMLInputElement);
  };
  const search = (start: Element): Element | null => {
    let current = stepAcross(root, start, isBackward);
    while (
      current &&
      current !== from &&
      !(matches(current) && isStop(current))
    ) {
      current = stepAcross(root, current, isBackward);
    }
    return current === from ? null : current;
  };
  const next =
    search(from ?? root) ?? (isWrapping && from ? search(root) : null);
  return next as HTMLElement | null;
}

/**
 * The focused element as `node`'s tree sees it, the `activeElement` of its
 * root: inside a shadow root the document's is the host, which an element
 * in the shadow root never equals. `null` while focus is outside the tree.
 */
export function focusedElementIn(node: Node): Element | null {
  const root = node.getRootNode() as Partial<DocumentOrShadowRoot>;
  return root.activeElement ?? null;
}

/**
 * Whether `element` or something in it is still the focused element. While a
 * `focusout` runs it tells what the event doesn't: focus that moves on has
 * left the element by then, and a window or tab that loses focus keeps it,
 * and gives it back.
 */
export function holdsFocus(element: Element | null | undefined): boolean {
  return !!element && element.contains(focusedElementIn(element));
}

/**
 * Runs a field's `leave` once focus has left it. Call the returned function
 * as a `focusout` runs, or as focus within ends:
 *
 * - `isHeld()` false: focus moved on, and `leave` runs at once.
 * - `isHeld()` true: only the window or tab lost focus. Most often the person
 *   comes back to the field and goes on. But a script may move focus
 *   meanwhile, and the browser fires no event for the field then. So it asks
 *   again as the window gets focus back, before any event of the element
 *   that has it now, and runs `leave` if the field no longer holds focus.
 *
 * It listens only while it waits. An element that left the page meanwhile is
 * forgotten, and so is one whose component stopped.
 */
export function createLeave(
  ctx: Pick<InteractionContext, 'effect' | 'batch'>,
): (
  element: Element | null | undefined,
  isHeld: () => boolean,
  leave: () => void,
) => void {
  let stopWaiting: (() => void) | undefined;
  ctx.effect(() => () => stopWaiting?.());
  return (element, isHeld, leave) => {
    stopWaiting?.();
    if (!isHeld()) return leave();
    const view = element?.ownerDocument.defaultView;
    if (!view) return;
    const onReturn = () => {
      stopWaiting?.();
      if (element.isConnected && !isHeld()) ctx.batch(leave);
    };
    view.addEventListener('focus', onReturn);
    stopWaiting = () => {
      view.removeEventListener('focus', onReturn);
      stopWaiting = undefined;
    };
  };
}

/** The opening that runs now, per document: one object for each. */
const settling = new WeakMap<Document, object>();

/**
 * Runs `move`, which gives focus its first place in a layer that opens:
 * `showModal()` focuses the first control, and the dialog moves it on. What
 * focus passes meanwhile was never entered by the person.
 * It lasts only while `move` runs, also when it throws: a control that takes
 * focus a moment later was given it on purpose.
 */
export function settleFocus(document: Document, move: () => void): void {
  // A layer that opens while another one's focus settles is part of it.
  if (settling.has(document)) return move();
  settling.set(document, {});
  try {
    move();
  } finally {
    settling.delete(document);
  }
}

/**
 * Tells focus that only passed a field from focus that left it: call
 * `arrive()` as focus comes in, and ask `isPassing()` as it goes. It passed
 * when both happened in the same opening of a layer (`settleFocus()`). A
 * field the person was in before is left as always, and so is one a layer
 * gave its first focus, also when another layer opens over it.
 */
export function passingFocus(document: () => Document | undefined): {
  arrive(): void;
  isPassing(): boolean;
} {
  const current = () => {
    const from = document();
    return from && settling.get(from);
  };
  let arrivedIn: object | undefined;
  return {
    arrive() {
      arrivedIn = current();
    },
    isPassing: () => arrivedIn !== undefined && arrivedIn === current(),
  };
}
