/**
 * Registers a CSS variable of UniAria's with a page, once per window: its
 * type, so CSS can animate it, and that it isn't inherited, so a write
 * restyles one element and not all that is inside it.
 */

type Definition = Omit<PropertyDefinition, 'inherits'>;

/** The names each window has. */
const registered = new WeakMap<Window, Set<string>>();

export function registerOwnProperty(
  element: Element,
  definition: Definition,
): void {
  const view = element.ownerDocument.defaultView;
  if (!view) return;
  let names = registered.get(view);
  if (!names) registered.set(view, (names = new Set()));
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
