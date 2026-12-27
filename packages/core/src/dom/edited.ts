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
 * what a new control shows for the same default, whether that came before
 * or after what the browser cleans it by.
 *
 * A range tells more surely: with another default it shows that one, unless
 * somebody set its value. Its bounds and its default can come in any order (Vue sets the
 * default first), and a range's own 0 to 100 turns a 0.3 into the 0 that Home
 * gives.
 */
export function isEdited(control: TextControl): boolean {
  const { value, defaultValue } = control;
  if (value === defaultValue || value === shownDefault(control)) return false;
  if (control.type !== 'range') return value !== shownDefault(control, true);
  const hasDefault = control.hasAttribute('value');
  // Two others, since what somebody set can be what one of them shows. Not
  // whether the value stays: without a `min`, a range counts its steps from its
  // default, so another one can move a value that somebody set (WebKit).
  const isDefault = ['', '1e9'].every((other) => {
    control.defaultValue = other;
    return control.value === shownDefault(control);
  });
  control.defaultValue = defaultValue;
  if (!hasDefault) control.removeAttribute('value');
  if (!isDefault && control.value !== value) control.value = value;
  return !isDefault;
}

/**
 * Whether a range holds what a component of UniAria wrote, as in a copy of a
 * live element (`cloneNode()`, #752): the component writes the value's position
 * with it, to the inline CSS variable `name` of `element`. A person who moves
 * the range before the component starts leaves that where it was.
 */
export const isWrittenAt = (
  element: HTMLElement | null,
  name: string,
  position: string | undefined,
): boolean => element?.style.getPropertyValue(name) === position;

/** What the server's HTML had as `checked`, before a framework changed it. */
const served = new WeakMap<Element, boolean>();
/** The inputs a component has asked about: what comes later is no server's. */
const asked = new WeakSet<Element>();
/** The page was searched just now, once for all that are made together. */
let hasSearched = false;

/**
 * Notes what the server ticked, for an adapter to call before its framework
 * touches the page: React keeps `checked` as it hydrates an input, and writes
 * the client's value to its default. Where that differs from the server's, as
 * with a draft that the app has put into its form by then, the input would look
 * like one that a person changed (#688). Vue and the custom elements leave the
 * default as the server wrote it, so they need no note.
 *
 * It notes every checkbox and radio of the page: a component can't find its own
 * before it has it, as the app may give it another `id`. An input that a client
 * made is there too, but its component has asked by the time of the next search.
 * Those in a shadow root or an iframe aren't found, and only their default tells.
 */
export function noteServed(): void {
  const page = globalThis.document as Document | undefined;
  // None on a server, or a library's own.
  if (hasSearched || !page?.querySelectorAll) return;
  hasSearched = true;
  queueMicrotask(() => (hasSearched = false));
  for (const input of page.querySelectorAll<HTMLInputElement>(
    'input[type="checkbox"], input[type="radio"]',
  )) {
    // The first note counts: a render can start again.
    if (served.has(input) || asked.has(input)) continue;
    served.set(input, input.defaultChecked);
  }
}

const noted = (input: HTMLInputElement): boolean =>
  served.get(input) ?? input.defaultChecked;

/** Whether a component's input was ticked before anybody touched it. */
export function wasChecked(input: HTMLInputElement): boolean {
  asked.add(input);
  return noted(input);
}

/**
 * Whether only the server ticked it, and the client's own default is off: a
 * group's empty value, which React writes to the default alone.
 */
export const isTickedByServer = (input: HTMLInputElement): boolean =>
  input.checked && !input.defaultChecked && wasChecked(input);

/** Whether a person ticked or unticked it in the page the server rendered. */
export const isTickedEarly = (input: HTMLInputElement): boolean =>
  input.checked !== wasChecked(input);

/** Whether a person picked this radio in the page the server rendered. */
export const isPickedEarly = (radio: HTMLInputElement): boolean =>
  !wasChecked(radio) && radio.checked;

/** The same of another component's, which may still ask for itself. */
const isOtherPicked = (radio: HTMLInputElement): boolean =>
  radio.checked && !noted(radio);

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
    ).filter(isOtherPicked);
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
          isOtherPicked(radio) &&
          radio.name === input.name &&
          radio.form === input.form,
      );
