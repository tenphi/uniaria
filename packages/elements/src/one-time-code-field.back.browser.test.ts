/**
 * What `<uni-one-time-code-field>` does with a code its input holds before it
 * starts, or gets from the browser after that (#647). For a real Back, see
 * `packages/react/src/one-time-code-field.back.browser.test.tsx`.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { comeBack } from '../../core/src/dom/restored.fixture';

import './form';
import './one-time-code-field';

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
  Reflect.deleteProperty(performance, 'eventCounts');
});

type Host = HTMLElement & { value: string };

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

/**
 * How often a person has typed, as the browser tells it. An older one tells
 * only whether anybody has touched the page.
 */
const typed = (times: number | undefined, hasBeenActive?: boolean) => {
  Object.defineProperty(performance, 'eventCounts', {
    configurable: true,
    value: times === undefined ? undefined : new Map([['input', times]]),
  });
  vi.spyOn(navigator, 'userActivation', 'get').mockReturnValue(
    (hasBeenActive === undefined
      ? undefined
      : { hasBeenActive, isActive: false }) as UserActivation,
  );
};

/** A page whose field is upgraded once its input holds `held`. */
async function page(held?: string, attributes = '', value = '') {
  const tag = `back-${crypto.randomUUID()}-field`;
  const heard: string[] = [];
  const main = document.createElement('main');
  for (const type of ['valuechange', 'valuecomplete', 'submit']) {
    main.addEventListener(
      type,
      (event) => {
        if (type === 'submit') event.preventDefault();
        heard.push(`${type} ${(event as CustomEvent).detail ?? ''}`.trim());
      },
      true,
    );
  }
  main.innerHTML = `<uni-form><form data-uni="form">
    <${tag} length="4" submit-on-complete ${attributes}>
      <div data-uni="one-time-code-field">
        <label data-element="Label">Code</label>
        <div data-element="Wrapper">
          ${[0, 1, 2, 3].map((key) => `<span data-element="Slot" data-key="${key}"></span>`).join('')}
          <input data-element="Input" name="code" value="${value}" />
        </div>
      </div>
    </${tag}></form></uni-form>`;
  document.body.append(main);
  const input = main.querySelector('input')!;
  if (held !== undefined) input.value = held;
  const Field = customElements.get('uni-one-time-code-field')!;
  customElements.define(tag, class extends Field {});
  await settle();
  const host = main.querySelector<Host>(tag)!;
  return { host, input, heard, state: () => [host.value, input.value] };
}

describe('in a page after Back', () => {
  it('a code that is there before the start is dropped', async () => {
    const restore = comeBack();
    const { state, heard } = await page('1234');
    expect(state()).toEqual(['', '']);
    await restore(() => undefined);
    expect(state()).toEqual(['', '']);
    expect(heard).toEqual([]);
  });

  it('a code that comes after the start is dropped', async () => {
    const restore = comeBack();
    const { input, state, heard } = await page();
    await restore(() => (input.value = '1234'));
    input.focus();
    input.blur();
    await settle();
    expect(state()).toEqual(['', '']);
    expect(heard).toEqual([]);
  });

  it.each([
    ['default-value="98"', ''],
    ['', '98'],
  ])('a default stays (%s, markup "%s")', async (attributes, value) => {
    const restore = comeBack();
    const { state, heard, input } = await page('1234', attributes, value);
    expect(state()).toEqual(['98', '98']);
    await restore(() => (input.value = '1234'));
    expect(state()).toEqual(['98', '98']);
    expect(heard).toEqual([]);
  });

  it('a code that a person fills in once the field has started stays', async () => {
    const restore = comeBack();
    const { input, state, heard } = await page();
    await restore(
      () => (input.value = '1234'),
      () => {
        input.value = '5678';
        input.dispatchEvent(new InputEvent('input', { bubbles: true }));
      },
    );
    expect(state()).toEqual(['5678', '5678']);
    // Form submits twice: once it has checked the fields, natively.
    expect([...new Set(heard)]).toEqual([
      'valuechange 5678',
      'valuecomplete 5678',
      'submit',
    ]);
  });

  it('a field that starts long after keeps what a person typed', async () => {
    const restore = comeBack();
    await page();
    await restore(() => undefined);
    // Still a page after Back, as for as long as it is open.
    vi.spyOn(performance, 'getEntriesByType').mockReturnValue([
      { type: 'back_forward', loadEventEnd: 1 } as unknown as PerformanceEntry,
    ]);
    // The last browser tells neither: a code that was typed is never dropped.
    for (const [count, isTouched] of [
      [1, true],
      [undefined, true],
      [undefined, undefined],
    ] as const) {
      typed(count, isTouched);
      expect((await page('1234')).state()).toEqual(['1234', '1234']);
    }
    // And nobody typed where nobody has touched the page. A Back link of a page
    // that was touched counts as a touch of this one.
    for (const [count, isTouched] of [
      [0, true],
      [undefined, false],
    ] as const) {
      typed(count, isTouched);
      expect((await page('1234')).state()).toEqual(['', '']);
    }
  });
});

it('in any other page, a code typed before the start stays, and is no whole one', async () => {
  const { state, heard } = await page('1234');
  expect(state()).toEqual(['1234', '1234']);
  expect(heard).toEqual(['valuechange 1234']);
});
