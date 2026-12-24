/**
 * What the browser puts back after Back, when that comes after the page's
 * components started (#583): Chromium restores its form controls between
 * `load` and `pageshow`, with no event. The page here says that it is still
 * loading, the test writes the controls as Chromium does, and `pageshow`
 * follows. The last tests start fields in a page that really loads, and in one
 * that a person comes back to.
 */

import { afterEach, expect, it, vi } from 'vitest';
import { server } from 'vitest/browser';

import './checkbox';
import './checkbox-group';
import './field';
import './form';
import './number-field';
import './radio';
import './radio-group';
import './select';
import './slider';
import './switch';
import './tag-field';
import './text-field';

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

type Host = HTMLElement & Record<string, unknown>;

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

/** Starts `html` while the page is loading; `restore` ends the loading. */
async function loadingPage(html: string) {
  const loading = vi
    .spyOn(document, 'readyState', 'get')
    .mockReturnValue('loading');
  const form = document.createElement(html.includes('<form') ? 'main' : 'form');
  form.innerHTML = html;
  document.body.append(form);
  await settle();
  const host = form.firstElementChild as Host;
  const changes: unknown[] = [];
  for (const type of ['valuechange', 'selectedchange']) {
    host.addEventListener(type, (event) => {
      const { detail, reason } = event as CustomEvent & { reason: string };
      if (event.target === host) changes.push([detail, reason]);
    });
  }
  return {
    host,
    changes,
    control: <T extends HTMLElement = HTMLInputElement>(selector: string) =>
      form.querySelector<T>(selector)!,
    submitted: (name = 'field') =>
      new FormData(document.querySelector('form')!).getAll(name),
    /** The browser restores the controls, and the page is shown. */
    async restore(write: () => void) {
      loading.mockRestore();
      write();
      window.dispatchEvent(new Event('pageshow'));
      await settle();
    },
  };
}

const checkbox = (attributes = '', input = 'name="field"') =>
  `<uni-checkbox ${attributes}><label data-uni="checkbox">
    <input data-element="Input" type="checkbox" ${input} />
    <span data-element="Label">Yes</span></label></uni-checkbox>`;
const group = (attributes = '') =>
  `<uni-checkbox-group name="field" ${attributes}><div data-uni="checkbox-group">
    ${['mail', 'sms', 'push'].map((value) => checkbox(`value="${value}"`, '')).join('')}
  </div></uni-checkbox-group>`;
const radios = (attributes = '') =>
  `<uni-radio-group name="field" ${attributes}><div data-uni="radio-group">
    ${['free', 'pro']
      .map(
        (value) => `<uni-radio value="${value}"><label data-uni="radio">
          <input data-element="Input" type="radio" />
          <span data-element="Label">${value}</span></label></uni-radio>`,
      )
      .join('')}
  </div></uni-radio-group>`;
const text = (attributes = '') =>
  `<uni-text-field ${attributes}><div data-uni="text-field">
    <label data-element="Label">Name</label>
    <input data-element="Input" name="field" /></div></uni-text-field>`;
const select = (attributes = '') =>
  `<uni-select placeholder="Pick" ${attributes}><div data-uni="select">
    <span data-element="Label">Fruit</span>
    <button data-element="Trigger" type="button"><span data-element="Value"></span></button>
    <div data-element="Popover"><div data-element="List">
      <div data-element="Option" data-key="apple">Apple</div>
      <div data-element="Option" data-key="banana">Banana</div>
    </div></div>
    <select data-element="HiddenSelect" name="field"></select>
  </div></uni-select>`;
const slider = (value: string) =>
  `<uni-slider name="field" default-value="${value}"><div data-uni="slider">
    <span data-element="Label">Volume</span>
    <div data-element="Track"><div data-element="Thumb">
      <input data-element="Input" type="range" /></div></div>
  </div></uni-slider>`;

it.each([
  ['a checkbox', checkbox(), 'on'],
  ['a switch', checkbox().replaceAll('checkbox"', 'switch"'), 'on'],
])('%s that was ticked is selected', async (name, html, sent) => {
  const markup =
    name === 'a switch'
      ? html
          .replaceAll('uni-checkbox', 'uni-switch')
          .replace('type="switch"', 'type="checkbox"')
      : html;
  const page = await loadingPage(markup);
  const input = page.control('input');
  await page.restore(() => (input.checked = true));
  expect(page.host.isSelected).toBe(true);
  expect(input.checked).toBe(true);
  expect(page.submitted()).toEqual([sent]);
  expect(page.changes).toEqual([[true, 'press']]);
});

it('a checkbox that was cleared is no longer selected', async () => {
  const page = await loadingPage(checkbox('default-selected'));
  const input = page.control('input');
  await page.restore(() => (input.checked = false));
  expect(page.host.isSelected).toBe(false);
  expect(page.submitted()).toEqual([]);
});

it('a checkbox group takes them all in one change', async () => {
  const page = await loadingPage(group(`default-value='["mail"]'`));
  const inputs = [...page.host.querySelectorAll('input')];
  await page.restore(() => {
    inputs[0]!.checked = false;
    inputs[1]!.checked = true;
    inputs[2]!.checked = true;
  });
  expect(page.host.value).toEqual(['sms', 'push']);
  expect(page.submitted()).toEqual(['sms', 'push']);
  expect(page.changes).toEqual([[['sms', 'push'], 'press']]);
});

it.each(['', 'default-value="free"'])(
  'a radio group with "%s" takes the picked radio',
  async (attributes) => {
    const page = await loadingPage(radios(attributes));
    const pro = [...page.host.querySelectorAll('input')][1]!;
    await page.restore(() => (pro.checked = true));
    expect(page.host.value).toBe('pro');
    expect(page.submitted()).toEqual(['pro']);
    expect(page.changes).toEqual([['pro', 'press']]);
  },
);

it('a select shows the option its hidden select holds', async () => {
  const page = await loadingPage(select());
  const hidden = page.control<HTMLSelectElement>('select');
  await page.restore(() => (hidden.value = 'banana'));
  expect(page.host.value).toEqual(['banana']);
  expect(page.control('[data-element="Value"]').textContent).toBe('Banana');
  expect(page.submitted()).toEqual(['banana']);
});

it('a slider follows its thumb', async () => {
  const page = await loadingPage(slider('40'));
  const input = page.control('input');
  await page.restore(() => (input.value = '45'));
  expect(page.host.value).toBe(45);
  expect(page.submitted()).toEqual(['45']);
});

it('a text field holds its text', async () => {
  const page = await loadingPage(text());
  const input = page.control('input');
  await page.restore(() => (input.value = 'hello'));
  expect(page.host.value).toBe('hello');
  expect(input.value).toBe('hello');
  expect(page.changes).toEqual([['hello', 'input']]);
});

it('a number field settles its text: focus has left it', async () => {
  const page = await loadingPage(
    `<uni-number-field name="field" default-value="1"><div data-uni="number-field">
      <label data-element="Label">Seats</label><input data-element="Input" />
      <input data-element="HiddenInput" type="hidden" /></div></uni-number-field>`,
  );
  const input = page.control('input');
  await page.restore(() => (input.value = '7'));
  expect(page.host.value).toBe(7);
  expect(page.submitted()).toEqual(['7']);
});

it('a tag field drops the values its hidden select lost', async () => {
  const page = await loadingPage(
    `<uni-tag-field><div data-uni="tag-field">
      <label data-element="Label">To</label>
      <div data-element="Wrapper"><input data-element="Input" /></div>
      <div data-element="TagList">${['ana', 'bo']
        .map(
          (key) => `<div data-element="Tag" data-key="${key}">
            <div data-element="TagCell" data-key="${key}">${key}</div></div>`,
        )
        .join('')}</div>
      <select data-element="HiddenSelect" name="field"></select></div></uni-tag-field>`,
  );
  const hidden = page.control<HTMLSelectElement>('select');
  await page.restore(() => (hidden.options[1]!.selected = false));
  expect(page.host.value).toEqual(['ana']);
  expect(page.submitted()).toEqual(['ana']);
});

it('a field around a native control holds what it holds', async () => {
  const page = await loadingPage(
    `<uni-field name="field"><div data-uni="field"><label data-element="Label">Plan</label>
      <select data-element="Control"><option value="a">A</option>
      <option value="b">B</option></select></div></uni-field>`,
  );
  const control = page.control<HTMLSelectElement>('select');
  await page.restore(() => (control.value = 'b'));
  expect(page.host.value).toBe('b');
  expect(page.submitted()).toEqual(['b']);
});

it('every field of a form keeps its own: one change writes the others again', async () => {
  const page = await loadingPage(
    `<uni-form><form data-uni="form" novalidate>
      ${text()}${group().replace('name="field"', 'name="group"')}
      ${select().replace('name="field"', 'name="fruit"')}</form></uni-form>`,
  );
  const input = page.control('uni-text-field input');
  const sms = page.control('uni-checkbox:nth-of-type(2) input');
  const hidden = page.control<HTMLSelectElement>('uni-select select');
  await page.restore(() => {
    input.value = 'hello';
    sms.checked = true;
    hidden.value = 'banana';
  });
  expect(page.control<Host>('uni-text-field').value).toBe('hello');
  expect(page.control<Host>('uni-checkbox-group').value).toEqual(['sms']);
  expect(page.control<Host>('uni-select').value).toEqual(['banana']);
  expect(page.submitted('group')).toEqual(['sms']);
  expect(page.submitted('fruit')).toEqual(['banana']);
  const { instance } = page.host as unknown as {
    instance: { getState(): { values: unknown } };
  };
  expect(instance.getState().values).toEqual({
    field: 'hello',
    group: ['sms'],
    fruit: 'banana',
  });
});

it.each([
  ['a checkbox', checkbox(), 'isSelected', false],
  ['a text field', text(), 'value', 'Ann'],
])('%s its owner controls goes back', async (_name, html, prop, value) => {
  const page = await loadingPage(html);
  page.host[prop] = value;
  await settle();
  const input = page.control('input');
  await page.restore(() => {
    if (prop === 'isSelected') input.checked = true;
    else input.value = 'hello';
  });
  expect(page.host[prop]).toBe(value);
  expect(prop === 'isSelected' ? input.checked : input.value).toBe(value);
});

it.each(['disabled', 'readonly'])(
  'a %s field keeps its value',
  async (attribute) => {
    for (const html of [text(attribute), checkbox(attribute)]) {
      const page = await loadingPage(html);
      const input = page.control('input');
      await page.restore(() => {
        input.checked = true;
        if (input.type === 'text') input.value = 'hello';
      });
      expect(page.changes).toEqual([]);
      expect(input.type === 'text' ? input.value : input.checked).toBe(
        input.type === 'text' ? '' : false,
      );
    }
  },
);

it('what changed while the page loaded wins', async () => {
  const page = await loadingPage(text());
  const input = page.control('input');
  input.value = 'typed';
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
  await page.restore(() => (input.value = 'old'));
  expect(page.host.value).toBe('typed');
  expect(input.value).toBe('typed');
});

it('listens to nothing once the page has loaded', async () => {
  const add = vi.spyOn(window, 'addEventListener');
  document.body.innerHTML = text() + checkbox();
  await settle();
  const types = add.mock.calls.map(([type]) => type);
  add.mockRestore();
  expect(types).not.toContain('pageshow');
});

it('a page that really loads: the text is there once it is shown', async () => {
  const frame = document.createElement('iframe');
  const holder = window as { startField?: (page: Document) => void };
  const shown = new Promise<HTMLInputElement>((resolve) => {
    // Called by the page's own script, while it is parsed.
    holder.startField = (page) => {
      expect(page.readyState).toBe('loading');
      const template = document.createElement('template');
      template.innerHTML = text();
      // Made by this page, which has the elements' registry.
      page.body.append(document.importNode(template.content, true));
      const input = page.querySelector('input')!;
      const view = page.defaultView!;
      view.addEventListener('load', () => (input.value = 'hello'));
      view.addEventListener('pageshow', () => resolve(input));
    };
  });
  frame.srcdoc = '<body><script>parent.startField(document)</script>';
  document.body.append(frame);
  const input = await shown;
  delete holder.startField;
  await settle();
  const host = input.closest('uni-text-field') as Host | null;
  expect(host?.value).toBe('hello');
});

/**
 * A real Back, to controls that a script made: these elements come from the
 * outer page. Chromium puts the values back by `pageshow`, the other two leave
 * such controls alone (measured on CI, #585). For controls in the page's own
 * HTML, see `packages/react/src/restored.browser.test.tsx`.
 */
it('after a real Back, fields hold and send what their controls show', async () => {
  const holder = window as { startFields?: (page: Document) => void };
  holder.startFields = (page) => {
    const template = document.createElement('template');
    template.innerHTML = text() + checkbox('', 'name="tick"');
    page
      .querySelector('form')!
      .append(document.importNode(template.content, true));
  };
  const address = (html: string) =>
    URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const frame = document.createElement('iframe');
  const loaded = () =>
    new Promise((resolve) =>
      frame.addEventListener('load', resolve, { once: true }),
    );
  const fields = () => {
    const page = frame.contentDocument!;
    const input = page.querySelector<HTMLInputElement>('uni-text-field input')!;
    const tick = page.querySelector<HTMLInputElement>('uni-checkbox input')!;
    const data = new FormData(page.querySelector('form')!);
    return {
      input,
      tick,
      shown: [input.value, tick.checked],
      held: [
        page.querySelector<Host>('uni-text-field')!.value,
        page.querySelector<Host>('uni-checkbox')!.isSelected,
      ],
      sent: [data.get('field'), data.has('tick')],
    };
  };
  let load = loaded();
  frame.src = address(
    '<!doctype html><form></form><script>parent.startFields(document)</script>',
  );
  document.body.append(frame);
  await load;
  await settle();
  const { input, tick } = fields();
  input.value = 'hello';
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
  tick.click();
  expect(fields().held).toEqual(['hello', true]);

  load = loaded();
  frame.contentWindow!.location.href = address('<!doctype html><p>Next</p>');
  await load;
  await settle();
  load = loaded();
  frame.contentWindow!.history.back();
  await load;
  await settle();
  delete holder.startFields;
  const after = fields();
  if (server.browser === 'chromium') {
    expect(after.shown).toEqual(['hello', true]);
  }
  expect(after.held).toEqual(after.shown);
  expect(after.sent).toEqual(after.shown);
});
