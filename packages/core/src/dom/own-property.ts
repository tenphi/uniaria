/**
 * A CSS variable of UniAria's, registered with each page that uses it: its
 * type, so CSS can animate it, and that it isn't inherited, so a write
 * restyles one element and not all that is inside it.
 */

type Definition = Omit<PropertyDefinition, 'inherits'>;

/** Returns what registers it, from an element of the page. */
export function createOwnProperty(
  definition: Definition,
): (element: Element) => void {
  // By document: an iframe that loads another page keeps its window.
  const pages = new WeakSet<Document>();
  return ({ ownerDocument }) => {
    if (pages.has(ownerDocument)) return;
    pages.add(ownerDocument);
    const view = ownerDocument.defaultView as
      (Window & typeof globalThis) | null;
    try {
      view?.CSS?.registerProperty?.({ ...definition, inherits: false });
    } catch {
      // Registered already, by another copy of UniAria or by the page.
    }
  };
}
