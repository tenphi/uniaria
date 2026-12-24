/**
 * The button Enter presses in a form (HTML, Implicit submission): its first
 * submit button in the page's order, one outside it with a `form` attribute
 * included.
 */

const SUBMIT =
  'button:not([type="button" i], [type="reset" i]), input:is([type="submit" i], [type="image" i])';

export function defaultButton(form: HTMLFormElement): HTMLElement | null {
  const root = form.getRootNode() as Document | ShadowRoot;
  for (const each of root.querySelectorAll<HTMLButtonElement>(SUBMIT)) {
    if (each.form === form) return each;
  }
  return null;
}
