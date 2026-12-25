/**
 * Registers a CSS variable of UniAria's with a page, once per document:
 * its type, so CSS can animate it, and that it isn't inherited, so a write
 * restyles one element and not all that is inside it.
 */

type Definition = Omit<PropertyDefinition, 'inherits'>;

/** By document: an iframe that loads another page keeps its window. */
const registered = new WeakMap<Document, Set<string>>();

export function registerOwnProperty(
  element: Element,
  definition: Definition,
): void {
  const { ownerDocument } = element;
  const view = ownerDocument.defaultView;
  if (!view) return;
  let names = registered.get(ownerDocument);
  if (!names) registered.set(ownerDocument, (names = new Set()));
  if (names.has(definition.name)) return;
  names.add(definition.name);
  try {
    (view as Window & typeof globalThis).CSS?.registerProperty?.({
      ...definition,
      inherits: false,
    });
  } catch {
    // Registered already, by another copy of UniAria or by the page.
  }
}
