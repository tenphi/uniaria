/**
 * A field in a `<uni-form>` that is moved in the page, alone or with its form
 * (#678): the form holds its value all the while, so nothing is reported, and
 * what shows, the element's `value` and the sent values are as before.
 */

import { afterEach, describe, expect, it } from 'vitest';

import './checkbox';
import './checkbox-group';
import './combobox';
import './date-field';
import './field';
import './file-field';
import './form';
import './number-field';
import './one-time-code-field';
import './radio';
import './radio-group';
import './rating';
import './select';
import './slider';
import './switch';
import './tag-field';
import './text-field';
import './time-field';

afterEach(() => {
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

type Host = HTMLElement & Record<string, unknown>;
interface Tag {
  readonly key: string;
  readonly textValue: string;
}

const list = `<div data-element="Popover"><div data-element="List">
  <div data-element="Option" data-key="a">Apple</div>
  <div data-element="Option" data-key="b">Banana</div></div></div>`;
const segments = [0, 1, 2]
  .map((key) => `<input data-element="Segment" data-key="${key}" />`)
  .join('');
const tagRow = (key: string) => `<div data-element="Tag" data-key="${key}">
  <div data-element="TagCell" data-key="${key}">${key}</div></div>`;
const box = (tag: string, attributes: string, name = '') =>
  `<uni-${tag} ${attributes}><label data-uni="${tag}">
    <input data-element="Input" type="checkbox" ${name} /></label></uni-${tag}>`;

/** Its name, its markup, its own default and the value a person gave it. */
const FIELDS: [string, string, unknown, unknown][] = [
  [
    'tag-field',
    `<uni-tag-field name="f"><div data-uni="tag-field">
      <label data-element="Label">To</label><input data-element="Input" />
      <div data-element="TagList"></div>
      <select data-element="HiddenSelect" name="f"></select></div></uni-tag-field>`,
    ['Ana'],
    ['Ana', 'Cy'],
  ],
  [
    'text-field',
    `<uni-text-field name="f"><div data-uni="text-field"><label data-element="Label">A</label>
      <input data-element="Input" name="f" /></div></uni-text-field>`,
    'Ana',
    'Ben',
  ],
  [
    'number-field',
    `<uni-number-field locale="en-US"><div data-uni="number-field">
      <label data-element="Label">A</label><input data-element="Input" />
      <input type="hidden" data-element="HiddenInput" name="f" /></div></uni-number-field>`,
    1,
    1234,
  ],
  [
    'select',
    `<uni-select name="f"><div data-uni="select"><span data-element="Label">A</span>
      <button type="button" data-element="Trigger"><span data-element="Value"></span></button>
      ${list}<select data-element="HiddenSelect" name="f"></select></div></uni-select>`,
    ['a'],
    ['b'],
  ],
  [
    'combobox',
    `<uni-combobox><div data-uni="combobox"><label data-element="Label">A</label>
      <div data-element="Wrapper"><input data-element="Input" /></div>${list}
      <input data-element="HiddenInput" name="f" /></div></uni-combobox>`,
    ['a'],
    'b',
  ],
  [
    'checkbox-group',
    `<uni-checkbox-group name="f"><div data-uni="checkbox-group" aria-label="A">
      ${box('checkbox', 'value="a"')}${box('checkbox', 'value="b"')}</div></uni-checkbox-group>`,
    ['a'],
    ['b'],
  ],
  ['checkbox', box('checkbox', '', 'name="f"'), false, true],
  ['switch', box('switch', '', 'name="f"'), true, false],
  [
    'radio-group',
    `<uni-radio-group name="f"><div data-uni="radio-group" aria-label="A">
      ${['a', 'b']
        .map(
          (value) => `<uni-radio value="${value}"><label data-uni="radio">
            <input data-element="Input" type="radio" /></label></uni-radio>`,
        )
        .join('')}</div></uni-radio-group>`,
    'a',
    'b',
  ],
  [
    'slider',
    `<uni-slider name="f"><div data-uni="slider"><span data-element="Label">A</span>
      <div data-element="Track"><div data-element="Thumb">
        <input data-element="Input" type="range" /></div></div></div></uni-slider>`,
    20,
    70,
  ],
  [
    'rating',
    `<uni-rating name="f"><div data-uni="rating"><span data-element="Label">A</span>
      ${[1, 2, 3]
        .map(
          (key) => `<span data-element="Star" data-key="${key}">
            <input data-element="Input" data-key="${key}" type="radio" /></span>`,
        )
        .join('')}</div></uni-rating>`,
    1,
    3,
  ],
  [
    'date-field',
    `<uni-date-field locale="en-US"><div data-uni="date-field"><span data-element="Label">A</span>
      <div data-element="Wrapper">${segments}</div>
      <input type="hidden" data-element="HiddenInput" name="f" /></div></uni-date-field>`,
    '2026-01-02',
    '2026-12-26',
  ],
  [
    'time-field',
    `<uni-time-field locale="en-US"><div data-uni="time-field"><span data-element="Label">A</span>
      <div data-element="Wrapper">${segments}</div>
      <input type="hidden" data-element="HiddenInput" name="f" /></div></uni-time-field>`,
    '10:00',
    '18:30',
  ],
  [
    'one-time-code-field',
    `<uni-one-time-code-field length="2"><div data-uni="one-time-code-field">
      <label data-element="Label">A</label><div data-element="Wrapper">
      <span data-element="Slot" data-key="0"></span><span data-element="Slot" data-key="1"></span>
      <input data-element="Input" name="f" /></div></div></uni-one-time-code-field>`,
    '11',
    '22',
  ],
  [
    'file-field',
    `<uni-file-field><div data-uni="file-field"><label data-element="Label">A</label>
      <input data-element="Input" type="file" name="f" /><span data-element="Value"></span></div></uni-file-field>`,
    undefined,
    [new File(['x'], 'x.txt')],
  ],
  [
    'field',
    `<uni-field name="f"><div data-uni="field"><label data-element="Label">A</label>
      <input data-element="Control" name="f" /></div></uni-field>`,
    'Ana',
    'Ben',
  ],
];

const EVENTS = [
  'valuechange',
  'valuecommit',
  'valuecomplete',
  'tagschange',
  'selectedchange',
  'inputchange',
  'inputvaluechange',
  'fileschange',
  'filesreject',
  'openchange',
];

/** All that a person sees or sends of `host`. */
const shown = (host: Element) =>
  [host, ...host.querySelectorAll('*')].map((element) => {
    const { value, checked, files } = element as HTMLInputElement;
    const attributes = [...element.attributes]
      .map((each) => `${each.name}="${each.value}"`)
      .sort();
    const own = element.children.length === 0 ? element.textContent : '';
    return [
      element.localName,
      ...attributes,
      typeof value === 'object' ? JSON.stringify(value) : value,
      checked,
      files?.length,
      own,
    ].join(' ');
  });

const wait = () => new Promise((resolve) => setTimeout(resolve, 60));
const HOW: [string, (host: Element, form: Element) => unknown][] = [
  ['moved', (host) => document.querySelector('section')!.append(host)],
  [
    'taken out and put back later',
    async (host) => {
      const parent = host.parentElement!;
      host.remove();
      await wait();
      parent.append(host);
    },
  ],
  [
    'moved with its form',
    (_host, form) => document.querySelector('aside')!.append(form),
  ],
  [
    'taken out with its form and put back later',
    async (_host, form) => {
      form.remove();
      await wait();
      document.querySelector('aside')!.append(form);
    },
  ],
];

describe.each(HOW)('%s', (_how, run) => {
  it.each(FIELDS)('a %s', async (name, html, own, value) => {
    const template = document.createElement('template');
    template.innerHTML = `<main><uni-form><form data-uni="form"><div>${html}</div>
      <section></section></form></uni-form></main><aside></aside>`;
    const host = template.content.querySelector<Host>(`uni-${name}`)!;
    const isToggle = name === 'checkbox' || name === 'switch';
    if (own !== undefined) {
      host[isToggle ? 'defaultSelected' : 'defaultValue'] = own;
    }
    host.addEventListener('tagschange', (event) => {
      host.querySelector('[data-element="TagList"]')!.innerHTML = (
        event as CustomEvent<readonly Tag[]>
      ).detail
        .map(({ key }) => tagRow(key))
        .join('');
    });
    document.body.append(template.content);
    await settle();
    const form = document.querySelector('uni-form')!;
    form.setValue('f', value);
    await settle();
    const read = () => ({
      value: host[isToggle ? 'isSelected' : 'value'],
      sent: new FormData(document.querySelector('form')!)
        .getAll('f')
        .map((each) => (typeof each === 'string' ? each : each.name)),
      held: form.instance.getState().values,
      shown: shown(host),
    });
    const before = read();
    // A combo box gives the key its form holds as a list.
    expect([before.value].flat()).toEqual([value].flat());
    const events: string[] = [];
    for (const type of EVENTS) {
      host.addEventListener(type, (event) => {
        if (event.target !== host) return;
        events.push(`${type} ${JSON.stringify((event as CustomEvent).detail)}`);
      });
    }
    await run(host, form);
    await settle();
    expect(events).toEqual([]);
    expect(read()).toEqual(before);
  });
});

const tagField = (rows: string) =>
  `<uni-tag-field name="f"><div data-uni="tag-field"><label data-element="Label">To</label>
    <input data-element="Input" /><div data-element="TagList">${rows}</div></div></uni-tag-field>`;
const keysOf = (event: Event) =>
  (event as CustomEvent<readonly Tag[]>).detail.map(({ key }) => key);

it('a tag field that moves to another form reports the tags of that one', async () => {
  document.body.innerHTML = `<uni-form id="one"><form data-uni="form">${tagField(tagRow('Ana'))}</form></uni-form>
    <uni-form id="two"><form data-uni="form"></form></uni-form>`;
  const host = document.querySelector<Host>('uni-tag-field')!;
  const [one, two] = document.querySelectorAll('uni-form');
  await settle();
  one!.setValue('f', ['Ana', 'Cy']);
  two!.setValue('f', ['Dee']);
  await settle();
  const changes: unknown[] = [];
  host.addEventListener('tagschange', (event) => changes.push(keysOf(event)));
  two!.querySelector('form')!.append(host);
  await settle();
  expect(host.value).toEqual(['Dee']);
  expect(changes).toEqual([['Dee']]);
});

it('rows that come after a tag field has connected are its default in a form too', async () => {
  document.body.innerHTML = `<uni-form><form data-uni="form">${tagField('')}</form></uni-form>`;
  const host = document.querySelector<Host>('uni-tag-field')!;
  const form = document.querySelector('uni-form')!;
  const rows = host.querySelector('[data-element="TagList"]')!;
  const held = () => [host.value, form.instance.getState()] as const;
  rows.innerHTML = tagRow('Ana');
  await settle();
  expect(held()).toMatchObject([
    ['Ana'],
    { values: { f: ['Ana'] }, isDirty: false },
  ]);
  // Until the value changes, and a reset goes back to them.
  rows.innerHTML = tagRow('Ana') + tagRow('Bo');
  await settle();
  expect(host.value).toEqual(['Ana', 'Bo']);
  form.setValue('f', ['Cy']);
  await settle();
  rows.innerHTML = tagRow('Cy');
  await settle();
  expect(host.value).toEqual(['Cy']);
  form.reset();
  await settle();
  expect(host.value).toEqual(['Ana', 'Bo']);
});

it('a ticked checkbox that moves to another group leaves its tick behind', async () => {
  const groupOf = (id: string, values: readonly string[]) =>
    `<uni-checkbox-group id="${id}"><div data-uni="checkbox-group" aria-label="A">
      ${values.map((value) => box('checkbox', `value="${value}"`)).join('')}</div></uni-checkbox-group>`;
  document.body.innerHTML = groupOf('one', ['a', 'b']) + groupOf('two', ['c']);
  await settle();
  const [one, two] = ['one', 'two'].map(
    (id) => document.getElementById(id) as Host,
  );
  const moved = one!.querySelector('uni-checkbox')!;
  moved.querySelector('input')!.click();
  await settle();
  two!.firstElementChild!.append(moved);
  await settle();
  expect(one!.value).toEqual(['a']);
  expect(two!.value).toEqual([]);
  expect(moved.querySelector('input')!.checked).toBe(false);
});
