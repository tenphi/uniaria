/**
 * Whether a person has changed a native control since it was made: in a page
 * the server rendered, before its scripts started (#518). A component reads
 * it once as it starts, before the binder writes its state over the control.
 */

/** What the browser cleans a value by, besides the type. */
const CLEANED_BY = ['multiple', 'min', 'max', 'step'];

/**
 * Whether the control's value isn't its default any more. The browser cleans
 * a default (line breaks, the spaces around an email address, a number out
 * of a range's bounds), which is no change, so the value is compared with
 * what a new control shows for the same default. A range cleans it by the
 * bounds it has at that moment, which come before or after it (Vue sets the
 * default first), so either order counts as untouched.
 */
export function isEdited(
  control: HTMLInputElement | HTMLTextAreaElement,
): boolean {
  const { value, defaultValue, localName, type, ownerDocument } = control;
  if (value === defaultValue) return false;
  const untouched = ownerDocument.createElement(localName) as typeof control;
  untouched.setAttribute('type', type);
  untouched.defaultValue = defaultValue;
  for (const name of CLEANED_BY) {
    const set = control.getAttribute(name);
    if (set !== null) untouched.setAttribute(name, set);
  }
  return value !== untouched.value && value !== cleanedDefaultOf(control);
}

/** Whether a person picked this radio in the page the server rendered. */
export const isPickedEarly = (radio: HTMLInputElement): boolean =>
  radio.checked && !radio.defaultChecked;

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

/** What the control holds after a reset: its default, as the browser cleans it. */
export function cleanedDefaultOf(
  control: HTMLInputElement | HTMLTextAreaElement,
): string {
  const { defaultValue, localName, type, ownerDocument } = control;
  const copy = ownerDocument.createElement(localName) as typeof control;
  copy.setAttribute('type', type);
  for (const name of CLEANED_BY) {
    const set = control.getAttribute(name);
    if (set !== null) copy.setAttribute(name, set);
  }
  copy.defaultValue = defaultValue;
  return copy.value;
}
