/**
 * The styles of the code's input over its slots (spec, Hiding the text). The
 * input stays the one the person types in, so the browser draws its text, its
 * caret, its selection and the color of an autofilled field, each of which has
 * to be hidden in its own way.
 *
 * - **In the first HTML** goes `LAYOUT`: the input lies over the slots and shows
 *   its own text, so nothing moves once the page is interactive, and a code
 *   typed before that can be seen.
 * - **Once live** comes `COVER`, which hides the text, the caret and the
 *   outline: the slots show them.
 * - **Once the cover is drawn** comes `HOLD`. Autofill's color is the browser's
 *   and `!important`, so no rule beats it: a background transition that never
 *   ends holds it back. Any earlier, it would hold the color the input had
 *   before UniAria ran, white over the slots.
 * - **In a stylesheet** go what no inline style reaches: the selection, and
 *   `opacity` in forced colors, where Chromium draws selected text in a solid
 *   color whatever `::selection` says. It sits in an anonymous `@layer`, so any
 *   rule of the consumer's wins.
 *
 * The first three are part props that yield to the consumer's inline styles
 * (`../../dom/inline-styles.ts`). Not `opacity: 0` everywhere: iOS then offers
 * no paste menu, says `input-otp`'s source.
 */

export const LAYOUT: Readonly<Record<string, string>> = {
  position: 'absolute',
  inset: '0px',
  width: '100%',
  height: '100%',
  margin: '0px',
  padding: '0px',
  border: '0px',
  'box-shadow': 'none',
  appearance: 'none',
  background: 'transparent',
  // The page's: an input's own is black, on a dark page too.
  color: 'inherit',
  // iOS zooms into a field with smaller text.
  'font-size': '16px',
};

export const COVER: Readonly<Record<string, string>> = {
  color: 'transparent',
  '-webkit-text-fill-color': 'transparent',
  'caret-color': 'transparent',
  outline: 'none',
  'forced-color-adjust': 'none',
};

export const HOLD: Readonly<Record<string, string>> = {
  transition: 'background-color 100000s step-end',
};

const INPUT = '[data-uni="one-time-code-field"] [data-element="Input"]';
const RULES =
  `@layer{${INPUT}::selection{background:transparent;color:transparent}` +
  `@media (forced-colors:active){${INPUT}{opacity:0}}}`;

/** Adds the stylesheet to the input's page or shadow root. */
export function adoptRules(input: HTMLElement): (() => void) | undefined {
  const root = input.getRootNode() as Document | ShadowRoot;
  const view = input.ownerDocument.defaultView;
  if (!view || !('adoptedStyleSheets' in root)) return undefined;
  const sheet = new view.CSSStyleSheet();
  sheet.replaceSync(RULES);
  root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
  return () => {
    root.adoptedStyleSheets = root.adoptedStyleSheets.filter(
      (adopted) => adopted !== sheet,
    );
  };
}

/**
 * Ends the browser's autofilled state, and its color with it, by writing the
 * same text again: for a page that switches all transitions off.
 */
export function endAutofill(input: HTMLInputElement): void {
  let isAutofilled = false;
  for (const selector of [':autofill', ':-webkit-autofill']) {
    try {
      isAutofilled ||= input.matches(selector);
    } catch {
      // A browser that doesn't know the name throws.
    }
  }
  if (!isAutofilled) return;
  const { value, selectionStart, selectionEnd } = input;
  input.value = '';
  input.value = value;
  if (input.ownerDocument.activeElement === input) {
    input.setSelectionRange(selectionStart, selectionEnd);
  }
}
