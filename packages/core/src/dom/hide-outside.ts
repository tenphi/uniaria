/*
 * Portions adapted from React Spectrum (ariaHideOutside.ts):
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
 * Hide outside: takes everything outside a set of target elements away from
 * assistive technology while a modal is open
 * (`docs/_internal/interaction-layer.md` §9), after React Aria's
 * `ariaHideOutside`
 * (`references/react-spectrum/packages/react-aria/src/overlays/ariaHideOutside.ts`).
 *
 * - Every element under the root that is not a target, an ancestor of one or
 *   inside one gets `aria-hidden="true"`, or `inert` with `shouldUseInert`.
 *   Hiding an element hides its subtree, so the walk never descends into
 *   one, with one exception: VoiceOver ignores `aria-hidden` on a
 *   `role="row"` (WebKit 222623), so a hidden row's children are hidden one
 *   by one.
 * - Live announcer containers (`[data-uni-live-announcer]`) count as
 *   targets: the announcer sits beside the app in `<body>` and must stay
 *   audible while a modal is open. So do persistent layers
 *   (`bindPersistentLayer`, `./persistent-layer.ts`), such as a toast
 *   region. One bound while a call is active is exposed at once: what the
 *   call hid on the way to it is revealed, and its other children hidden
 *   instead. Unbound, it is hidden again.
 * - An overlay that opens over a modal one and doesn't hide the page itself
 *   (a modal `<dialog>`, a non-modal popover) is exposed the same way while
 *   it is open (`exposeOver()`, #745).
 * - An element someone else already hid is left alone with its subtree and
 *   not tracked, so revert removes exactly what this call added.
 * - Overlapping calls share reference counts, one per attribute, kept per
 *   window under a `Symbol.for` key so that every copy of UniAria on a page
 *   shares them: an element stays hidden until the last call that hid it
 *   reverts, in any order.
 * - A newer call lifts what older calls hid on the way to its targets: a
 *   target, or an ancestor of one, that an older call hid loses the
 *   attribute while the newer call is active, and its other children are
 *   hidden instead. Overlays stay mounted, so a nested modal placed outside
 *   its parent is already hidden by the parent's call when it opens. Which
 *   calls hide or lift an element is kept, and the newest of them decides,
 *   so calls can revert in any order.
 * - A `MutationObserver` hides elements added outside the targets later,
 *   judged by where they are when the records arrive. Only the newest call
 *   observes, so a parent modal's call does not hide a nested modal's
 *   content. When the newest call reverts, the previous one walks its root
 *   again to catch up on what it missed, then observes again.
 *
 * A modal `<dialog>` makes the outside inert natively; this is for modal
 * overlays that are not dialogs (a modal popover).
 *
 * In shadow roots (#620) it hides what is beside a target, or beside what is
 * exposed later, in each root around it, and what is added there later. What a
 * target shows through a slot stays exposed. What is added later to other
 * roots isn't seen: their host is hidden as a whole.
 */

import { persistentLayersIn } from './persistent-layer';
import { containsDeep, parentElementAcross, rootsAround } from './shadow';

export interface HideOutsideOptions {
  /**
   * Nothing outside this element is hidden. Defaults to the `<body>` of the
   * first target's document.
   */
  readonly root?: Element;
  /**
   * Makes the outside `inert` rather than `aria-hidden`, which also takes it
   * out of the tab order and pointer hit-testing, as modal overlays need.
   * Elements without `inert` (SVG) get `aria-hidden` either way.
   */
  readonly shouldUseInert?: boolean;
}

/** The window property; part of the contract between copies of UniAria. */
const KEY = Symbol.for('@uniaria/hide-outside/v1');

/** The live announcer marks its container with this attribute. */
const LIVE_ANNOUNCER = '[data-uni-live-announcer]';

const OBSERVE: MutationObserverInit = { childList: true, subtree: true };

type HidingAttribute = 'aria-hidden' | 'inert';

const ATTRIBUTES: readonly HidingAttribute[] = ['aria-hidden', 'inert'];

/**
 * Per-window state. Its shape is the contract between copies of UniAria, so
 * changing it needs a new key.
 */
interface SharedState {
  /**
   * How many active calls hide each element, per attribute: an `aria-hidden`
   * call and an `inert` call on the same element each add and remove their
   * own attribute.
   */
  readonly counts: Record<HidingAttribute, WeakMap<Element, number>>;
  /** Active calls, oldest first. Only the last one observes mutations. */
  readonly calls: ActiveCall[];
}

interface ActiveCall {
  /** What the call keeps exposed: targets, live announcers, `keepVisible()`. */
  readonly visible: Set<Element>;
  /** What the call hides, each also counted in `SharedState.counts`. */
  readonly hidden: Set<Element>;
  /** What older calls hid and this call exposes, on the way to its targets. */
  readonly lifted: Set<Element>;
  /** Stops observing while a newer call is on top. */
  suspend(): void;
  /** Catches up on what changed while suspended, then observes again. */
  resume(): void;
  /**
   * Exposes a persistent layer or an overlay that comes while the call is
   * active, revealing what the call hid on the way to it. Optional, so the
   * shape stays the one copies from before persistent layers share: their
   * calls keep hiding it.
   */
  expose?(element: Element): void;
  /** Hides what `expose()` showed again, once it is gone. */
  conceal?(element: Element): void;
}

type StateWindow = Window & { [KEY]?: SharedState };

const noop = () => undefined;

function sharedState(view: Window): SharedState {
  return ((view as StateWindow)[KEY] ??= {
    counts: { 'aria-hidden': new WeakMap(), inert: new WeakMap() },
    calls: [],
  });
}

function isElement(node: Node): node is Element {
  return node.nodeType === node.ELEMENT_NODE;
}

function isRow(element: Element): boolean {
  return element.getAttribute('role') === 'row';
}

function isHiddenWith(element: Element, attribute: HidingAttribute): boolean {
  return attribute === 'inert'
    ? element.hasAttribute('inert')
    : element.getAttribute('aria-hidden') === 'true';
}

/** Whether an active call hides `element`, with either attribute. */
function isCounted(state: SharedState, element: Element): boolean {
  return ATTRIBUTES.some((attribute) => state.counts[attribute].has(element));
}

/**
 * Brings the attributes of `element` in line with the newest call that hides
 * or lifts it: each counted attribute is present unless that call lifts it.
 */
function sync(state: SharedState, element: Element): void {
  const newest = state.calls.findLast(
    (call) => call.hidden.has(element) || call.lifted.has(element),
  );
  const isLifted = newest?.lifted.has(element) ?? false;
  for (const attribute of ATTRIBUTES) {
    if (!state.counts[attribute].has(element)) continue;
    const isPresent = isHiddenWith(element, attribute);
    if (isLifted && isPresent) element.removeAttribute(attribute);
    if (!isLifted && !isPresent) {
      element.setAttribute(attribute, attribute === 'inert' ? '' : 'true');
    }
  }
}

/**
 * Hides everything under the root except `targets`, their ancestors and
 * their contents, and keeps hiding what is added outside them until the
 * returned function reverts it. Reverting twice is harmless.
 */
export function hideOutside(
  targets: readonly Element[],
  options: HideOutsideOptions = {},
): () => void {
  const root = options.root ?? targets[0]?.ownerDocument.body;
  const view = root?.ownerDocument.defaultView;
  // Nothing to anchor on, or a document without a window that no one sees.
  if (!root || !view) return noop;

  const state = sharedState(view);
  const shouldUseInert = options.shouldUseInert ?? false;
  const visibleElements = new Set<Element>(targets);
  const hiddenElements = new Set<Element>();
  const liftedElements = new Set<Element>();

  const attributeFor = (element: Element): HidingAttribute =>
    shouldUseInert && 'inert' in element ? 'inert' : 'aria-hidden';

  const isHidden = (element: Element) =>
    hiddenElements.has(element) || isHiddenWith(element, attributeFor(element));

  const hide = (element: Element) => {
    const attribute = attributeFor(element);
    const counts = state.counts[attribute];
    const count = counts.get(element) ?? 0;
    // Someone else hid it: the attribute stays theirs to remove.
    if (count === 0 && isHiddenWith(element, attribute)) return;
    counts.set(element, count + 1);
    hiddenElements.add(element);
    sync(state, element);
  };

  const reveal = (element: Element) => {
    const attribute = attributeFor(element);
    const counts = state.counts[attribute];
    const count = counts.get(element);
    if (!count) return;
    if (count > 1) {
      counts.set(element, count - 1);
      return;
    }
    counts.delete(element);
    element.removeAttribute(attribute);
  };

  /** Exposes the targets and their ancestors that older calls hid. */
  const lift = () => {
    for (const target of targets) {
      for (
        let element: Element | null = target;
        element;
        element = parentElementAcross(element)
      ) {
        if (!isCounted(state, element) || liftedElements.has(element)) continue;
        liftedElements.add(element);
        sync(state, element);
      }
    }
  };

  const containsVisible = (element: Element) => {
    for (const visible of visibleElements) {
      if (containsDeep(element, visible)) return true;
    }
    return false;
  };

  /** The roots the exposed are in, closed ones too, but for the document. */
  const shownRoots = new Set<ShadowRoot>();
  const addRoots = (element: Element) => {
    for (const each of rootsAround(element)) {
      if (each.nodeType === 11) shownRoots.add(each as ShadowRoot);
    }
  };
  targets.forEach(addRoots);

  /** The children, and with a shadow root what is in that first. */
  const childrenOf = (element: Element): Element[] => {
    const shadow =
      element.shadowRoot ??
      [...shownRoots].find(({ host }) => host === element);
    return [...(shadow?.children ?? []), ...element.children];
  };

  const visit = (element: Element): void => {
    if (visibleElements.has(element) || hiddenElements.has(element)) return;
    // Shown elsewhere, maybe in a target.
    if (element.assignedSlot && isCovered(element)) return;
    if (containsVisible(element)) {
      for (const child of childrenOf(element)) visit(child);
      return;
    }
    hide(element);
    // VoiceOver ignores aria-hidden on a row (WebKit 222623).
    if (isRow(element)) {
      for (const child of element.children) visit(child);
    }
  };

  const walk = (start: Element) => {
    if (start.matches(LIVE_ANNOUNCER)) visibleElements.add(start);
    for (const announcer of start.querySelectorAll(LIVE_ANNOUNCER)) {
      visibleElements.add(announcer);
    }
    for (const layer of persistentLayersIn(view)) {
      if (containsDeep(start, layer)) visibleElements.add(layer);
    }
    visit(start);
  };

  /** Whether a newer call keeps something inside `element` exposed. */
  const holdsNewerVisible = (element: Element) =>
    state.calls
      .slice(state.calls.indexOf(call) + 1)
      .some((newer) =>
        [...newer.visible].some((node) => containsDeep(element, node)),
      );

  const expose = (element: Element) => {
    if (!containsDeep(root, element)) return;
    visibleElements.add(element);
    addRoots(element);
    if (state.calls.at(-1) === call) observe();
    const path: Element[] = [];
    for (
      let current: Element | null = element;
      current && current !== root;
      current = parentElementAcross(current)
    ) {
      path.unshift(current);
    }
    // Top down: reveal what this call hid on the way, and hide the other
    // children instead, except what a newer call keeps exposed.
    for (const ancestor of path) {
      if (ancestor === element || !hiddenElements.delete(ancestor)) continue;
      reveal(ancestor);
      sync(state, ancestor);
      for (const child of childrenOf(ancestor)) {
        if (!holdsNewerVisible(child)) visit(child);
      }
    }
    // Then all of it shows: the element, and what the call hid inside it (a
    // row's cells, or what was beside a target inside it).
    for (const hidden of [...hiddenElements]) {
      if (!containsDeep(element, hidden)) continue;
      hiddenElements.delete(hidden);
      reveal(hidden);
      sync(state, hidden);
    }
  };

  // From the root, since `expose()` revealed what is around it too. An older
  // call catches up as it resumes: until then a newer one hides the page, or
  // exposes the element itself (a popover that turned modal).
  const conceal = (element: Element) => {
    if (visibleElements.delete(element) && state.calls.at(-1) === call) {
      walk(root);
    }
  };

  /**
   * Whether a child added to `parent` is already exposed through a target or
   * hidden through an ancestor. A hidden row's own children are not: they
   * are hidden one by one, as the walk does.
   */
  const isCovered = (parent: Element) => {
    for (
      let ancestor: Element | null = parent;
      ancestor;
      ancestor = parentElementAcross(ancestor)
    ) {
      if (visibleElements.has(ancestor)) return true;
      if (isHidden(ancestor) && !(ancestor === parent && isRow(parent))) {
        return true;
      }
      if (ancestor === root) return false;
    }
    return false;
  };

  // An added node is judged where it is now, not by the record's parent: it
  // may have moved since, into a target or out of the root (§9.12).
  const onMutations = (records: MutationRecord[]) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!isElement(node) || !containsDeep(root, node)) continue;
        const parent = parentElementAcross(node);
        if (!parent) continue;
        if (!isCovered(parent)) walk(node);
      }
    }
  };

  const observer = new view.MutationObserver(onMutations);
  const observe = () => {
    for (const each of [root, ...shownRoots]) observer.observe(each, OBSERVE);
  };
  const call: ActiveCall = {
    visible: visibleElements,
    hidden: hiddenElements,
    lifted: liftedElements,
    // Pending records are dropped: they may hold a nested modal that is
    // about to call hideOutside itself. resume() walks again instead.
    suspend: () => observer.disconnect(),
    resume: () => {
      walk(root);
      observe();
    },
    expose,
    conceal,
  };

  state.calls.at(-1)?.suspend();
  state.calls.push(call);
  lift();
  call.resume();

  let isReverted = false;
  return () => {
    if (isReverted) return;
    isReverted = true;
    observer.disconnect();
    const index = state.calls.indexOf(call);
    if (index !== -1) {
      state.calls.splice(index, 1);
      // The previous call takes over. It walks before this one lets go, so
      // an element both hide keeps its attribute throughout.
      if (index === state.calls.length) state.calls.at(-1)?.resume();
    }
    for (const element of hiddenElements) {
      reveal(element);
      sync(state, element);
    }
    // What this call lifted goes back to the newest call left with a say.
    for (const element of liftedElements) sync(state, element);
  };
}

/**
 * Exposes a persistent layer to every active call in its window, revealing
 * what they hid on the way to it. Returns the function that hides it again
 * in the calls active then.
 */
export function exposePersistentLayer(element: Element): () => void {
  const view = element.ownerDocument.defaultView as StateWindow | null;
  for (const call of view?.[KEY]?.calls ?? []) call.expose?.(element);
  return () => {
    for (const call of view?.[KEY]?.calls ?? []) call.conceal?.(element);
  };
}

/**
 * Exposes `element`, an overlay that opens over the modal ones, to the calls
 * active now, also when they have hidden it already. A modal overlay that
 * opens later hides it. Returns the function that hides it again in the calls
 * still active then.
 */
export function exposeOver(element: Element): () => void {
  const view = element.ownerDocument.defaultView as StateWindow | null;
  const all = view?.[KEY]?.calls ?? [];
  // Inside what a call exposes, it shows with that, whatever older calls hid.
  const holder = all.findLastIndex((call) =>
    [...call.visible].some((visible) => containsDeep(visible, element)),
  );
  const calls = all.slice(holder + 1);
  for (const call of calls) call.expose?.(element);
  return () => {
    for (const call of view?.[KEY]?.calls ?? []) {
      if (calls.includes(call)) call.conceal?.(element);
    }
  };
}

/**
 * Keeps `element` exposed when the newest active `hideOutside()` call in its
 * window sees it added later. It does not reveal an element that is already
 * hidden: `exposeOver()` does. Returns a function that unregisters it; with no
 * active call there is nothing to do.
 */
export function keepVisible(element: Element): () => void {
  const view = element.ownerDocument.defaultView as StateWindow | null;
  const call = view?.[KEY]?.calls.at(-1);
  if (!call || call.visible.has(element)) return noop;
  call.visible.add(element);
  return () => {
    call.visible.delete(element);
  };
}
