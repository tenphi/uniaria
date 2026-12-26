/**
 * Whether a person has changed a native control since it was made: in a page
 * the server rendered, before its scripts started (#518). A component reads
 * it once as it starts, before the binder writes its state over the control.
 */

/** What the browser cleans a value by, besides the type. */
const CLEANED_BY = ['multiple', 'min', 'max', 'step'];

type TextControl = HTMLInputElement | HTMLTextAreaElement;

/** What a new control like this one shows for its default. */
function shownDefault(control: TextControl, isDefaultFirst = false): string {
  const { defaultValue, localName, type, ownerDocument } = control;
  const copy = ownerDocument.createElement(localName) as TextControl;
  copy.setAttribute('type', type);
  if (isDefaultFirst) copy.defaultValue = defaultValue;
  for (const name of CLEANED_BY) {
    const set = control.getAttribute(name);
    if (set !== null) copy.setAttribute(name, set);
  }
  if (!isDefaultFirst) copy.defaultValue = defaultValue;
  return copy.value;
}

/** What the control holds after a reset: its default, as the browser cleans it. */
export const cleanedDefaultOf = (control: TextControl): string =>
  shownDefault(control);

/**
 * Whether the control's value isn't its default any more. The browser cleans
 * a default (line breaks, the spaces around an email address, a number out
 * of a range's bounds), which is no change, so the value is compared with
 * what a new control shows for the same default. A range cleans it by the
 * bounds it has at that moment, which come before or after it (Vue sets the
 * default first), so either order counts as untouched.
 */
export const isEdited = (control: TextControl): boolean =>
  control.value !== control.defaultValue &&
  control.value !== shownDefault(control, true) &&
  control.value !== shownDefault(control);

/** What the server's HTML had as `checked`, before a framework changed it. */
const served = new WeakMap<Element, boolean>();

/**
 * Notes what the server ticked, in `setup()`: React keeps `checked` as it
 * hydrates an input, and writes the client's value to its default. Where that
 * differs from the server's, as with a draft that the app has put into its form
 * by then, the input would look like one that a person changed (#688). `find`
 * gets the page's document; inputs in a shadow root aren't found, and only
 * their default tells.
 */
export function noteServed(
  ctx: { readonly env: { readonly document?: unknown } },
  find: (page: Document) => Iterable<Element | null>,
): void {
  const page = (ctx.env.document ?? globalThis.document) as
    Document | undefined;
  // None on a server.
  if (!page?.getElementById) return;
  for (const element of find(page)) {
    // The first note counts: a render can start again.
    if (!element || served.has(element)) continue;
    served.set(element, (element as HTMLInputElement).defaultChecked);
  }
}

/** Whether the input was ticked before anybody touched it. */
export const wasChecked = (input: HTMLInputElement): boolean =>
  served.get(input) ?? input.defaultChecked;

/** Whether a person ticked or unticked it in the page the server rendered. */
export const isTickedEarly = (input: HTMLInputElement): boolean =>
  input.checked !== wasChecked(input);

/** Whether a person picked this radio in the page the server rendered. */
export const isPickedEarly = (radio: HTMLInputElement): boolean =>
  radio.checked && !wasChecked(radio);

/**
 * The radios picked in a page or a group, collected once for all that start
 * together: a search for each would grow with the square of the page's radios.
 */
const pickedIn = new Map<ParentNode, readonly HTMLInputElement[]>();

function pickedRadios(around: ParentNode): readonly HTMLInputElement[] {
  let picked = pickedIn.get(around);
  if (!picked) {
    picked = Array.from(
      around.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
    ).filter(isPickedEarly);
    if (pickedIn.size === 0) queueMicrotask(() => pickedIn.clear());
    pickedIn.set(around, picked);
  }
  return picked;
}

/**
 * The radio of `input`'s native group that a person picked there. Read before
 * `input` is written as checked, which makes the browser uncheck it.
 */
export const pickedBeside = (
  input: HTMLInputElement,
  around: ParentNode = input.getRootNode() as Document | ShadowRoot,
): HTMLInputElement | undefined =>
  input.name === ''
    ? undefined
    : pickedRadios(around).find(
        (radio) =>
          isPickedEarly(radio) &&
          radio.name === input.name &&
          radio.form === input.form,
      );
