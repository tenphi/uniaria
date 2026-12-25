/**
 * The page across shadow roots. For a focused element in a shadow root, the
 * document's `activeElement` is the host, `contains()` stops at each root,
 * and so do `closest()` and `parentNode`. What keeps, moves or returns focus
 * asks here instead (#602).
 */

/** The element focus is on, inside shadow roots too. */
export function deepActiveElement(doc: Document): Element | null {
  let active = doc.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

/** The parent node, or a shadow root's host. */
export const parentAcross = (node: Node): Node | null =>
  node.parentNode ?? (node as Partial<ShadowRoot>).host ?? null;

/** Whether `ancestor` is or holds `node`, across shadow roots. */
export function containsDeep(
  ancestor: Node | null | undefined,
  node: Node | null | undefined,
): boolean {
  for (let current = node; current; current = parentAcross(current)) {
    if (current === ancestor) return true;
  }
  return false;
}

/** The roots around `node`: its own, each host's, and the document last. */
export function rootsAround(node: Node): Node[] {
  const roots: Node[] = [];
  let current: Node | undefined = node;
  while (current) {
    const root: Node = current.getRootNode();
    roots.push(root);
    current = (root as Partial<ShadowRoot>).host;
  }
  return roots;
}
