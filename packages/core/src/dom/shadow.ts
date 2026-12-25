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
 * The parent as the page is drawn: the slot a node is assigned to, else its
 * parent, else a shadow root's host.
 */
export const parentAcross = (node: Node): Node | null =>
  (node as Partial<Element>).assignedSlot ??
  node.parentNode ??
  (node as Partial<ShadowRoot>).host ??
  null;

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

/** The host of the shadow root `node` is in, or `null` in the document. */
const hostOf = (node: Node): Element | null =>
  (node.getRootNode() as Partial<ShadowRoot>).host ?? null;

/** The roots around `node`: its own, each host's, and the document last. */
export function rootsAround(node: Node): Node[] {
  const roots: Node[] = [];
  for (let current: Node | null = node; current; current = hostOf(current)) {
    roots.push(current.getRootNode());
  }
  return roots;
}

/** The first or last child as the page is drawn. */
function childAcross(element: Element, isLast: boolean): Element | null {
  if (element.hasAttribute('inert')) return null;
  if (element.localName === 'slot') {
    const shown = (element as HTMLSlotElement).assignedElements();
    if (shown.length > 0) return shown.at(isLast ? -1 : 0)!;
  }
  const box = element.shadowRoot ?? element;
  return isLast ? box.lastElementChild : box.firstElementChild;
}

const beside = (element: Element, isBackward: boolean) =>
  isBackward ? element.previousElementSibling : element.nextElementSibling;

function siblingAcross(element: Element, isBackward: boolean): Element | null {
  const slot = element.assignedSlot;
  // A slot shows its elements in their own order, unless a script assigned
  // them. Asking for the whole list at each step would cost its square.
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
    for (let next = last; next; next = childAcross(next, true)) last = next;
    return last;
  };
  if (isBackward && from === root) return deepest(childAcross(root, true));
  if (!isBackward) {
    const child = childAcross(from, false);
    if (child) return child;
  }
  let current: Element | null = from;
  while (current && current !== root) {
    const sibling = siblingAcross(current, isBackward);
    if (sibling) return isBackward ? deepest(sibling) : sibling;
    const parent: Node | null = parentAcross(current);
    current = ((parent as Partial<ShadowRoot> | null)?.host ??
      parent) as Element | null;
    if (isBackward) return current === root ? null : current;
  }
  return null;
}
