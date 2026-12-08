/**
 * The registry of persistent layers (owner, 2026-12-08, #362): regions that
 * stay live above every layer, such as a toast region.
 * `bindPersistentLayer` (`./layers.ts`) fills it; the layer stack, outside
 * presses (`./interact-outside.ts`), hiding outside a modal
 * (`./hide-outside.ts`) and focus scopes (`./focus-scope.ts`) read it, so
 * none of them treats a press or focus there as leaving a layer.
 *
 * The registry is a window property under
 * `Symbol.for('@uniaria/persistent-layers/v1')`, so every copy of UniAria on
 * a page reads the same one. Its shape is the contract between copies: a
 * `Map` from each element to how many bindings hold it.
 */

const KEY = Symbol.for('@uniaria/persistent-layers/v1');

type RegistryWindow = Window & { [KEY]?: Map<Element, number> };

/** The window's persistent layers, each with how many bindings hold it. */
export function persistentLayerRegistry(view: Window): Map<Element, number> {
  return ((view as RegistryWindow)[KEY] ??= new Map());
}

/** The window's persistent layers, in the order they were bound. */
export function persistentLayersIn(view: Window): Element[] {
  const registry = (view as RegistryWindow)[KEY];
  return registry ? [...registry.keys()] : [];
}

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
 * The outermost persistent layer that holds `node`, across shadow roots, or
 * `null`.
 */
function persistentLayerOf(node: Node): Element | null {
  const doc = node.ownerDocument ?? (node as Document);
  const registry = (doc.defaultView as RegistryWindow | null)?.[KEY];
  if (!registry?.size) return null;
  let found: Element | null = null;
  for (let current: Node | null = node; current; current = parentOf(current)) {
    if (registry.has(current as Element)) found = current as Element;
  }
  return found;
}

/**
 * Whether `node` sits in a persistent layer, such as a toast region, which
 * `bindPersistentLayer()` keeps live above every layer.
 */
export function isInPersistentLayer(node: Node): boolean {
  return persistentLayerOf(node) !== null;
}

/**
 * Whether `node` sits in a persistent layer that holds none of `elements`,
 * so a press or focus there leaves none of them. A layer inside the region,
 * or opened from inside it (a menu in a toast), passes its own element or
 * its trigger: a press elsewhere in the region still leaves it.
 */
export function isInPersistentLayerApart(
  node: Node,
  elements: readonly (Element | null | undefined)[],
): boolean {
  const layer = persistentLayerOf(node);
  if (!layer) return false;
  return !elements.some((element) => element && holds(layer, element));
}
