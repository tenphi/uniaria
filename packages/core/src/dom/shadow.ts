/**
 * The page across shadow roots. For a focused element in a shadow root, the
 * document's `activeElement` is the host, `contains()` stops at each root,
 * and so do `closest()` and `parentNode`. What keeps, moves or returns focus
 * asks here instead (#602).
 */

/** The element focus is on, inside shadow roots too. */
export function deepActiveElement(doc: Document): Element | null {
  return deepestActive(doc.activeElement);
}

/** From a focused element, or the host of one, down to the one inside. */
export function deepestActive(from: Element | null): Element | null {
  let active = from;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

/**
 * The host of the shadow root `node` is in, or `null` outside of one. A link
 * has a `host` too, a string, also once it has left the page and is its own
 * root.
 */
export const hostOf = (node: Node): Element | null => {
  const root = node.getRootNode();
  return root.nodeType === 11 ? ((root as ShadowRoot).host ?? null) : null;
};

/**
 * The parent as the page is drawn: the slot a node is assigned to, else its
 * parent, else a shadow root's host.
 */
export const parentAcross = (node: Node): Node | null =>
  (node as Partial<Element>).assignedSlot ??
  // Not `node.parentNode`: a form has its fields by name in place of its own
  // properties, and one named so would send a walk up back down for ever.
  (Reflect.get(Node.prototype, 'parentNode', node) as Node | null) ??
  hostOf(node);

/** Whether `ancestor` is or holds `node`, across shadow roots and slots. */
export function containsDeep(
  ancestor: Node | null | undefined,
  node: Node | null | undefined,
): boolean {
  for (let current = node; current; current = parentAcross(current)) {
    if (current === ancestor) return true;
  }
  return false;
}

/** The element around `element` as the page is drawn, or `null`. */
export function parentElementAcross(element: Element): Element | null {
  const parent = parentAcross(element);
  // Links have a `host` too, and so has a form with a field of that name.
  if (parent?.nodeType === 11) return (parent as ShadowRoot).host ?? null;
  return parent?.nodeType === 1 ? (parent as Element) : null;
}

/**
 * `target` as `element` would see it, as the browser retargets events: in a
 * root that isn't around `element`, the host. So `contains()` answers right
 * for what is in `element`'s own tree, in a component and in an app.
 */
export function retarget(target: Element, element: Element): Element {
  let seen = target;
  let roots: Node[] | undefined;
  for (let host = hostOf(seen); host; host = hostOf(seen)) {
    roots ??= rootsAround(element);
    if (roots.includes(seen.getRootNode())) break;
    seen = host;
  }
  return seen;
}

/** The roots around `node`: its own, each host's, and the document last. */
export function rootsAround(node: Node): Node[] {
  const roots: Node[] = [];
  for (let current: Node | null = node; current; current = hostOf(current)) {
    roots.push(current.getRootNode());
  }
  return roots;
}

/**
 * The first or last child as the page is drawn. With `tabindex="-1"` on a
 * host or a slot, Tab passes over what is in it too.
 */
function childAcross(
  element: Element,
  isLast: boolean,
  root: Element,
): Element | null {
  if (element.hasAttribute('inert')) return null;
  const isSlot = element.localName === 'slot';
  if (
    element !== root &&
    (isSlot || element.shadowRoot) &&
    element.getAttribute('tabindex') === '-1'
  ) {
    return null;
  }
  if (isSlot) {
    const shown = (element as HTMLSlotElement)
      .assignedElements()
      .at(isLast ? -1 : 0);
    // A slot of a closed root isn't told to what it shows: from there the
    // walk would find no way back, so it doesn't go in.
    if (shown) return shown.assignedSlot && shown;
  }
  const box = element.shadowRoot ?? element;
  return isLast ? box.lastElementChild : box.firstElementChild;
}

/**
 * The root of `element` when a closed one hides it: a listener outside gets
 * an event from inside with neither the element nor its target in the path.
 */
export function hiddenRootOf(element: Element): ShadowRoot | null {
  const root = element.getRootNode();
  return root.nodeType === 11 &&
    rootsAround(element).some((each) => (each as ShadowRoot).mode === 'closed')
    ? (root as ShadowRoot)
    : null;
}

const beside = (element: Element, isBackward: boolean) =>
  isBackward ? element.previousElementSibling : element.nextElementSibling;

function siblingAcross(element: Element, isBackward: boolean): Element | null {
  const slot = element.assignedSlot;
  // A slot shows its elements in their own order, unless a script assigned
  // them: then Tab follows the order on screen, on purpose, where Chromium
  // itself follows the markup. Asking for the whole list at each step would
  // cost its square. Many named slots still do, as each step looks past the
  // elements of the others (1,000 of them: 25 ms).
  if (slot && (slot.getRootNode() as ShadowRoot).slotAssignment === 'manual') {
    const shown = slot.assignedElements();
    return shown[shown.indexOf(element) + (isBackward ? -1 : 1)] ?? null;
  }
  let next = beside(element, isBackward);
  while (slot && next && next.assignedSlot !== slot) {
    next = beside(next, isBackward);
  }
  return next;
}

/**
 * The element after `from` inside `root`, or before it, in the order the page
 * is drawn: into open shadow roots and what slots show, and not into anything
 * `inert`. From `root` itself, the first or the last one.
 */
export function stepAcross(
  root: Element,
  from: Element,
  isBackward: boolean,
): Element | null {
  const deepest = (element: Element | null) => {
    let last = element;
    for (let next = last; next; next = childAcross(next, true, root)) {
      last = next;
    }
    return last;
  };
  if (isBackward && from === root)
    return deepest(childAcross(root, true, root));
  if (!isBackward) {
    const child = childAcross(from, false, root);
    if (child) return child;
  }
  let current: Element | null = from;
  while (current && current !== root) {
    const sibling = siblingAcross(current, isBackward);
    if (sibling) return isBackward ? deepest(sibling) : sibling;
    current = parentElementAcross(current);
    if (isBackward) return current === root ? null : current;
  }
  return null;
}
