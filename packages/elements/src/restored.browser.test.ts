/**
 * What the browser puts back after Back, when that comes after the page's
 * components started (#583): Chromium restores its form controls a few
 * milliseconds after `DOMContentLoaded`, with no event. The page here says
 * that somebody came back to it, and the test writes the controls as Chromium
 * does. The last test really goes back.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { server } from 'vitest/browser';

import { comeBack, goBackTo } from '../../core/src/dom/restored.fixture';

import './checkbox';
import './checkbox-group';
import './field';
import './form';
import './number-field';
import './radio';
import './radio-group';
import './rating';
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

/** Starts `html` in a page after Back; `restore` puts its values back. */
async function loadingPage(html: string, type?: 'back_forward' | 'navigate') {
  const restore = comeBack(type);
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
    restore,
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
const radios = (checked = '') =>
  `<uni-radio-group name="field"><div data-uni="radio-group">
    ${['free', 'pro']
      .map(
        (value) => `<uni-radio value="${value}"><label data-uni="radio">
          <input data-element="Input" type="radio" ${value === checked ? 'checked' : ''} />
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
  const page = await loadingPage(group());
  page.host.defaultValue = ['mail'];
  await settle();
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

it.each([
  ['', 'pro'],
  ['free', 'pro'],
  ['pro', 'free'],
])(
  'a radio group whose markup checks "%s" takes "%s"',
  async (checked, picked) => {
    const page = await loadingPage(radios(checked));
    const input = page.control(`uni-radio[value="${picked}"] input`);
    await page.restore(() => (input.checked = true));
    expect(page.host.value).toBe(picked);
    expect(page.submitted()).toEqual([picked]);
    expect(page.changes).toEqual([[picked, 'press']]);
  },
);

it.each(['', 'default-value="2"'])(
  'a rating with "%s" takes the star that was picked',
  async (attributes) => {
    const page = await loadingPage(
      `<uni-rating name="field" ${attributes}><div data-uni="rating">
        <span data-element="Label">Quality</span>
        ${[1, 2, 3]
          .map(
            (star) => `<span data-element="Star" data-key="${star}">
              <input data-element="Input" data-key="${star}" type="radio" /></span>`,
          )
          .join('')}
      </div></uni-rating>`,
    );
    const input = page.control('input[data-key="3"]');
    await page.restore(() => (input.checked = true));
    expect(page.host.value).toBe(3);
    expect(page.submitted()).toEqual(['3']);
    expect(page.changes).toEqual([[3, 'press']]);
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

it('a field settles and is checked once, also as the window gets focus after it', async () => {
  const page = await loadingPage(
    `<uni-form><form data-uni="form" novalidate>
      <uni-number-field name="seats" default-value="1"><div data-uni="number-field">
        <label data-element="Label">Seats</label><input data-element="Input" />
        <input data-element="HiddenInput" type="hidden" /></div></uni-number-field>
      ${text()}</form></uni-form>`,
  );
  const number = page.control<Host>('uni-number-field');
  const name = page.control<Host>('uni-text-field');
  const reports: unknown[] = [];
  for (const field of [number, name]) {
    // Checked on every change, so a second one can't hide.
    field.validationTrigger = 'change';
    field.validate = (value: unknown) => void reports.push(['check', value]);
    field.addEventListener('valuechange', (event) => {
      reports.push(['report', (event as CustomEvent).detail]);
    });
  }
  await page.restore(() => {
    number.querySelector('input')!.value = '7';
    name.querySelector('input')!.value = 'Ann';
  });
  window.dispatchEvent(new FocusEvent('focus'));
  await settle();
  const once = (value: unknown) => [
    ['report', value],
    ['check', value],
  ];
  const of = (value: unknown) =>
    reports.filter((each) => (each as unknown[])[1] === value);
  expect(of(7)).toHaveLength(2);
  expect(of(7)).toEqual(expect.arrayContaining(once(7)));
  expect(of('Ann')).toEqual(expect.arrayContaining(once('Ann')));
  expect(reports).toHaveLength(4);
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

it('a tag field that a person types into just then sends what it shows', async () => {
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
  const typed = page.control('input');
  await page.restore(
    () => (hidden.options[1]!.selected = false),
    () => {
      typed.value = 'c';
      typed.dispatchEvent(new InputEvent('input', { bubbles: true }));
    },
  );
  expect(page.host.value).toEqual(['ana', 'bo']);
  expect(page.submitted()).toEqual(['ana', 'bo']);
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
    for (const html of [
      text(attribute),
      checkbox(attribute),
      radios().replace('<uni-radio-group', `<uni-radio-group ${attribute}`),
      // A radio alone can be disabled, and only its group read-only.
      radios().replace('<uni-radio ', '<uni-radio disabled '),
    ]) {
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

it('what a person changes once the values are back wins', async () => {
  for (const isWritten of [true, false]) {
    const page = await loadingPage(text());
    const input = page.control('input');
    await page.restore(
      () => (input.value = 'old'),
      () => {
        input.value = 'typed';
        input.dispatchEvent(new InputEvent('input', { bubbles: true }));
        // Also where the page put the old text there once more.
        if (isWritten) input.value = 'old';
      },
    );
    expect(page.host.value).toBe('typed');
    expect(input.value).toBe('typed');
    expect(page.changes).toEqual([['typed', 'input']]);
  }
});

it("a default that a script sets isn't the person's change", async () => {
  const page = await loadingPage(
    `<uni-form><form data-uni="form" novalidate>${text()}
      ${radios('free').replace('name="field"', 'name="plan"')}</form></uni-form>`,
  );
  page.host.defaultValues = { field: 'ann@home.com', plan: 'free' };
  await settle();
  const input = page.control('uni-text-field input');
  const pro = page.control('uni-radio[value="pro"] input');
  await page.restore(() => {
    input.value = 'bob@work.com';
    pro.checked = true;
  });
  expect(page.submitted()).toEqual(['bob@work.com']);
  expect(page.submitted('plan')).toEqual(['pro']);
  expect(page.control<Host>('uni-text-field').value).toBe('bob@work.com');
  expect(page.control<Host>('uni-radio-group').value).toBe('pro');
});

const nativeSelect = (attributes = '') =>
  `<uni-field name="field"><div data-uni="field"><label data-element="Label">Country</label>
    <select data-element="Control" ${attributes}><option value="de">DE</option>
    <option value="fr">FR</option></select></div></uni-field>`;
/** Its options come from the server: others, in another order. */
const loadOptions = (control: HTMLSelectElement) => {
  control.innerHTML =
    '<option>us</option><option>fr</option><option>de</option>';
};

it.each(['navigate', 'back_forward'] as const)(
  'options that come late are no choice (%s)',
  async (type) => {
    const page = await loadingPage(
      `<uni-form><form data-uni="form" novalidate>${nativeSelect()}</form></uni-form>`,
      type,
    );
    page.host.defaultValues = { field: 'de' };
    await settle();
    const control = page.control<HTMLSelectElement>('select');
    const changes = vi.fn();
    page.host.addEventListener('valueschange', changes);
    await page.restore(
      () => undefined,
      () => loadOptions(control),
    );
    window.dispatchEvent(new Event('pageshow'));
    await settle();
    const { instance } = page.host as unknown as {
      instance: { getState(): { values: unknown; isDirty: boolean } };
    };
    expect(instance.getState()).toMatchObject({
      values: { field: 'de' },
      isDirty: false,
    });
    expect(changes).not.toHaveBeenCalled();
  },
);

const manySelect = select('selection-mode="multiple"');
const optionsOf = (...keys: readonly string[]) =>
  keys.map((key) => ({ key, name: key }));

it.each(['navigate', 'back_forward'] as const)(
  "a multiple select keeps its keys' order while its options come (%s)",
  async (type) => {
    const page = await loadingPage(manySelect, type);
    Object.assign(page.host, {
      items: [],
      getKey: (item: { key: string }) => item.key,
      getTextValue: (item: { name: string }) => item.name,
      defaultValue: ['banana', 'apple'],
    });
    await settle();
    await page.restore(
      () => undefined,
      () => (page.host.items = optionsOf('apple', 'banana')),
    );
    window.dispatchEvent(new Event('pageshow'));
    await settle();
    expect(page.host.value).toEqual(['banana', 'apple']);
    expect(page.changes).toEqual([]);
  },
);

it('a single select can come back empty, but not for an option on its way', async () => {
  for (const [key, held] of [
    ['apple', []],
    ['kiwi', ['kiwi']],
  ] as const) {
    document.body.replaceChildren();
    const page = await loadingPage(select());
    page.host.defaultValue = [key];
    await settle();
    const hidden = page.control<HTMLSelectElement>('select');
    await page.restore(() => (hidden.selectedIndex = 0));
    expect(page.host.value).toEqual(held);
    expect(page.submitted()).toEqual(held.length > 0 ? ['kiwi'] : ['']);
  }
});

it.each([
  ['one', '', ['apple'], ['banana'], ['apple']],
  [
    'several',
    'selection-mode="multiple"',
    ['apple'],
    ['banana', 'cherry'],
    ['cherry'],
  ],
])(
  'a select of %s takes no option that is disabled by now',
  async (_name, attributes, first, held, expected) => {
    const page = await loadingPage(
      select(`disabled-keys='["banana"]' ${attributes}`).replace(
        '</div></div>',
        '<div data-element="Option" data-key="cherry">Cherry</div></div></div>',
      ),
    );
    page.host.defaultValue = first;
    await settle();
    const hidden = page.control<HTMLSelectElement>('select');
    await page.restore(() => {
      for (const option of hidden.options) {
        option.selected = held.includes(option.value);
      }
    });
    expect(page.host.value).toEqual(expected);
    expect(page.submitted()).toEqual(expected);
    expect(page.changes).toEqual(
      expected[0] === first[0] ? [] : [[expected, 'input']],
    );
  },
);

it('a locked checkbox of a group keeps its state', async () => {
  const page = await loadingPage(
    group().replace('value="mail"', 'value="mail" readonly'),
  );
  page.host.defaultValue = ['mail'];
  await settle();
  const inputs = [...page.host.querySelectorAll('input')];
  await page.restore(() => {
    inputs[0]!.checked = false;
    inputs[1]!.checked = true;
  });
  expect(page.host.value).toEqual(['mail', 'sms']);
  expect(inputs.map((input) => input.checked)).toEqual([true, true, false]);
});

it.each(['disabled', 'readonly'])(
  'a %s field around a native control keeps its value',
  async (attribute) => {
    const page = await loadingPage(
      nativeSelect().replace('<uni-field', `<uni-field ${attribute}`),
    );
    page.host.value = 'de';
    await settle();
    const control = page.control<HTMLSelectElement>('select');
    await page.restore(() => (control.value = 'fr'));
    expect(page.changes).toEqual([]);
    expect(control.value).toBe('de');
  },
);

it('a field compares what it writes: a BigInt is no JSON', async () => {
  const page = await loadingPage(
    `<uni-field><div data-uni="field"><label data-element="Label">Id</label>
      <input data-element="Control" name="field" /></div></uni-field>`,
  );
  page.host.value = 10n;
  await settle();
  const input = page.control('input');
  expect(input.value).toBe('10');
  await page.restore(() => (input.value = '12'));
  expect(page.changes).toEqual([['12', 'input']]);
});

it('several errors that this finds are shown, and none interrupts', async () => {
  const page = await loadingPage(
    `<uni-form><form data-uni="form" novalidate>${['a', 'b']
      .map((name) =>
        checkbox('', `name="${name}"`)
          .replace('<label data-uni', '<div data-uni')
          .replace(
            '</label>',
            '<p data-element="Error">Not this one</p></div>',
          ),
      )
      .join('')}</form></uni-form>`,
  );
  const boxes = [...page.host.querySelectorAll<Host>('uni-checkbox')];
  for (const box of boxes) box.validate = () => 'Not this one';
  await page.restore(() => {
    for (const box of boxes) box.querySelector('input')!.checked = true;
  });
  await settle();
  for (const box of boxes) {
    expect(box.querySelector('input')!.getAttribute('aria-invalid')).toBe(
      'true',
    );
  }
  // Longer than a new announcer waits before its first message.
  await new Promise((resolve) => setTimeout(resolve, 400));
  const said = document.querySelectorAll(
    '[data-uni-live-announcer] [aria-live="assertive"] > *',
  );
  expect(said).toHaveLength(0);
});

it('fields that nobody controls are all done in one task', async () => {
  const page = await loadingPage(
    `<form>${text()}${text().replace('"field"', '"other"')}</form>`,
  );
  const order: string[] = [];
  page.host.addEventListener('valuechange', () => {
    order.push('change');
    setTimeout(() => order.push('task'));
  });
  await page.restore(() => {
    for (const input of page.host.querySelectorAll('input')) {
      input.value = 'hello';
    }
  });
  expect(order).toEqual(['change', 'change', 'task', 'task']);
});

it('a control that throws leaves the others alone', async () => {
  const onError = vi.fn((event: ErrorEvent) => event.preventDefault());
  window.addEventListener('error', onError);
  const page = await loadingPage(
    `<form>${text().replace('"field"', '"broken"')}${text()}</form>`,
  );
  const [broken, whole] = [...page.host.querySelectorAll('input')];
  await page.restore(
    () => (whole!.value = 'hello'),
    () =>
      Object.defineProperty(broken, 'value', {
        get() {
          throw new Error('gone');
        },
      }),
  );
  window.removeEventListener('error', onError);
  expect(onError).toHaveBeenCalled();
  expect(
    (whole!.closest('uni-text-field') as unknown as Host | null)?.value,
  ).toBe('hello');
});

it('listens to nothing in a page that nobody came back to', async () => {
  const add = vi.spyOn(window, 'addEventListener');
  const restore = comeBack('navigate');
  document.body.innerHTML = text() + checkbox();
  await settle();
  const types = add.mock.calls.map(([type]) => type);
  add.mockRestore();
  expect(types).not.toContain('pageshow');
  expect(types).not.toContain('DOMContentLoaded');
  await restore(() => undefined);
});

it('works in a window that tells nothing about its navigation, as in jsdom', async () => {
  const restore = comeBack();
  vi.spyOn(performance, 'getEntriesByType').mockRestore();
  Object.defineProperty(performance, 'getEntriesByType', {
    value: undefined,
    configurable: true,
  });
  const onError = vi.fn((event: ErrorEvent) => event.preventDefault());
  window.addEventListener('error', onError);
  try {
    document.body.innerHTML = text('default-value="Ann"');
    await settle();
    expect(document.querySelector('input')!.value).toBe('Ann');
  } finally {
    delete (performance as Partial<Performance>).getEntriesByType;
    window.removeEventListener('error', onError);
  }
  expect(onError).not.toHaveBeenCalled();
  await restore(() => undefined);
});

/**
 * A real Back, to controls that a script made: these elements come from the
 * outer page. Chromium puts the values back right after `DOMContentLoaded`,
 * the other two leave such controls alone (measured on CI, #585). For controls
 * in the page's own HTML, see `packages/react/src/restored.browser.test.tsx`.
 */
it('after a real Back, fields hold and send what their controls show, before the page has loaded', async () => {
  const holder = window as { startFields?: (page: Document) => void };
  holder.startFields = (page) => {
    const template = document.createElement('template');
    template.innerHTML = text() + checkbox('', 'name="tick"');
    page
      .querySelector('form')!
      .append(document.importNode(template.content, true));
  };
  const read = (page: Document) => {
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
  const { page, finishLoading } = await goBackTo(
    '<form></form><script>parent.startFields(document)</script>',
    async (first) => {
      const { input, tick } = read(first);
      input.value = 'hello';
      input.dispatchEvent(new InputEvent('input', { bubbles: true }));
      tick.click();
      expect(read(first).held).toEqual(['hello', true]);
    },
  );
  delete holder.startFields;
  if (server.browser === 'chromium') {
    expect(page.readyState).not.toBe('complete');
  }
  const check = () => {
    const after = read(page);
    if (server.browser === 'chromium') {
      expect(after.shown).toEqual(['hello', true]);
    }
    expect(after.held).toEqual(after.shown);
    expect(after.sent).toEqual(after.shown);
  };
  check();
  // A hover makes the fields write their controls again.
  for (const control of page.querySelectorAll('input')) {
    control.dispatchEvent(
      new PointerEvent('pointerenter', { pointerType: 'mouse' }),
    );
    control.focus();
  }
  await settle();
  check();
  await finishLoading();
  check();
});

/**
 * What a component does between the browser's restore and UniAria's look at
 * it: each makes the binder write the old value over what came back.
 */
const MEANWHILE = {
  'a hover': (page: HTMLElement) => {
    for (const each of page.querySelectorAll('label, input, button, select')) {
      for (const type of ['pointerover', 'pointerenter']) {
        each.dispatchEvent(
          new PointerEvent(type, {
            bubbles: type === 'pointerover',
            pointerType: 'mouse',
          }),
        );
      }
    }
  },
  focus: (page: HTMLElement) => {
    for (const each of page.querySelectorAll<HTMLElement>('input, select')) {
      each.focus();
    }
    (document.activeElement as HTMLElement | null)?.blur();
  },
  'new props': (page: HTMLElement) => {
    for (const each of page.querySelectorAll<Host>('*')) {
      // Any prop: what is written again is the same.
      if (each.localName.startsWith('uni-')) each.isRequired = true;
    }
  },
} as const;

describe.each(Object.keys(MEANWHILE) as (keyof typeof MEANWHILE)[])(
  '%s before the look at what came back',
  (name) => {
    const tick = (index: number) => (page: HTMLElement) => {
      page.querySelectorAll('input')[index]!.checked = true;
    };
    it.each([
      ['a checkbox', checkbox(), tick(0), 'isSelected', true],
      ['a radio after the default', radios('free'), tick(1), 'value', 'pro'],
      ['a radio before the default', radios('pro'), tick(0), 'value', 'free'],
      [
        'a group of checkboxes',
        group(),
        (page: HTMLElement) => {
          tick(0)(page);
          tick(2)(page);
        },
        'value',
        ['mail', 'push'],
      ],
      [
        'a select',
        select(),
        (page: HTMLElement) => {
          page.querySelector('select')!.value = 'banana';
        },
        'value',
        ['banana'],
      ],
      [
        'a slider',
        slider('40'),
        (page: HTMLElement) => {
          page.querySelector('input')!.value = '45';
        },
        'value',
        45,
      ],
      [
        'a text',
        text(),
        (page: HTMLElement) => {
          page.querySelector('input')!.value = 'hello';
        },
        'value',
        'hello',
      ],
      [
        'a native select in a form',
        `<uni-form><form data-uni="form" novalidate>${nativeSelect()}</form></uni-form>`,
        (page: HTMLElement) => {
          page.querySelector('select')!.value = 'fr';
        },
        'value',
        'fr',
      ],
    ])('%s is taken once', async (_field, html, restore, prop, expected) => {
      const page = await loadingPage(html);
      const field = html.includes('<uni-form')
        ? page.control<Host>('uni-field')
        : page.host;
      const reports: unknown[] = [];
      for (const type of ['valuechange', 'selectedchange']) {
        field.addEventListener(type, (event) => {
          if (event.target === field) {
            reports.push((event as CustomEvent).detail);
          }
        });
      }
      await page.restore(
        () => restore(page.host),
        () => MEANWHILE[name](page.host.parentElement!),
      );
      expect(field[prop]).toEqual(expected);
      expect(reports).toEqual([expected]);
    });
  },
);

it('a select whose options change just then takes what came back', async () => {
  const page = await loadingPage(select());
  Object.assign(page.host, {
    items: optionsOf('apple', 'banana'),
    getKey: (item: { key: string }) => item.key,
    getTextValue: (item: { name: string }) => item.name,
  });
  await settle();
  const hidden = page.control<HTMLSelectElement>('select');
  await page.restore(
    () => (hidden.value = 'banana'),
    () => (page.host.items = optionsOf('apple', 'banana', 'cherry')),
  );
  expect(page.host.value).toEqual(['banana']);
  expect(page.changes).toEqual([[['banana'], 'input']]);
});

it('a field that waits for its turn keeps what came back through a hover', async () => {
  const page = await loadingPage(
    `<form>${text()}${group().replace('name="field"', 'name="group"')}</form>`,
  );
  const first = page.control<Host>('uni-text-field');
  // Its owner refuses, so the group waits.
  first.value = 'fixed';
  await settle();
  const boxes = page.control<Host>('uni-checkbox-group');
  await page.restore(
    () => {
      first.querySelector('input')!.value = 'old';
      for (const box of boxes.querySelectorAll('input')) box.checked = true;
    },
    () => setTimeout(() => MEANWHILE['a hover'](boxes), 30),
  );
  await new Promise((resolve) => setTimeout(resolve, 150));
  expect(boxes.value).toEqual(['mail', 'sms', 'push']);
});

it('a hover before the values are back hides none that comes after it', async () => {
  const page = await loadingPage(checkbox());
  const input = page.control('input');
  const hover = () => MEANWHILE['a hover'](page.host.parentElement!);
  await page.restore(() => {
    hover();
    // In a later run of code, as the browser's.
    void Promise.resolve()
      .then(() => undefined)
      .then(() => {
        input.checked = true;
        hover();
      });
  });
  expect(page.host.isSelected).toBe(true);
});

it('listens to nothing any more once it is done', async () => {
  const open = new Map<string, number>();
  const count = (step: number) => (type: string) => {
    open.set(type, (open.get(type) ?? 0) + step);
  };
  const add = vi.spyOn(window, 'addEventListener');
  const remove = vi.spyOn(window, 'removeEventListener');
  const page = await loadingPage(text());
  page.host.value = 'fixed';
  await settle();
  const input = page.control('input');
  await page.restore(() => (input.value = 'old'));
  // The time an owner that refuses has.
  await new Promise((resolve) => setTimeout(resolve, 120));
  for (const [type] of add.mock.calls) count(1)(type);
  for (const [type] of remove.mock.calls) count(-1)(type);
  for (const type of ['input', 'change', 'pageshow']) {
    expect([type, open.get(type)]).toEqual([type, 0]);
  }
});

it('text typed after a hover wins over what came back', async () => {
  const page = await loadingPage(text());
  page.host.value = 'fixed';
  await settle();
  const input = page.control('input');
  await page.restore(
    () => (input.value = 'old'),
    () => {
      MEANWHILE['a hover'](page.host.parentElement!);
      input.focus();
      input.value = 'new';
      input.dispatchEvent(new InputEvent('input', { bubbles: true }));
    },
  );
  await settle();
  expect(input.value).toBe('new');
  expect(page.changes).toEqual([['new', 'input']]);
});

it('a radio that joins checked takes nothing from the one that came back', async () => {
  const page = await loadingPage(radios());
  page.host.defaultValue = 'free';
  await settle();
  const picked = page.control('uni-radio[value="pro"] input');
  await page.restore(
    () => (picked.checked = true),
    () =>
      page.host.firstElementChild!.insertAdjacentHTML(
        'beforeend',
        `<uni-radio value="late"><label data-uni="radio">
          <input data-element="Input" type="radio" checked /></label></uni-radio>`,
      ),
  );
  await settle();
  expect(page.host.value).toBe('pro');
  expect(page.submitted()).toEqual(['pro']);
});

describe('an element that moves before the values are read', () => {
  const OWN: [string, string, (page: ParentNode) => void, unknown][] = [
    [
      'a text field',
      text(),
      (page) => (page.querySelector('input')!.value = 'hello'),
      'hello',
    ],
    [
      'a checkbox',
      checkbox(),
      (page) => (page.querySelector('input')!.checked = true),
      true,
    ],
    [
      'a radio group',
      radios('free'),
      (page) => (page.querySelectorAll('input')[1]!.checked = true),
      'pro',
    ],
    [
      'a checkbox group',
      group(),
      (page) => (page.querySelectorAll('input')[1]!.checked = true),
      ['sms'],
    ],
    [
      'a select',
      select(),
      (page) =>
        (page.querySelector<HTMLSelectElement>('select')!.value = 'banana'),
      ['banana'],
    ],
    [
      'a slider',
      slider('40'),
      (page) => (page.querySelector('input')!.value = '45'),
      45,
    ],
    [
      'a native control',
      `<uni-field name="field"><div data-uni="field">
        <input data-element="Control" /></div></uni-field>`,
      (page) => (page.querySelector('input')!.value = 'hello'),
      'hello',
    ],
  ];
  const valueOf = (host: Host) =>
    host.localName === 'uni-checkbox' ? host.isSelected : host.value;
  const MOVES: [string, (host: Host) => unknown][] = [
    [
      'out of the page while they are',
      async (host) => {
        const parent = host.parentElement!;
        host.remove();
        await new Promise((resolve) => setTimeout(resolve, 20));
        parent.append(host);
      },
    ],
    ['at once', (host) => host.parentElement!.append(host)],
    [
      'a microtask later',
      async (host) => {
        const parent = host.parentElement!;
        host.remove();
        await Promise.resolve();
        parent.append(host);
      },
    ],
    [
      'after another write',
      async (host) => {
        host.setAttribute('invalid', '');
        await Promise.resolve();
        host.parentElement!.append(host);
      },
    ],
  ];
  for (const [how, move] of MOVES) {
    it.each(OWN)(`%s, ${how}`, async (_name, html, write, value) => {
      const page = await loadingPage(html);
      await page.restore(
        () => write(page.host),
        () => void move(page.host),
      );
      expect(valueOf(page.host)).toEqual(value);
      expect(page.changes).toHaveLength(1);
      // Once: a later move asks for nothing.
      page.host.remove();
      document.querySelector('form')!.append(page.host);
      await settle();
      expect(valueOf(page.host)).toEqual(value);
      expect(page.changes).toHaveLength(1);
    });
  }

  it('one whose owner set another value meanwhile keeps that', async () => {
    const page = await loadingPage(text());
    await page.restore(
      () => (page.control('input').value = 'hello'),
      () => {
        const { host } = page;
        host.remove();
        setTimeout(() => {
          host.value = 'mine';
          document.querySelector('form')!.append(host);
        }, 20);
      },
    );
    expect(page.host.value).toBe('mine');
    expect(page.control('input').value).toBe('mine');
    expect(page.changes).toEqual([]);
  });
});
