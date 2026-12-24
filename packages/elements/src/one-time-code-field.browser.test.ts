/**
 * `<uni-one-time-code-field>` where its conformance scenarios can't go: an
 * input method, whose events a test makes itself, a code the browser filled
 * in, forced colors, a Form, and what a field that goes away leaves behind.
 */

import { afterEach, describe, expect, it } from 'vitest';
import { cdp, server } from 'vitest/browser';

import './form';
import './one-time-code-field';
import type { UniOneTimeCodeFieldElement } from './one-time-code-field';

const SLOTS = [0, 1, 2, 3, 4, 5]
  .map((index) => `<span data-element="Slot" data-key="${index}"></span>`)
  .join('');
const field = (attributes = '', input = '') => `
  <uni-one-time-code-field name="code" ${attributes}>
    <div data-uni="one-time-code-field">
      <label data-element="Label">Code</label>
      <div data-element="Wrapper" style="position: relative; width: 180px; height: 40px">
        ${SLOTS}
        <input data-element="Input" ${input} />
      </div>
      <p data-element="Error"><span data-element="ErrorText"></span></p>
    </div>
  </uni-one-time-code-field>`;

function show(html: string) {
  document.body.innerHTML = html;
  const host = document.querySelector<UniOneTimeCodeFieldElement>(
    'uni-one-time-code-field',
  )!;
  const input = host.querySelector('input')!;
  const events: [string, unknown][] = [];
  for (const name of ['valuechange', 'valuecomplete']) {
    host.addEventListener(name, (event) => {
      events.push([name, (event as CustomEvent).detail]);
    });
  }
  const slots = () =>
    [...host.querySelectorAll('[data-element="Slot"]')]
      .map((slot) => slot.textContent || '_')
      .join('');
  return { host, input, events, slots };
}

/** The browser's edit: the text it leaves, then its `input` event. */
function edit(
  input: HTMLInputElement,
  value: string,
  init: InputEventInit = {},
): void {
  input.value = value;
  input.setSelectionRange(value.length, value.length);
  input.dispatchEvent(new InputEvent('input', { bubbles: true, ...init }));
}

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

afterEach(() => {
  document.body.replaceChildren();
});

describe('an input method', () => {
  const composing = {
    isComposing: true,
    inputType: 'insertCompositionText',
  };
  const compose = (input: HTMLInputElement, type: string) =>
    input.dispatchEvent(new CompositionEvent(type, { bubbles: true }));

  it('keeps its text until it is done, and the code is cleaned then', () => {
    const { input, events, slots } = show(field());
    input.focus();
    compose(input, 'compositionstart');
    edit(input, '４８', composing);
    // Its text, which writing would break.
    expect(input.value).toBe('４８');
    expect(slots()).toBe('48____');
    expect(events).toEqual([]);
    compose(input, 'compositionend');
    expect(input.value).toBe('48');
    expect(events).toEqual([['valuechange', '48']]);
  });

  it('drops what is no code once it is done', () => {
    const { input, events, slots } = show(field('default-value="48"'));
    input.focus();
    compose(input, 'compositionstart');
    edit(input, '48か', composing);
    compose(input, 'compositionend');
    expect(input.value).toBe('48');
    expect(slots()).toBe('48____');
    expect(events).toEqual([]);
  });

  it('reports a code as it is typed, as a phone composes every word', () => {
    const { host, input, events, slots } = show(field());
    host.characters = 'alphanumeric';
    input.focus();
    compose(input, 'compositionstart');
    edit(input, 'ab12c', composing);
    expect(slots()).toBe('ab12c_');
    edit(input, 'ab12cd', composing);
    expect(events.at(-1)).toEqual(['valuecomplete', 'ab12cd']);
    compose(input, 'compositionend');
    expect(events.filter(([name]) => name === 'valuecomplete')).toHaveLength(1);
  });
});

describe('a refused character', () => {
  it('reports nothing, over a selection or at the caret', () => {
    const { input, events, slots } = show(field('default-value="482915"'));
    input.focus();
    edit(input, 'a');
    edit(input, '482915a');
    expect(slots()).toBe('482915');
    expect(events).toEqual([]);
  });
});

describe('Tab into a field where the browser puts a caret back', () => {
  const release = (input: HTMLInputElement) =>
    input.dispatchEvent(
      new KeyboardEvent('keyup', { key: 'Tab', bubbles: true }),
    );
  const selected = (host: HTMLElement) =>
    host.querySelectorAll('[data-element="Slot"][data-selected]').length;

  it('selects the whole code all the same', () => {
    const { host, input } = show(field('default-value="482915"'));
    input.setSelectionRange(2, 2);
    input.focus();
    input.setSelectionRange(2, 2);
    release(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 6]);
    expect(selected(host)).toBe(6);
  });

  it('but not once a key was pressed there', () => {
    const { input } = show(field('default-value="482915"'));
    input.focus();
    input.setSelectionRange(2, 2);
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }),
    );
    release(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([2, 2]);
  });
});

describe('a code from the browser', () => {
  it('is one change and complete, from a plain event', () => {
    const { input, events, slots } = show(field('default-value="11"'));
    input.value = '482915';
    input.setSelectionRange(6, 6);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(slots()).toBe('482915');
    expect(events).toEqual([
      ['valuechange', '482915'],
      ['valuecomplete', '482915'],
    ]);
  });

  it('typed before the page was ready is kept, and not called complete', () => {
    document.body.innerHTML = '<div id="page"></div>';
    const page = document.getElementById('page')!;
    const template = document.createElement('template');
    template.innerHTML = field();
    // Not upgraded in a template: the browser's own input.
    template.content.querySelector('input')!.value = '482-915';
    const completed: unknown[] = [];
    page.addEventListener('valuecomplete', (event) => completed.push(event));
    page.append(template.content);
    const host = document.querySelector<UniOneTimeCodeFieldElement>(
      'uni-one-time-code-field',
    )!;
    expect(host.value).toBe('482915');
    expect(host.querySelector('input')!.value).toBe('482915');
    expect(completed).toEqual([]);
  });
});

describe('in a Form', () => {
  it('a code that is not full is too short, and a wrong one can be emptied', async () => {
    document.body.innerHTML = `<uni-form><form data-uni="form" novalidate>${field()}<button>Send</button></form></uni-form>`;
    const form = document.querySelector('uni-form')!;
    const host = document.querySelector<UniOneTimeCodeFieldElement>(
      'uni-one-time-code-field',
    )!;
    const input = host.querySelector('input')!;
    input.focus();
    edit(input, '48');
    await form.submit();
    const error = host.querySelector<HTMLElement>('[data-element="Error"]')!;
    expect(error.hidden).toBe(false);
    expect(error.textContent).toBe('Use at least 6 characters');
    edit(input, '482915');
    await expect.poll(() => error.hidden).toBe(true);
    // The server's answer: empty first, then the error.
    form.setValue('code', '');
    form.setFieldErrors('code', ['That code is wrong.']);
    expect(input.value).toBe('');
    expect(error.textContent).toBe('That code is wrong.');
    expect(document.activeElement).toBe(input);
  });
});

describe('the input over the slots', () => {
  const sheets = () => document.adoptedStyleSheets.length;

  it('adds its rules only while it has focus or a code, and takes them away', async () => {
    const before = sheets();
    const { host, input } = show(field());
    await wait();
    expect(sheets()).toBe(before);
    input.focus();
    await expect.poll(sheets).toBe(before + 1);
    input.blur();
    await expect.poll(sheets).toBe(before);
    edit(input, '4');
    await expect.poll(sheets).toBe(before + 1);
    host.remove();
    await expect.poll(sheets).toBe(before);
  });

  it('is the same after the element moves, and keeps what the page set', async () => {
    const { host, input } = show(
      field('default-value="482"', 'style="padding: 8px" autocomplete="off"'),
    );
    for (let times = 0; times < 2; times++) {
      await wait();
      expect(getComputedStyle(input).color).toBe('rgba(0, 0, 0, 0)');
      expect(input.style.position).toBe('absolute');
      expect(input.style.padding).toBe('8px');
      expect(input.getAttribute('autocomplete')).toBe('off');
      expect(input.getAttribute('inputmode')).toBe('numeric');
      host.remove();
      await wait();
      document.body.append(host);
    }
  });

  it('asks for another keyboard with other characters, unless the page does', async () => {
    const { host, input } = show(field());
    host.characters = 'alphanumeric';
    await wait();
    expect(input.getAttribute('inputmode')).toBe('text');
    const own = show(field('', 'inputmode="tel"'));
    own.host.characters = 'alphanumeric';
    await wait();
    expect(own.input.getAttribute('inputmode')).toBe('tel');
  });

  it.runIf(server.browser === 'chromium')(
    'draws nothing in forced colors, selected or not',
    async () => {
      const { input } = show(field('default-value="482915"'));
      const media = (value: string) =>
        (
          cdp() as unknown as {
            send(method: string, params: object): Promise<unknown>;
          }
        ).send('Emulation.setEmulatedMedia', {
          features: [{ name: 'forced-colors', value }],
        });
      try {
        await media('active');
        input.focus();
        input.select();
        await expect
          .poll(() => getComputedStyle(input).opacity, { timeout: 2000 })
          .toBe('0');
        expect(getComputedStyle(input).color).toBe('rgba(0, 0, 0, 0)');
      } finally {
        await media('none');
      }
    },
  );
});
