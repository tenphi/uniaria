import { afterEach, expect, it } from 'vitest';

import { createBinder, createHostBinder, destroyAnnouncer } from '../../dom';
import { createInstance } from '../../runtime';
import { numberField } from './number-field';

const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  document.body.replaceChildren();
});

const WIRED = [
  'keydown',
  'input',
  'focusin',
  'focusout',
  'compositionstart',
  'compositionend',
];

/** A started instance with its input attached and wired, as adapters do. */
function start(props: Record<string, unknown> = {}) {
  const instance = createInstance(numberField, { props: props as never });
  const binder = createBinder(instance);
  const input = document.createElement('input');
  document.body.append(input);
  binder.attach('input', input);
  instance.start();
  binder.start();
  cleanups.push(() => {
    binder.stop();
    instance.stop();
  });
  for (const type of WIRED) {
    input.addEventListener(type, (event) => {
      const on = instance.connect().input.on as Record<
        string,
        (event: Event) => void
      >;
      on[type]?.(event);
    });
  }
  return { instance, input };
}

/** Replaces a `navigator` property for one test. */
function fakeNavigator(property: string, value: unknown) {
  Object.defineProperty(navigator, property, { value, configurable: true });
  cleanups.push(() => {
    delete (navigator as unknown as Record<string, unknown>)[property];
  });
}

/** What the browser does for one IME step: new text, then `input`. */
function compose(input: HTMLInputElement, text: string) {
  input.value = text;
  input.dispatchEvent(
    new InputEvent('input', {
      isComposing: true,
      inputType: 'insertCompositionText',
    }),
  );
}

// Not conformance scenarios: the harness can't send IME input, a pinch zoom,
// or a phone's platform.
it('undoes a composition that leaves no number, at its end', () => {
  const { input } = start({ defaultValue: 12, locale: 'en-US' });
  input.focus();
  input.setSelectionRange(2, 2);
  input.dispatchEvent(new CompositionEvent('compositionstart'));
  compose(input, '12に');
  // Mid-composition the text is left alone.
  expect(input.value).toBe('12に');
  input.dispatchEvent(new CompositionEvent('compositionend'));
  expect(input.value).toBe('12');
  expect(input.selectionStart).toBe(2);
});

it('keeps a composition that types digits', () => {
  const changes: unknown[] = [];
  const { input } = start({
    locale: 'en-US',
    onValueChange: (value: unknown) => changes.push(value),
  });
  input.focus();
  input.dispatchEvent(new CompositionEvent('compositionstart'));
  compose(input, '１２');
  input.dispatchEvent(new CompositionEvent('compositionend'));
  expect(input.value).toBe('１２');
  input.blur();
  // Full-width digits are parsed, and kept in their numbering system.
  expect(changes).toEqual([12]);
  expect(input.value).toBe('１２');
});

it('leaves a pinch zoom (Ctrl+wheel) alone', () => {
  const { input, instance } = start({ defaultValue: 5, locale: 'en-US' });
  input.focus();
  const zoom = new WheelEvent('wheel', {
    deltaY: -100,
    ctrlKey: true,
    cancelable: true,
  });
  input.dispatchEvent(zoom);
  expect(zoom.defaultPrevented).toBe(false);
  expect(instance.getState().value).toBe(5);

  const scroll = new WheelEvent('wheel', { deltaY: -100, cancelable: true });
  input.dispatchEvent(scroll);
  expect(scroll.defaultPrevented).toBe(true);
  expect(instance.getState().value).toBe(6);
});

it('steps with the wheel in a shadow root too', () => {
  const { input, instance } = start({ defaultValue: 5, locale: 'en-US' });
  const host = document.createElement('div');
  document.body.append(host);
  host.attachShadow({ mode: 'open' }).append(input);
  input.focus();
  input.dispatchEvent(
    new WheelEvent('wheel', { deltaY: -100, cancelable: true }),
  );
  expect(instance.getState().value).toBe(6);
});

it('on an iPhone, picks a keyboard with what can be typed and drops the role description', () => {
  fakeNavigator('platform', 'iPhone');
  const negative = start({ locale: 'en-US' });
  expect(negative.input.inputMode).toBe('text');
  expect(negative.input.hasAttribute('aria-roledescription')).toBe(false);

  const decimal = start({ locale: 'en-US', minValue: 0 });
  expect(decimal.input.inputMode).toBe('decimal');

  const whole = start({
    locale: 'en-US',
    minValue: 0,
    formatOptions: { maximumFractionDigits: 0 },
  });
  expect(whole.input.inputMode).toBe('numeric');
});

it('on Android, a numeric keyboard unless only decimals are needed', () => {
  fakeNavigator('platform', 'Linux armv81');
  fakeNavigator('userAgent', 'Mozilla/5.0 (Linux; Android 15) Mobile');
  expect(start({ locale: 'en-US' }).input.inputMode).toBe('numeric');
  expect(start({ locale: 'en-US', minValue: 0 }).input.inputMode).toBe(
    'decimal',
  );
  const { input } = start({ locale: 'en-US' });
  expect(input.getAttribute('aria-roledescription')).toBe('Number field');
});

it('formats for en-US and writes Android’s keyboard before the input is attached', () => {
  const instance = createInstance(numberField, {
    props: { defaultValue: 1234.5, minValue: 0 } as never,
  });
  const input = instance.connect().input;
  expect(input.properties?.value).toBe('1,234.5');
  expect(input.attrs.inputmode).toBe('decimal');
  expect(input.attrs['aria-roledescription']).toBe('Number field');
});

/** A started field with its hidden input in a form, read in each change. */
function inForm(props: Record<string, unknown>) {
  const form = document.createElement('form');
  const hidden = document.createElement('input');
  hidden.name = 'quantity';
  form.append(hidden);
  document.body.append(form);
  const submitted: unknown[] = [];
  const { input, instance } = start({
    locale: 'en-US',
    onValueChange: () => submitted.push(new FormData(form).get('quantity')),
    ...props,
  });
  const binder = createBinder(instance);
  binder.attach('hiddenInput', hidden);
  binder.start();
  cleanups.push(() => binder.stop());
  return { input, hidden, submitted };
}

// A conformance scenario can't read the form inside the component's own
// event: the harness records events after the fact.
it('has the value it reports in its form’s data inside valueChange', () => {
  const { input, submitted } = inForm({ defaultValue: 1 });
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
  input.focus();
  input.value = '7';
  input.dispatchEvent(new InputEvent('input'));
  input.blur();
  expect(submitted).toEqual(['2', '7']);
});

it('puts back a controlled value the consumer didn’t take, after valueChange', () => {
  const { input, hidden, submitted } = inForm({ value: 1 });
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
  expect(submitted).toEqual(['2']);
  expect(hidden.value).toBe('1');
});

it('formats in the language the page switches to', async () => {
  const { input } = start({ defaultValue: 1234.5 });
  document.documentElement.lang = 'en-US';
  cleanups.push(() => document.documentElement.removeAttribute('lang'));
  await expect.poll(() => input.value).toBe('1,234.5');
  // An app that changes language without reloading.
  document.documentElement.lang = 'de-DE';
  await expect.poll(() => input.value).toBe('1.234,5');
});

it('keeps a stepper held to the bound enabled until it is released', () => {
  const { instance, input } = start({
    locale: 'en-US',
    defaultValue: 9,
    maxValue: 10,
  });
  const increment = document.createElement('button');
  increment.id = 'increment';
  document.body.append(increment);
  const binder = createBinder(instance);
  binder.attach('increment', increment);
  binder.start();
  cleanups.push(() => binder.stop());
  const on = () =>
    instance.connect().increment.on as Record<string, (event: Event) => void>;
  const isOff = () =>
    increment.disabled || increment.getAttribute('aria-disabled') === 'true';
  const init = {
    pointerId: 1,
    pointerType: 'mouse',
    isPrimary: true,
    button: 0,
    buttons: 1,
    bubbles: true,
    cancelable: true,
  };
  const down = new PointerEvent('pointerdown', init);
  increment.dispatchEvent(down);
  on().pointerdown?.(down);
  expect(input.value).toBe('10');
  // At the bound, but still held: disabling it now would end the press.
  expect(isOff()).toBe(false);
  document.dispatchEvent(
    new PointerEvent('pointerup', { ...init, buttons: 0 }),
  );
  expect(isOff()).toBe(true);
});

it('lets word and line deletions through', () => {
  const { input } = start({ defaultValue: 1234 });
  const deletions = [
    'deleteWordBackward',
    'deleteWordForward',
    'deleteSoftLineForward',
    'deleteHardLineForward',
  ];
  for (const inputType of deletions) {
    const event = new InputEvent('beforeinput', {
      inputType,
      cancelable: true,
    });
    input.dispatchEvent(event);
    expect(event.defaultPrevented, inputType).toBe(false);
  }
});

it('commits a rounded value inside the range', () => {
  const { instance, input } = start({
    maxValue: 10.5,
    minValue: -10.5,
    formatOptions: { maximumFractionDigits: 0 },
  });
  for (const [typed, value] of [
    ['20', 10],
    ['-20', -10],
    ['-7', -7],
  ] as const) {
    input.focus();
    input.value = typed;
    input.dispatchEvent(new InputEvent('input'));
    input.blur();
    expect(instance.getState().value, typed).toBe(value);
  }
});

const FALLBACKS = Symbol.for('@uniaria/fallbacks/v1');

/**
 * A started field with its scrub area, input and drawn cursor, its listeners
 * delegated as a custom element's are. The area is 40 by 20 at (100, 200).
 * With `isInFieldset`, the field sits in a `<fieldset>`.
 */
function scrubbing(
  props: Record<string, unknown> = {},
  { isInFieldset = false } = {},
) {
  const changes: (number | null)[] = [];
  const all: Record<string, unknown> = {
    locale: 'en-US',
    onValueChange: (value: number | null) => changes.push(value),
    ...props,
  };
  const instance = createInstance(numberField, { props: all as never });
  const host = document.createElement('uni-number-field');
  const area = document.createElement('span');
  area.setAttribute(
    'style',
    'position: fixed; left: 100px; top: 200px; width: 40px; height: 20px',
  );
  area.textContent = 'Width';
  const input = document.createElement('input');
  const cursor = document.createElement('span');
  cursor.setAttribute('style', 'width: 10px; height: 10px; margin: -5px');
  host.append(area, input, cursor);
  const fieldset = document.createElement('fieldset');
  if (isInFieldset) fieldset.append(host);
  document.body.append(isInFieldset ? fieldset : host);
  const binder = createHostBinder(instance, host);
  binder.attach('scrubArea', area);
  binder.attach('input', input);
  binder.attach('scrubCursor', cursor);
  instance.start();
  binder.start();
  const unmount = () => {
    binder.stop();
    instance.stop();
  };
  cleanups.push(unmount);
  return {
    instance,
    props: all,
    area,
    input,
    cursor,
    changes,
    fieldset,
    unmount,
  };
}

/** What the assertive live region holds now. */
function heard(): string[] {
  const region = document.querySelector(
    '[data-uni-live-announcer] [aria-live="assertive"]',
  );
  return [...(region?.children ?? [])].map((node) => node.textContent ?? '');
}

const escape = () =>
  document.body.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    }),
  );

/** A synthetic mouse event at exact coordinates, with its movement. */
function mouseAt(
  type: string,
  at: { x: number; y: number; movementX?: number; movementY?: number },
  on: EventTarget = document,
) {
  const event = new PointerEvent(type, {
    pointerId: 7,
    pointerType: 'mouse',
    isPrimary: true,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    bubbles: true,
    cancelable: true,
    clientX: at.x,
    clientY: at.y,
    movementX: at.movementX ?? 0,
    movementY: at.movementY ?? 0,
  });
  on.dispatchEvent(event);
  return event;
}

/** Leaves pointer lock out, as where the browser lacks it. */
function withoutPointerLock() {
  Reflect.set(window, FALLBACKS, { pointerLock: false });
  cleanups.push(() => Reflect.deleteProperty(window, FALLBACKS));
}

/**
 * Pointer lock granted at once, stood in for: a synthetic press carries no
 * user activation, so the browser refuses a real request.
 */
function standInLock(area: HTMLElement) {
  let locked: Element | null = null;
  const change = (to: Element | null) => {
    locked = to;
    document.dispatchEvent(new Event('pointerlockchange'));
  };
  const proto = Element.prototype as Partial<Element>;
  const hasLock = typeof proto.requestPointerLock === 'function';
  if (!hasLock) {
    Object.defineProperty(proto, 'requestPointerLock', {
      configurable: true,
      value: () => undefined,
    });
  }
  Object.defineProperty(document, 'pointerLockElement', {
    configurable: true,
    get: () => locked,
  });
  Object.defineProperty(document, 'exitPointerLock', {
    configurable: true,
    value: () => change(null),
  });
  Object.defineProperty(area, 'requestPointerLock', {
    configurable: true,
    value: () => {
      change(area);
      return Promise.resolve();
    },
  });
  cleanups.push(() => {
    Reflect.deleteProperty(document, 'pointerLockElement');
    Reflect.deleteProperty(document, 'exitPointerLock');
    if (!hasLock) Reflect.deleteProperty(proto, 'requestPointerLock');
  });
}

/** Where the drawn cursor's center is. */
async function cursorCenter(cursor: HTMLElement) {
  await new Promise((resolve) => setTimeout(resolve));
  const box = cursor.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

// Not conformance scenarios: the harness can't move a locked pointer past
// the screen's edge, and no scenario puts a control in the scrub area.
it('wraps the drawn cursor around the viewport while the pointer is locked', async () => {
  const { area, cursor, instance } = scrubbing({ defaultValue: 0 });
  standInLock(area);
  mouseAt('pointerdown', { x: 120, y: 210 }, area);
  mouseAt('pointermove', { x: 125, y: 210 });
  expect(document.pointerLockElement).toBe(area);
  expect(cursor.hidden).toBe(true);
  // Past the right edge, it comes back on the left.
  mouseAt('pointermove', {
    x: 125,
    y: 210,
    movementX: innerWidth - 125 + 15,
  });
  expect(cursor.hidden).toBe(false);
  await expect.poll(() => cursorCenter(cursor)).toEqual({ x: 15, y: 210 });
  // Past the top edge, it comes back at the bottom.
  mouseAt('pointermove', { x: 125, y: 210, movementY: -230 });
  await expect
    .poll(() => cursorCenter(cursor))
    .toEqual({ x: 15, y: innerHeight - 20 });
  expect(instance.getState().isScrubbing).toBe(true);
  mouseAt('pointerup', { x: 125, y: 210 });
  expect(cursor.hidden).toBe(true);
  expect(document.pointerLockElement).toBe(null);
});

it('lets a control inside the scrub area keep its press and click', () => {
  withoutPointerLock();
  const { area, input, instance, changes } = scrubbing({ defaultValue: 50 });
  const reset = document.createElement('button');
  reset.textContent = 'Reset';
  area.append(reset);
  const down = mouseAt('pointerdown', { x: 120, y: 210 }, reset);
  expect(down.defaultPrevented).toBe(false);
  mouseAt('pointermove', { x: 140, y: 210 });
  expect(instance.getState().isScrubbing).toBe(false);
  mouseAt('pointerup', { x: 140, y: 210 });
  reset.click();
  expect(document.activeElement).not.toBe(input);
  expect(changes).toEqual([]);
  // The area around it still scrubs.
  mouseAt('pointerdown', { x: 120, y: 210 }, area);
  mouseAt('pointermove', { x: 130, y: 210 });
  mouseAt('pointerup', { x: 130, y: 210 });
  expect(changes).toEqual([55]);
});

it('counts a pixelsPerStep that isn’t above 0 as 2', () => {
  for (const pixelsPerStep of [0, -4, Number.NaN]) {
    withoutPointerLock();
    const { area, instance } = scrubbing({ defaultValue: 50, pixelsPerStep });
    mouseAt('pointerdown', { x: 120, y: 210 }, area);
    mouseAt('pointermove', { x: 130, y: 210 });
    mouseAt('pointerup', { x: 130, y: 210 });
    expect(instance.getState().value, String(pixelsPerStep)).toBe(55);
    for (const cleanup of cleanups.splice(0)) cleanup();
    document.body.replaceChildren();
  }
});

it('scrubs nothing in a disabled fieldset, and ends a scrub when it turns disabled', async () => {
  withoutPointerLock();
  const { area, instance, changes, fieldset } = scrubbing(
    { defaultValue: 50 },
    { isInFieldset: true },
  );
  const userSelect = () => area.style.getPropertyValue('user-select');
  expect(area.style.touchAction).toBe('none');
  mouseAt('pointerdown', { x: 120, y: 210 }, area);
  mouseAt('pointermove', { x: 130, y: 210 });
  expect(instance.getState().isScrubbing).toBe(true);
  expect(changes).toEqual([55]);
  // The set turning disabled ends the scrub where it is.
  fieldset.disabled = true;
  await expect.poll(() => instance.getState().isScrubbing).toBe(false);
  expect(area.hasAttribute('data-scrubbing')).toBe(false);
  expect(area.style.touchAction).toBe('');
  expect(userSelect()).toBe('');
  mouseAt('pointermove', { x: 150, y: 210 });
  mouseAt('pointerup', { x: 150, y: 210 });
  expect(changes).toEqual([55]);
  expect(instance.getState().value).toBe(55);
  // While it stays disabled, no scrub starts.
  const down = mouseAt('pointerdown', { x: 120, y: 210 }, area);
  expect(down.defaultPrevented).toBe(false);
  mouseAt('pointermove', { x: 140, y: 210 });
  expect(instance.getState().isScrubbing).toBe(false);
  mouseAt('pointerup', { x: 140, y: 210 });
  expect(changes).toEqual([55]);
  // Enabled again, it scrubs.
  fieldset.disabled = false;
  await expect.poll(() => area.style.touchAction).toBe('none');
  expect(userSelect()).toBe('none');
  mouseAt('pointerdown', { x: 120, y: 210 }, area);
  mouseAt('pointermove', { x: 130, y: 210 });
  mouseAt('pointerup', { x: 130, y: 210 });
  expect(changes).toEqual([55, 60]);
});

it('steps a controlled value on from the consumer’s, and announces nothing when Escape puts it back', async () => {
  withoutPointerLock();
  cleanups.push(() => destroyAnnouncer());
  const requested: (number | null)[] = [];
  const { area, input, instance, props } = scrubbing({
    value: 50,
    onValueChange: (value: number | null) => {
      requested.push(value);
      // The consumer's value comes back with its next render, as in React,
      // and it may be another: 55 becomes 70.
      queueMicrotask(() => {
        current = { ...current, value: value === 55 ? 70 : value };
        instance.setProps(current as never);
        instance.sync();
      });
    },
  });
  let current = props;
  const settle = () => new Promise((resolve) => setTimeout(resolve));
  mouseAt('pointerdown', { x: 120, y: 210 }, area);
  mouseAt('pointermove', { x: 130, y: 210 });
  await settle();
  expect(input.value).toBe('70');
  // The next step goes on from the consumer's value.
  mouseAt('pointermove', { x: 132, y: 210 });
  await settle();
  expect(requested).toEqual([55, 71]);
  expect(input.value).toBe('71');

  escape();
  expect(instance.getState().isScrubbing).toBe(false);
  expect(requested).toEqual([55, 71, 50]);
  await settle();
  expect(input.value).toBe('50');
  mouseAt('pointerup', { x: 132, y: 210 });
  // Back to the text it started with: nothing to announce.
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(heard()).toEqual([]);

  // A scrub that keeps its value announces it.
  mouseAt('pointerdown', { x: 120, y: 210 }, area);
  mouseAt('pointermove', { x: 130, y: 210 });
  await settle();
  mouseAt('pointerup', { x: 130, y: 210 });
  await expect.poll(heard).toEqual(['70']);
});

it('keeps the value a scrub reached when a pointercancel ends it', () => {
  withoutPointerLock();
  const { area, instance, changes } = scrubbing({ defaultValue: 50 });
  mouseAt('pointerdown', { x: 120, y: 210 }, area);
  mouseAt('pointermove', { x: 130, y: 210 });
  mouseAt('pointercancel', { x: 130, y: 210 });
  expect(instance.getState().isScrubbing).toBe(false);
  mouseAt('pointermove', { x: 150, y: 210 });
  mouseAt('pointerup', { x: 150, y: 210 });
  expect(changes).toEqual([55]);
  expect(instance.getState().value).toBe(55);
});

it('ends a scrub where it is when the field turns disabled or read-only', () => {
  for (const change of [{ isDisabled: true }, { isReadOnly: true }]) {
    withoutPointerLock();
    const { area, instance, changes, props } = scrubbing({ defaultValue: 50 });
    mouseAt('pointerdown', { x: 120, y: 210 }, area);
    mouseAt('pointermove', { x: 130, y: 210 });
    instance.setProps({ ...props, ...change } as never);
    instance.sync();
    const name = Object.keys(change).join();
    expect(instance.getState().isScrubbing, name).toBe(false);
    expect(area.style.touchAction, name).toBe('');
    mouseAt('pointermove', { x: 150, y: 210 });
    mouseAt('pointerup', { x: 150, y: 210 });
    expect(changes, name).toEqual([55]);
    expect(instance.getState().value, name).toBe(55);
    for (const cleanup of cleanups.splice(0)) cleanup();
    document.body.replaceChildren();
  }
});

it('keeps the value and releases the lock when it unmounts mid-scrub', () => {
  const { area, instance, changes, unmount } = scrubbing({ defaultValue: 50 });
  standInLock(area);
  mouseAt('pointerdown', { x: 120, y: 210 }, area);
  mouseAt('pointermove', { x: 130, y: 210 });
  expect(document.pointerLockElement).toBe(area);
  mouseAt('pointermove', { x: 130, y: 210, movementX: 10 });
  expect(changes).toEqual([55, 60]);
  unmount();
  expect(document.pointerLockElement).toBe(null);
  expect(instance.getState().value).toBe(60);
  expect(changes).toEqual([55, 60]);
});

it('reports the value Escape puts back with the key behind it', () => {
  withoutPointerLock();
  const seen: string[] = [];
  const { area } = scrubbing({
    defaultValue: 50,
    onValueChange: (
      value: number | null,
      details: { reason: string; source: string; event?: Event },
    ) => {
      seen.push(
        `${value} ${details.reason} ${details.source} ${details.event?.type}`,
      );
    },
  });
  mouseAt('pointerdown', { x: 120, y: 210 }, area);
  mouseAt('pointermove', { x: 130, y: 210 });
  escape();
  expect(seen).toEqual([
    '55 scrub mouse pointermove',
    '50 scrub keyboard keydown',
  ]);
});
