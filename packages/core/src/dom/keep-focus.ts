/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/focus/keep-focus.ts):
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
 * Keeping focus on an element while the DOM around it changes (owner,
 * 2026-12-08, #362): a list the app sorts again, a keyed diff that moves a
 * node, an item a framework renders anew under the same key. A focused node
 * that a script moves or removes loses focus to the body, and only React
 * puts it back after its commit. UI SDK's `keepFocus`, which
 * `createReorder`, `createTransfer`, `createTreeReorder` and `createSpans`
 * build on.
 *
 * - **When.** Focus goes back to the element `target()` returns, read each
 *   time, a microtask later and a task later (a framework renders a
 *   microtask later, as Vue does, or a task later). Then, for as long as
 *   the person doesn't act again (a pointer pressed, a key), focus doesn't
 *   go to another element, and `KEEP_FOCUS_MS` haven't passed, every change
 *   in the target's tree is a moment to put it back too: an app may apply
 *   the move once a server answers, and Firefox and WebKit drop focus
 *   without a `focusout`, so a mutation observer hears it (#363).
 * - **Only lost focus.** It moves focus only when focus is lost: on the
 *   body, nowhere, on an element that left the document, on a disabled or
 *   inert one (Chromium moves focus off it a frame later), or on an
 *   ancestor of the target (Safari focuses the nearest focusable ancestor
 *   of a pressed button). Focus anywhere else stays where it is, and
 *   focus that isn't on the target or lost when it's called is never
 *   moved.
 * - **How.** It focuses without scrolling, then scrolls the element into
 *   view as little as needed, since Chromium's own focus scroll centres
 *   it. The focus is marked as restored (`restoreFocus`), so a tooltip
 *   doesn't open for it.
 *
 * Where it differs from UI SDK: UI SDK puts focus back once, a microtask
 * and a task later; this follows later renders as above, scrolls the
 * element into view, marks the focus as restored, reads focus in the
 * target's own tree (a shadow root's), and returns a function that stops.
 * React Aria has no such helper: its collections keep a focused key in
 * state and each item focuses itself when it renders as that key
 * (`useSelectableItem`), and a drop moves focus after 50 ms
 * (`useDroppableCollection`).
 */

import { focusedElementIn } from './focusable';
import { restoreFocus } from './restore-focus';

/** How long focus that a change in the tree drops is still put back, in ms. */
const KEEP_FOCUS_MS = 10_000;

/** A shadow root's host, or the parent node. */
const parentOf = (node: Node): Node | null =>
  node.parentNode ?? (node as Partial<ShadowRoot>).host ?? null;

/** Whether `ancestor` holds `node`, across shadow roots. */
function holds(ancestor: Node, node: Node): boolean {
  for (let current: Node | null = node; current; current = parentOf(current)) {
    if (current === ancestor) return true;
  }
  return false;
}

/**
 * Whether focus is lost for `element`: on the body or nowhere, or where it
 * can't stay or only stands in for it, read in the element's own tree.
 */
function isFocusLost(element: HTMLElement): boolean {
  const doc = element.ownerDocument;
  const top = doc.activeElement;
  if (!top || top === doc.body) return true;
  const active = focusedElementIn(element) ?? top;
  if (active === element) return false;
  return (
    !active.isConnected ||
    active.matches(':disabled') ||
    active.closest('[inert]') !== null ||
    holds(active, element)
  );
}

const noop = () => undefined;

/**
 * Puts focus back on the element `target()` returns when a change in the
 * DOM drops it, until the person acts again. Call it while focus is on the
 * element, or just lost from it, before or after the change. Returns a
 * function that stops; it stops by itself after 10 seconds.
 */
export function keepFocus(
  target: () => HTMLElement | null | undefined,
): () => void {
  const element = target();
  if (element?.isConnected) {
    const active = focusedElementIn(element);
    if (!isFocusLost(element) && !(active && holds(element, active))) {
      return noop;
    }
  }

  let isStopped = false;
  const restore = () => {
    if (isStopped) return;
    const current = target();
    if (!current?.isConnected || !isFocusLost(current)) return;
    restoreFocus(current, { preventScroll: true });
    current.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };
  queueMicrotask(restore);

  const view = element?.ownerDocument.defaultView;
  if (!element || !view) {
    const timer = setTimeout(restore);
    return () => {
      isStopped = true;
      clearTimeout(timer);
    };
  }

  view.setTimeout(restore);
  // The target's tree and the trees around it: a framework may move the
  // host of the shadow root the target sits in.
  const observer = new view.MutationObserver(restore);
  const roots = new Set<Node>([element.ownerDocument]);
  for (
    let root: Node | undefined = element.getRootNode();
    root;
    root = (root as Partial<ShadowRoot>).host?.getRootNode()
  ) {
    roots.add(root);
  }
  for (const root of roots) {
    observer.observe(root, { childList: true, subtree: true });
  }
  // Focus that goes to another element on purpose ends it; focus that goes
  // into the target, or to an ancestor that stands in for it, doesn't.
  const onFocusIn = (event: FocusEvent) => {
    const node = (event.composedPath()[0] ?? event.target) as Node | null;
    const current = target();
    if (node && current && (holds(current, node) || holds(node, current))) {
      return;
    }
    stop();
  };
  const timer = view.setTimeout(() => stop(), KEEP_FOCUS_MS);
  const stop = () => {
    if (isStopped) return;
    isStopped = true;
    observer.disconnect();
    view.clearTimeout(timer);
    view.removeEventListener('focusin', onFocusIn, true);
    view.removeEventListener('pointerdown', stop, true);
    view.removeEventListener('keydown', stop, true);
  };
  view.addEventListener('focusin', onFocusIn, true);
  view.addEventListener('pointerdown', stop, true);
  view.addEventListener('keydown', stop, true);
  return stop;
}
