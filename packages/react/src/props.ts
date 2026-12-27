/**
 * Neutral part props → React props (design decision 4): DOM attribute names
 * become React prop names, empty boolean attributes become `true`, and DOM
 * event names become React handler props, except those the adapter listens
 * for on the element (`NATIVE_EVENTS`).
 */

/** DOM attribute → React prop, where they differ. */
const ATTRIBUTES: Readonly<Record<string, string>> = {
  class: 'className',
  for: 'htmlFor',
  tabindex: 'tabIndex',
  readonly: 'readOnly',
  autofocus: 'autoFocus',
  autocapitalize: 'autoCapitalize',
  autocomplete: 'autoComplete',
  autocorrect: 'autoCorrect',
  contenteditable: 'contentEditable',
  enterkeyhint: 'enterKeyHint',
  inputmode: 'inputMode',
  maxlength: 'maxLength',
  minlength: 'minLength',
  spellcheck: 'spellCheck',
  colspan: 'colSpan',
  rowspan: 'rowSpan',
  formaction: 'formAction',
  formenctype: 'formEncType',
  formmethod: 'formMethod',
  formnovalidate: 'formNoValidate',
  formtarget: 'formTarget',
  novalidate: 'noValidate',
  popovertarget: 'popoverTarget',
  popovertargetaction: 'popoverTargetAction',
};

/** React props that take a boolean, so `''` must become `true`. */
const BOOLEANS = new Set([
  'disabled',
  'hidden',
  'checked',
  'selected',
  'required',
  'readOnly',
  'multiple',
  'open',
  'inert',
  'autoFocus',
  'noValidate',
  'formNoValidate',
]);

/** React's DOM event props; the map key is the DOM event name. */
const EVENTS = new Map(
  [
    'onAnimationEnd',
    'onAnimationIteration',
    'onAnimationStart',
    'onAuxClick',
    'onBeforeInput',
    'onBeforeToggle',
    'onClick',
    'onCompositionEnd',
    'onCompositionStart',
    'onCompositionUpdate',
    'onContextMenu',
    'onCopy',
    'onCut',
    'onDrag',
    'onDragEnd',
    'onDragEnter',
    'onDragExit',
    'onDragLeave',
    'onDragOver',
    'onDragStart',
    'onDrop',
    'onError',
    'onGotPointerCapture',
    'onInvalid',
    'onKeyDown',
    'onKeyUp',
    'onLoad',
    'onLostPointerCapture',
    'onMouseDown',
    'onMouseEnter',
    'onMouseLeave',
    'onMouseMove',
    'onMouseOut',
    'onMouseOver',
    'onMouseUp',
    'onPaste',
    'onPointerCancel',
    'onPointerDown',
    'onPointerEnter',
    'onPointerLeave',
    'onPointerMove',
    'onPointerOut',
    'onPointerOver',
    'onPointerUp',
    'onReset',
    'onScroll',
    'onScrollEnd',
    'onSelect',
    'onSubmit',
    'onToggle',
    'onTouchCancel',
    'onTouchEnd',
    'onTouchMove',
    'onTouchStart',
    'onTransitionEnd',
    'onWheel',
  ].map((name) => [name.slice(2).toLowerCase(), name]),
);
// Focus entering or leaving a subtree: React's onFocus and onBlur bubble and
// are backed by focusin and focusout. The input event is React's onInput:
// its onChange fires on click for a checkbox, before a cancelled click is
// undone, and skips changes its value tracker missed.
EVENTS.set('focusin', 'onFocus');
EVENTS.set('focusout', 'onBlur');
EVENTS.set('input', 'onInput');
EVENTS.set('dblclick', 'onDoubleClick');

/**
 * DOM events the adapter listens for on the part element itself, since
 * React's prop of the name is another event: its `onChange` fires on every
 * keystroke in a text input and, for a checkbox, on the click, before a
 * cancelled click is undone. `cancel` of a file input's dialog it hears on a
 * `<dialog>` alone.
 */
export const NATIVE_EVENTS: ReadonlySet<string> = new Set(['change', 'cancel']);

/** The React prop for a DOM attribute. */
export function reactPropName(attribute: string): string {
  return ATTRIBUTES[attribute] ?? attribute;
}

/**
 * The props a render gave the element, which React keeps on it under a key of
 * its own; none where React has another way.
 */
export function givenProps(
  element: Element,
): Readonly<Record<string, unknown>> | undefined {
  const key = Object.keys(element).find((each) =>
    each.startsWith('__reactProps$'),
  );
  return key === undefined
    ? undefined
    : (element as unknown as Record<string, Record<string, unknown>>)[key];
}

/** The attribute's text that React writes for a prop, or `null` for none. */
export function attributeOf(name: string, given: unknown): string | null {
  if (typeof given === 'boolean' && BOOLEANS.has(name)) {
    return given ? '' : null;
  }
  return given === undefined || given === null ? null : String(given);
}

/** The React value for an attribute value: `''` on a boolean prop is `true`. */
export function reactPropValue(name: string, value: string): string | boolean {
  return value === '' && BOOLEANS.has(name) ? true : value;
}

/**
 * A style property as React names it: custom properties as they are,
 * others in camelCase (`inset-block-start` → `insetBlockStart`,
 * `-webkit-line-clamp` → `WebkitLineClamp`).
 */
export const reactStyleName = (name: string): string =>
  name.startsWith('--')
    ? name
    : name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());

/**
 * The type among a part's handlers that a React event of `type` is for:
 * React names `focusin` and `focusout` after the props they reach,
 * `focus` and `blur`.
 */
export function domEventType(
  type: string,
  on: Readonly<Record<string, unknown>>,
): string | undefined {
  if (on[type]) return type;
  const focus = { focus: 'focusin', blur: 'focusout' }[type];
  return focus && on[focus] ? focus : undefined;
}

/**
 * The React handler prop for a DOM event name, or `undefined` for one of
 * `NATIVE_EVENTS`, which the adapter listens for on the element.
 */
export function reactEventName(type: string): string | undefined {
  if (NATIVE_EVENTS.has(type)) return undefined;
  return (
    EVENTS.get(type) ?? `on${type.charAt(0).toUpperCase()}${type.slice(1)}`
  );
}
