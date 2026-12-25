/**
 * `<uni-one-time-code-field>` where its conformance scenarios can't go: an
 * input method, whose events a test makes itself, a code the browser filled
 * in, forced colors, a Form, and what a field that goes away leaves behind.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cdp, page, server, userEvent } from 'vitest/browser';

import { createAgent } from '@uniaria/core/agent';

import './button';
import './dialog';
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

/**
 * The browser's edit: `beforeinput`, the text it leaves, then `input`. A
 * plain event, as for a field it filled in, has no `inputType` and no
 * `beforeinput`.
 */
function edit(
  input: HTMLInputElement,
  value: string,
  { inputType = 'insertText', ...init }: InputEventInit = {},
  caret = value.length,
): void {
  const event = { bubbles: true, inputType, ...init };
  if (inputType) input.dispatchEvent(new InputEvent('beforeinput', event));
  input.value = value;
  input.setSelectionRange(caret, caret);
  input.dispatchEvent(new InputEvent('input', event));
}

const composing = {
  isComposing: true,
  inputType: 'insertCompositionText',
};
const compose = (input: HTMLInputElement, type: string) =>
  input.dispatchEvent(new CompositionEvent(type, { bubbles: true }));

/** How many colors a screenshot of `element` has. */
async function colorsOf(element: Element): Promise<number> {
  const { base64 } = await page.screenshot({ element, base64: true });
  const image = new Image();
  image.src = `data:image/png;base64,${base64}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, image.width, image.height);
  return new Set(new Uint32Array(data.buffer)).size;
}

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

afterEach(() => {
  document.body.replaceChildren();
});

describe('an input method', () => {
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

  it('goes on from the code once its text was refused', () => {
    const { input, events, slots } = show(field('default-value="48"'));
    input.focus();
    compose(input, 'compositionstart');
    edit(input, '48a2', composing);
    compose(input, 'compositionend');
    expect(slots()).toBe('48____');
    edit(input, '489');
    expect(slots()).toBe('489___');
    expect(events).toEqual([['valuechange', '489']]);
  });

  it('reports a full code once that was composed in full width', () => {
    const { host, input, events } = show(field());
    for (const isControlled of [false, true]) {
      events.length = 0;
      if (isControlled) host.value = '';
      input.focus();
      input.select();
      compose(input, 'compositionstart');
      edit(input, '４８２９１５', composing);
      compose(input, 'compositionend');
      expect(events).toEqual([
        ['valuechange', '482915'],
        ['valuecomplete', '482915'],
      ]);
      edit(input, '', { inputType: 'deleteContentBackward' });
    }
  });

  it('brings no code back that the app emptied meanwhile', async () => {
    const { host, input, events, slots } = show(
      field('characters="alphanumeric"'),
    );
    input.focus();
    compose(input, 'compositionstart');
    edit(input, 'ab12cd', composing);
    host.value = '';
    await wait();
    expect(slots()).toBe('______');
    expect(input.value).toBe('');
    events.length = 0;
    edit(input, 'x');
    expect(events).toEqual([['valuechange', 'x']]);
    // Nor is what it had then remembered.
    host.value = 'x';
    await wait();
    host.value = '';
    await wait();
    edit(input, 'x');
    expect(events).toEqual([
      ['valuechange', 'x'],
      ['valuechange', 'x'],
    ]);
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

  it('reports a whole code once that it put over another', () => {
    const { host, input, events } = show(field('default-value="482915"'));
    host.characters = 'alphanumeric';
    input.focus();
    input.select();
    compose(input, 'compositionstart');
    edit(input, '4b12cd', composing);
    compose(input, 'compositionend');
    expect(events).toEqual([
      ['valuechange', '4b12cd'],
      ['valuecomplete', '4b12cd'],
    ]);
    // The same again is no new one.
    input.select();
    compose(input, 'compositionstart');
    edit(input, '4b12cd', composing);
    compose(input, 'compositionend');
    expect(events).toHaveLength(2);
  });

  it('that takes its text out before the final one, as in WebKit, corrects one digit', () => {
    const { input, events, slots } = show(field('default-value="482915"'));
    const swap = (value: string, inputType: string, caret: number) => {
      input.value = value;
      input.setSelectionRange(caret, caret);
      const event = new InputEvent('input', {
        bubbles: true,
        isComposing: true,
      });
      // Chromium drops a type it doesn't know.
      Object.defineProperty(event, 'inputType', { value: inputType });
      input.dispatchEvent(event);
    };
    input.focus();
    input.setSelectionRange(2, 3);
    compose(input, 'compositionstart');
    edit(input, '487915', composing, 3);
    swap('48915', 'deleteCompositionText', 2);
    swap('487915', 'insertFromComposition', 3);
    compose(input, 'compositionend');
    expect(slots()).toBe('487915');
    expect(events).toEqual([['valuechange', '487915']]);
  });

  it('puts the selection back that a refused text was over', () => {
    const { input, events } = show(field('default-value="482915"'));
    input.focus();
    input.setSelectionRange(1, 3);
    compose(input, 'compositionstart');
    edit(input, '4か915', composing, 2);
    compose(input, 'compositionend');
    expect(input.value).toBe('482915');
    expect([input.selectionStart, input.selectionEnd]).toEqual([1, 3]);
    expect(events).toEqual([]);
  });
});

describe('a second code', () => {
  const type = (
    input: HTMLInputElement,
    over: [number, number],
    value: string,
  ) => {
    input.setSelectionRange(...over);
    edit(input, value);
  };

  it('is reported though it starts with the same digit', () => {
    const { input, events, slots } = show(field('default-value="482915"'));
    input.focus();
    type(input, [0, 6], '417203');
    expect(slots()).toBe('417203');
    expect(events).toEqual([
      ['valuechange', '417203'],
      ['valuecomplete', '417203'],
    ]);
  });

  it('typed fast over a full one whose owner has not answered', () => {
    const { host, input, events } = show(field());
    host.value = '482915';
    input.focus();
    type(input, [0, 6], '1');
    for (const value of ['11', '111', '1112', '11122', '111222']) {
      edit(input, value);
    }
    expect(events.at(-1)).toEqual(['valuecomplete', '111222']);
    events.length = 0;
    // Corrected in place, still without an answer: not the end of it.
    input.setSelectionRange(0, 1);
    edit(input, '211222', {}, 1);
    expect(events).toEqual([['valuechange', '211222']]);
    events.length = 0;
    input.setSelectionRange(6, 6);
    edit(input, '21122', { inputType: 'deleteContentBackward' });
    edit(input, '211227');
    expect(events.at(-1)).toEqual(['valuecomplete', '211227']);
  });

  /** Types each digit over the one at the caret, or the selected one. */
  const retype = (input: HTMLInputElement, digits: string, from = 0) => {
    [...digits].forEach((digit, index) => {
      const at = from + index;
      const isFirst = index === 0;
      if (isFirst) input.setSelectionRange(at, at + 1);
      const { value } = input;
      edit(
        input,
        value.slice(0, at) + digit + value.slice(isFirst ? at + 1 : at),
        {},
        at + 1,
      );
    });
  };
  const completed = (events: [string, unknown][]) =>
    events.filter(([name]) => name === 'valuecomplete').map(([, code]) => code);

  it('typed over a full one from the first slot on is reported once', () => {
    const { input, events, slots } = show(field('default-value="482915"'));
    input.focus();
    // Digits like the old ones count, the first and the last too.
    retype(input, '411115');
    expect(slots()).toBe('411115');
    expect(completed(events)).toEqual(['411115']);
    retype(input, '222222');
    expect(completed(events)).toEqual(['411115', '222222']);
    // The same code once more is no new one.
    retype(input, '222222');
    expect(completed(events)).toHaveLength(2);
  });

  it('but not once a digit elsewhere came between, or from the second on', () => {
    const { input, events } = show(field('default-value="482915"'));
    input.focus();
    retype(input, '111');
    retype(input, '7', 5);
    retype(input, '111', 3);
    retype(input, '33333', 1);
    expect(completed(events)).toEqual([]);
  });

  it('put in by a script, without a word before it', () => {
    const { input, events, slots } = show(field('default-value="482915"'));
    input.focus();
    for (const inputType of ['insertText', 'insertReplacementText']) {
      const code = inputType === 'insertText' ? '417203' : '417299';
      if (inputType === 'insertReplacementText') {
        input.setSelectionRange(6, 6);
        input.dispatchEvent(
          new InputEvent('beforeinput', { bubbles: true, inputType }),
        );
      }
      input.value = code;
      input.dispatchEvent(
        new InputEvent('input', { bubbles: true, inputType }),
      );
      expect(slots()).toBe(code);
      expect(completed(events).at(-1)).toBe(code);
    }
  });

  const back = (input: HTMLInputElement, value: string, caret: number) =>
    edit(input, value, { inputType: 'deleteContentBackward' }, caret);

  it('is not reported as a mix while a typo in it is corrected', () => {
    const { input, events, slots } = show(field('default-value="482915"'));
    input.focus();
    retype(input, '118');
    back(input, '11915', 2);
    edit(input, '117915', {}, 3);
    expect(completed(events)).toEqual([]);
    ['2', '0', '3'].forEach((digit, index) => {
      const { value } = input;
      const at = 3 + index;
      edit(input, value.slice(0, at) + digit + value.slice(at), {}, at + 1);
    });
    expect(slots()).toBe('117203');
    expect(completed(events)).toEqual(['117203']);
  });

  describe('with an input method', () => {
    const full = field('default-value="482915" characters="alphanumeric"');

    it('is reported though a count stopped elsewhere', () => {
      const { input, events } = show(full);
      input.focus();
      retype(input, 'x');
      back(input, '82915', 0);
      input.setSelectionRange(5, 5);
      compose(input, 'compositionstart');
      edit(input, '82915q', composing);
      compose(input, 'compositionend');
      expect(completed(events)).toEqual(['82915q']);
    });

    it('is reported as it is composed once the app emptied the field', async () => {
      const { host, input, events } = show(full);
      input.focus();
      retype(input, 'x');
      host.value = '';
      await wait();
      compose(input, 'compositionstart');
      edit(input, 'ab12cd', composing);
      expect(completed(events)).toEqual(['ab12cd']);
      compose(input, 'compositionend');
      expect(completed(events)).toHaveLength(1);
    });

    it('is reported once where it began in one that was not full', () => {
      const { input, events } = show(
        field('default-value="4829" characters="alphanumeric"'),
      );
      input.focus();
      input.setSelectionRange(0, 0);
      compose(input, 'compositionstart');
      edit(input, 'x4829', composing, 1);
      edit(input, 'xy4829', composing, 2);
      compose(input, 'compositionend');
      ['4', '8', '2', '9'].forEach((digit, index) => {
        const at = 2 + index;
        edit(
          input,
          `${'xy4829'.slice(0, at)}${digit}${'xy4829'.slice(at)}`,
          {},
          at + 1,
        );
      });
      expect(completed(events)).toEqual(['xy4829']);
    });

    it('is no mix after one was cancelled over its last character', () => {
      const { input, events } = show(full);
      input.focus();
      retype(input, 'xyz');
      input.setSelectionRange(2, 3);
      compose(input, 'compositionstart');
      edit(input, 'xyq915', composing, 3);
      edit(input, 'xy915', composing, 2);
      compose(input, 'compositionend');
      edit(input, 'xyw915', {}, 3);
      expect(completed(events)).toEqual([]);
      ['a', 'b', 'c'].forEach((letter, index) => {
        const at = 3 + index;
        const { value } = input;
        edit(input, value.slice(0, at) + letter + value.slice(at), {}, at + 1);
      });
      expect(completed(events)).toEqual(['xywabc']);
    });
  });

  it('is reported where the last slot, or the first, was emptied before', () => {
    const { input, events } = show(field('default-value="482915"'));
    input.focus();
    retype(input, '11');
    input.setSelectionRange(6, 6);
    back(input, '11291', 5);
    edit(input, '112917');
    expect(completed(events)).toEqual(['112917']);
    input.setSelectionRange(0, 1);
    back(input, '12917', 0);
    edit(input, '512917', {}, 1);
    expect(completed(events)).toEqual(['112917', '512917']);
  });

  it('starts again after a code from the app', () => {
    const { host, input, events } = show(field('default-value="482915"'));
    input.focus();
    retype(input, '111');
    host.value = '666666';
    host.value = undefined;
    input.value = '666666';
    retype(input, '222', 3);
    expect(completed(events)).toEqual([]);
  });

  it('goes on after an event that changes nothing', () => {
    const { input, events } = show(field('default-value="482915"'));
    input.focus();
    retype(input, '111');
    // Undo with nothing to undo, and Firefox after a composition.
    edit(input, '111915', { inputType: 'historyUndo' }, 3);
    edit(input, '111915', { inputType: 'insertCompositionText' }, 3);
    ['2', '2', '2'].forEach((digit, index) => {
      const at = 3 + index;
      const { value } = input;
      edit(input, value.slice(0, at) + digit + value.slice(at), {}, at + 1);
    });
    expect(completed(events)).toEqual(['111222']);
  });

  it('a script inserts at the end of half a one is not cut from its start', () => {
    const { input, slots } = show(field('default-value="48"'));
    input.focus();
    input.setSelectionRange(2, 2);
    document.dispatchEvent(new Event('selectionchange'));
    input.value = '48482915';
    input.dispatchEvent(
      new InputEvent('input', { bubbles: true, inputType: 'insertText' }),
    );
    expect(slots()).toBe('482915');
  });

  it('may be emptied by the one who hears it', async () => {
    const { host, input, slots } = show(field());
    host.value = '';
    host.addEventListener('valuechange', (event) => {
      host.value = (event as CustomEvent<string>).detail;
    });
    host.addEventListener('valuecomplete', () => (host.value = ''));
    input.focus();
    edit(input, '482915', { inputType: 'insertFromPaste' });
    await wait();
    expect(slots()).toBe('______');
    expect(input.value).toBe('');
  });

  it('starts at the first slot once the app emptied the last', async () => {
    const { host, input } = show(field('default-value="482915"'));
    input.focus();
    input.setSelectionRange(6, 6);
    await wait(20);
    const caret = () =>
      [...host.querySelectorAll('[data-element="Slot"]')].findIndex((slot) =>
        slot.hasAttribute('data-focused'),
      );
    expect(caret()).toBe(5);
    host.value = '';
    await expect.poll(caret).toBe(0);
  });
});

describe('dropped text', () => {
  it('ends where its selection does', () => {
    const { input, events, slots } = show(field('default-value="48"'));
    input.value = '48Code 2 of 3: 482915';
    input.setSelectionRange(2, 21);
    input.dispatchEvent(
      new InputEvent('input', { bubbles: true, inputType: 'insertFromDrop' }),
    );
    expect(slots()).toBe('48____');
    expect(events).toEqual([]);
  });
});

describe('a press', () => {
  const press = (input: HTMLInputElement, x: number, detail = 1) => {
    const box = input.getBoundingClientRect();
    const init = {
      bubbles: true,
      cancelable: true,
      clientX: box.left + x,
      clientY: box.top + 20,
      detail,
    };
    input.dispatchEvent(
      new PointerEvent('pointerdown', { ...init, pointerType: 'mouse' }),
    );
    input.dispatchEvent(new MouseEvent('mousedown', init));
  };
  const range = (input: HTMLInputElement) => [
    input.selectionStart,
    input.selectionEnd,
  ];
  // Slots of 20 pixels with 10 between them.
  const layout =
    '<style>[data-element="Slot"] { display: inline-block; width: 20px; height: 40px; margin-right: 10px; vertical-align: top } [data-element="Wrapper"] { font-size: 0 }</style>';

  it('selects the character of the slot, or of the nearest', () => {
    const { input } = show(layout + field('default-value="4829"'));
    press(input, 40);
    expect(range(input)).toEqual([1, 2]);
    // Between the second slot and the third, nearer to the third.
    press(input, 58);
    expect(range(input)).toEqual([2, 3]);
    // An empty one: after the last character.
    press(input, 170);
    expect(range(input)).toEqual([4, 4]);
  });

  it('twice on one slot selects the whole code, and on two only the second', () => {
    const { host, input } = show(layout + field('default-value="4829"'));
    press(input, 10);
    press(input, 40, 2);
    expect(range(input)).toEqual([1, 2]);
    press(input, 40, 2);
    expect(range(input)).toEqual([0, 4]);
    expect(
      host.querySelectorAll('[data-element="Slot"][data-selected]'),
    ).toHaveLength(4);
  });

  it('of a real mouse, twice, selects the whole code, and typing replaces it', async () => {
    const { host, input, slots } = show(
      layout + field('default-value="482915"'),
    );
    const box = page.elementLocator(
      host.querySelector('[data-element="Wrapper"]')!,
    );
    const position = { x: 40, y: 20 };
    await userEvent.click(box, { position });
    expect(range(input)).toEqual([1, 2]);
    // Longer than a double click may take.
    await wait(700);
    await userEvent.dblClick(box, { position });
    expect(range(input)).toEqual([0, 6]);
    await userEvent.keyboard('7');
    expect(slots()).toBe('7_____');
  });

  it('is not one on the label, nor a click from a script', () => {
    const { host, input } = show(layout + field('default-value="4829"'));
    input.focus();
    input.setSelectionRange(3, 3);
    input.click();
    expect(range(input)).toEqual([3, 3]);
    const label = host.querySelector('label')!;
    const box = label.getBoundingClientRect();
    label.dispatchEvent(
      new MouseEvent('click', {
        bubbles: true,
        detail: 1,
        clientX: box.left + 2,
        clientY: box.top + 2,
      }),
    );
    expect(range(input)).toEqual([3, 3]);
  });
});

describe('submitting by itself', () => {
  const inForm = (button: string, attributes = '') => {
    document.body.innerHTML = `<form>${field(`submit-on-complete ${attributes}`)}${button}</form>`;
    const form = document.querySelector('form')!;
    const host = document.querySelector<UniOneTimeCodeFieldElement>(
      'uni-one-time-code-field',
    )!;
    const sent: [unknown, string | undefined][] = [];
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const submitter = event.submitter as HTMLButtonElement | null;
      sent.push([new FormData(form, submitter).get('code'), submitter?.name]);
    });
    return { form, host, input: host.querySelector('input')!, sent };
  };

  it("goes through the form's first submit button, as Enter does", async () => {
    const { input, sent } = inForm(
      '<button type="button">Other</button><button name="verify">Send</button><button name="later">Later</button>',
    );
    input.focus();
    edit(input, '482915');
    await wait(20);
    expect(sent).toEqual([['482915', 'verify']]);
  });

  it('not while that button is disabled', async () => {
    const { input, sent } = inForm('<button disabled>Send</button>');
    input.focus();
    edit(input, '482915');
    await wait(20);
    expect(sent).toEqual([]);
  });

  it('without a button it goes all the same', async () => {
    const { input, sent } = inForm('');
    input.focus();
    edit(input, '482915');
    await wait(20);
    expect(sent).toEqual([['482915', undefined]]);
  });

  it('sends nothing through a pending button, and the code once it is ready', async () => {
    const { form, input, sent } = inForm(
      '<uni-button type="submit" pending><button data-uni="button">Send</button></uni-button>',
    );
    await wait();
    input.focus();
    edit(input, '482915');
    await wait(20);
    expect(sent).toEqual([]);
    form.querySelector('uni-button')!.isPending = false;
    await wait();
    edit(input, '48291', { inputType: 'deleteContentBackward' });
    edit(input, '482915');
    await wait(20);
    expect(sent.map(([code]) => code)).toEqual(['482915']);
  });

  it('counts a code as sent once the form heard it, whoever sent it', async () => {
    const { form, input, sent } = inForm('<button>Send</button>');
    input.focus();
    edit(input, '482915');
    // A password manager that fills in and clicks at once.
    form.querySelector('button')!.click();
    await wait(20);
    expect(sent).toHaveLength(1);
  });

  it('counts a code as sent in a form that came, or was replaced, after the field', async () => {
    document.body.innerHTML = field('submit-on-complete', 'form="late"');
    const input = document.querySelector('input')!;
    await wait();
    const sent: unknown[] = [];
    const render = () => {
      document.querySelector('form')?.remove();
      const form = document.createElement('form');
      form.id = 'late';
      form.innerHTML = '<button>Send</button>';
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        sent.push(new FormData(form).get('code'));
      });
      document.body.append(form);
    };
    for (const code of ['111111', '222222']) {
      render();
      input.focus();
      for (const each of [code, '999999', code]) {
        input.select();
        edit(input, each);
        await wait(20);
      }
    }
    expect(sent).toEqual(['111111', '999999', '222222']);
  });

  it('counts a code as sent in a Form after it in the page', async () => {
    document.body.innerHTML = `${field('submit-on-complete form="after"')}<uni-form><form data-uni="form" id="after" novalidate><button>Send</button></form></uni-form>`;
    const form = document.querySelector('uni-form')!;
    const calls: unknown[] = [];
    form.handleSubmit = (values) => {
      calls.push(values.code);
    };
    await wait();
    const input = document.querySelector('input')!;
    input.focus();
    for (const code of ['111111', '222222', '111111']) {
      input.select();
      edit(input, code);
      await wait(30);
    }
    expect(calls).toEqual(['111111', '222222']);
  });

  it('counts no code as sent that the browser refused', async () => {
    const { form, input, sent } = inForm(
      '<input name="other" required /><button>Send</button>',
    );
    const other = form.querySelector<HTMLInputElement>('[name="other"]')!;
    input.focus();
    edit(input, '482915');
    await wait(20);
    expect(sent).toEqual([]);
    other.value = 'x';
    input.setSelectionRange(6, 6);
    edit(input, '48291', { inputType: 'deleteContentBackward' });
    edit(input, '482915');
    await wait(20);
    expect(sent).toHaveLength(1);
  });

  it('leaves Enter to the browser once the field went away before it sent', async () => {
    const { host, input, sent } = inForm('<button>Send</button>');
    const parent = host.parentNode!;
    input.focus();
    edit(input, '482915');
    host.remove();
    await wait(20);
    parent.prepend(host);
    await wait();
    const enter = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(false);
    expect(sent).toEqual([]);
  });

  it('leaves Enter to the browser for a code that was sent before', async () => {
    const { input, sent } = inForm('<button>Send</button>');
    input.focus();
    for (const code of ['111111', '222222']) {
      input.select();
      edit(input, code);
      await wait(20);
    }
    expect(sent).toHaveLength(2);
    input.select();
    edit(input, '111111');
    const enter = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(false);
  });

  it('never sends a code twice, whatever came between', async () => {
    const { input, sent } = inForm('<button>Send</button>');
    input.focus();
    for (const code of ['111111', '222222', '111111']) {
      input.select();
      edit(input, code);
      await wait(20);
    }
    expect(sent.map(([code]) => code)).toEqual(['111111', '222222']);
  });

  it('sends the code as its owner writes it', async () => {
    const { host, input, sent } = inForm(
      '<button>Send</button>',
      'characters="alphanumeric"',
    );
    host.value = '';
    host.addEventListener('valuechange', (event) => {
      host.value = (event as CustomEvent<string>).detail.toUpperCase();
    });
    input.focus();
    edit(input, 'ab12cd');
    await wait(20);
    expect(sent.map(([code]) => code)).toEqual(['AB12CD']);
  });

  it('counts no code as sent that the form ignored while submitting', async () => {
    document.body.innerHTML = `<uni-form><form data-uni="form" novalidate>${field('submit-on-complete')}<button>Send</button></form></uni-form>`;
    const form = document.querySelector('uni-form')!;
    const calls: unknown[] = [];
    let answer: () => void = () => undefined;
    form.handleSubmit = (values) => {
      calls.push(values.code);
      return new Promise<void>((resolve) => (answer = resolve));
    };
    const input = form.querySelector('input')!;
    input.focus();
    edit(input, '111222');
    await expect.poll(() => calls).toEqual(['111222']);
    input.setSelectionRange(0, 6);
    edit(input, '482915');
    await wait(30);
    expect(calls).toEqual(['111222']);
    answer();
    await expect.poll(() => form.instance.getState().isSubmitting).toBe(false);
    // The same code once more, now that the form can take it.
    input.setSelectionRange(6, 6);
    edit(input, '48291', { inputType: 'deleteContentBackward' });
    edit(input, '482915');
    await expect.poll(() => calls).toEqual(['111222', '482915']);
  });
});

describe('focus that no person moved, in a Form', () => {
  const statusOf = () => {
    const { errors, isTouched } = document
      .querySelector('uni-form')!
      .instance.getState().fields.code!;
    return { errors, isTouched };
  };

  it('keeps half a code unchecked while another window is in front', async () => {
    document.body.innerHTML = `<uni-form><form data-uni="form" novalidate>${field()}<button>Send</button></form></uni-form>`;
    await wait();
    const input = document.querySelector('input')!;
    input.focus();
    edit(input, '482');
    // The field stays the active element all the while.
    input.dispatchEvent(new FocusEvent('blur'));
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await wait(200);
    expect(input.value).toBe('482');
    expect(statusOf().errors).toEqual([]);
    input.dispatchEvent(new FocusEvent('focus'));
    input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    edit(input, '4829');
    expect(input.value).toBe('4829');
    document.querySelector('button')!.focus();
    await expect.poll(() => statusOf().errors).toHaveLength(1);
  });

  it('shows no error as a dialog opens on it', async () => {
    document.body.innerHTML = `<uni-form><form data-uni="form" novalidate>
      <uni-dialog>
        <button type="button" data-uni-part="dialog-trigger">Open</button>
        <dialog data-uni="dialog" aria-label="Verify">${field('required')}</dialog>
      </uni-dialog></form></uni-form>`;
    await wait();
    await userEvent.click(page.getByRole('button', { name: 'Open' }));
    await expect.poll(() => document.querySelector('dialog')!.open).toBe(true);
    await wait(200);
    expect(statusOf()).toEqual({ errors: [], isTouched: false });
  });
});

describe('an agent', () => {
  const act = (value: string) =>
    createAgent().act({
      steps: [{ ref: 'Code', action: 'setValue', args: [value] }],
    });

  it('fills in a code, and hears that a sentence is none', async () => {
    const { slots } = show(field());
    expect((await act('Code 2 of 3: 482915')).ok).toBe(false);
    expect(slots()).toBe('______');
    expect((await act('482-915')).ok).toBe(true);
    expect(slots()).toBe('482915');
  });

  it('reads nothing from a slot too many', async () => {
    const { host, slots } = show(field('default-value="482915"'));
    host.length = 4;
    await wait();
    expect(slots()).toBe('4829__');
    expect(
      [...host.querySelectorAll('[data-element="Slot"]')].every(
        (slot) => slot.getAttribute('aria-hidden') === 'true',
      ),
    ).toBe(true);
  });
});

describe('a mistake in the markup', () => {
  it('a slot that is missing is told once', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    show(
      field().replaceAll(
        /data-key="(\d)"/g,
        (_, key) => `data-key="${Number(key) + 1}"`,
      ),
    );
    await wait(20);
    const messages = warn.mock.calls.map(([message]) => String(message));
    warn.mockRestore();
    expect(messages.filter((each) => each.includes('no slot'))).toHaveLength(1);
    expect(messages.join()).toContain('"0"');
  });

  it('so are slots whose keys are all others', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    show(field().replaceAll('data-key="', 'data-key="digit-'));
    await wait(20);
    const messages = warn.mock.calls.map(([message]) => String(message));
    warn.mockRestore();
    expect(messages.join()).toContain('needs the keys "0" to "5"');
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

  it.each([
    ['padding-left: 3px', 'padding', '0px 0px 0px 3px'],
    ['border-bottom: 2px solid red', 'borderWidth', '0px 0px 2px'],
    ['left: 5px', 'inset', '0px 0px 0px 5px'],
    // A shorthand with a variable has no longhands to go on by.
    ['padding-left: var(--own, 3px)', 'paddingLeft', '3px'],
  ] as const)(
    'one side of a shorthand: %s (#589)',
    async (own, name, expected) => {
      document.body.innerHTML = field('', `style="${own}"`);
      await expect
        .poll(() => getComputedStyle(document.querySelector('input')!)[name])
        .toBe(expected);
    },
  );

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

  it.each(['none', 'active'])(
    'draws nothing, forced colors %s',
    async (colors) => {
      if (colors === 'active' && server.browser !== 'chromium') return;
      const own = document.createElement('style');
      // The page's own, and louder than any rule of ours.
      own.textContent = `
        ::selection { background: red !important; color: blue !important }
        input { max-width: 100px; min-height: 60px }
        [data-element='Slot'] { visibility: hidden }`;
      const { input } = show(field('default-value="482915"'));
      document.head.append(own);
      const media = (value: string) =>
        (
          cdp() as unknown as {
            send(method: string, params: object): Promise<unknown>;
          }
        ).send('Emulation.setEmulatedMedia', {
          features: [{ name: 'forced-colors', value }],
        });
      try {
        if (colors === 'active') await media('active');
        input.focus();
        input.select();
        await wait(100);
        const box = input.parentElement!;
        const over = input.getBoundingClientRect();
        expect([over.width, over.height]).toEqual([180, 40]);
        expect(await colorsOf(box)).toBe(1);
      } finally {
        if (colors === 'active') await media('none');
        own.remove();
      }
    },
  );
});
