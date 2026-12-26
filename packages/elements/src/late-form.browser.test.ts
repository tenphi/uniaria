/**
 * A form reset that a field hears whichever form it has at that moment: one
 * that comes later, or another one than at its start (#666).
 */

import { afterEach, describe, expect, it } from 'vitest';

import './checkbox';
import './combobox';
import './date-field';
import './file-field';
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

afterEach(() => {
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const each = (count: number, part: (key: number) => string) =>
  Array.from({ length: count }, (_, key) => part(key)).join('');
const input = (attributes = '') =>
  `<input data-element="Input" ${attributes} />`;
const list = `<div data-element="Popover"><div data-element="List">
  <div data-element="Option" data-key="apple">Apple</div>
  <div data-element="Option" data-key="fig">Fig</div></div></div>`;

type Host = HTMLElement & Record<string, unknown>;
interface Kind {
  readonly name: string;
  /** What the root part holds. */
  readonly html: string;
  readonly attributes?: string;
  readonly property?: string;
  readonly changed: unknown;
}

const KINDS: readonly Kind[] = [
  { name: 'slider', html: input('type="range"'), changed: 70 },
  { name: 'text-field', html: input(), changed: 'Ada' },
  { name: 'number-field', html: input(), changed: 7 },
  {
    name: 'checkbox',
    html: input('type="checkbox"'),
    property: 'isSelected',
    changed: true,
  },
  {
    name: 'switch',
    html: input('type="checkbox"'),
    property: 'isSelected',
    changed: true,
  },
  {
    name: 'select',
    html: `<button data-element="Trigger"><span data-element="Value"></span></button>${list}<select data-element="HiddenSelect"></select>`,
    changed: ['fig'],
  },
  { name: 'combobox', html: input() + list, changed: ['fig'] },
  {
    name: 'tag-field',
    html: input(),
    attributes: 'allows-custom-value',
    changed: ['fig'],
  },
  {
    name: 'date-field',
    html: each(
      3,
      (key) => `<input data-element="Segment" data-key="${key}" />`,
    ),
    attributes: 'locale="en-US"',
    changed: '2026-04-05',
  },
  {
    name: 'file-field',
    html: `<label data-element="Trigger">Choose ${input('type="file"')}</label>`,
    changed: [new File(['a'], 'a.txt')],
  },
  {
    name: 'one-time-code-field',
    html:
      each(6, (key) => `<span data-element="Slot" data-key="${key}"></span>`) +
      input(),
    changed: '12',
  },
  {
    name: 'rating',
    html: each(
      5,
      (key) =>
        `<span data-element="Star" data-key="${key + 1}">
          <input data-element="Input" data-key="${key + 1}" type="radio" /></span>`,
    ),
    changed: 3,
  },
];

const formNamed = (id: string) => {
  const form = document.createElement('form');
  form.id = id;
  return form;
};

/** A field in `parent`, changed from its default. */
async function mount(kind: Kind, form?: string, parent: Node = document.body) {
  const box = document.createElement('div');
  box.innerHTML = `<uni-${kind.name} ${kind.attributes ?? ''}><div data-uni="${kind.name}">
      <span data-element="Label">Field</span>${kind.html}</div></uni-${kind.name}>`;
  const host = box.firstElementChild as Host;
  const name = (id: string | null) => {
    for (const control of box.querySelectorAll('input, select')) {
      if (id === null) control.removeAttribute('form');
      else control.setAttribute('form', id);
    }
  };
  if (form) name(form);
  parent.appendChild(box);
  const property = kind.property ?? 'value';
  await settle();
  const initial = host[property];
  const change = async () => {
    host[property] = kind.changed;
    await settle();
    // Uncontrolled again, it keeps the value.
    host[property] = undefined;
    await settle();
    expect(host[property]).toEqual(kind.changed);
  };
  await change();
  return { box, name, change, initial, value: () => host[property] };
}

type Mounted = Awaited<ReturnType<typeof mount>>;

/** Each way to a form, whose `form` is reset then. */
const WAYS: Record<
  string,
  (kind: Kind) => Promise<{ field: Mounted; form: HTMLFormElement }>
> = {
  async 'there from the start'(kind) {
    const form = formNamed('a');
    document.body.append(form);
    return { field: await mount(kind, 'a'), form };
  },
  async 'that comes later'(kind) {
    const field = await mount(kind, 'a');
    const form = formNamed('a');
    document.body.append(form);
    return { field, form };
  },
  async 'named later'(kind) {
    const form = formNamed('a');
    document.body.append(form);
    const field = await mount(kind);
    field.name('a');
    return { field, form };
  },
  async 'named instead of another'(kind) {
    const form = formNamed('b');
    document.body.append(formNamed('a'), form);
    const field = await mount(kind, 'a');
    field.name('b');
    return { field, form };
  },
  async 'around it, once it names no other'(kind) {
    const form = formNamed('b');
    document.body.append(formNamed('a'), form);
    const field = await mount(kind, 'a', form);
    field.name(null);
    return { field, form };
  },
  async 'that moves to a shadow root with it'(kind) {
    const form = formNamed('b');
    document.body.append(form);
    const field = await mount(kind, undefined, form);
    const host = document.body.appendChild(document.createElement('div'));
    host.attachShadow({ mode: 'open' }).append(form);
    return { field, form };
  },
  async 'that moves to another document with it'(kind) {
    const form = formNamed('b');
    document.body.append(form);
    const field = await mount(kind, undefined, form);
    const frame = document.body.appendChild(document.createElement('iframe'));
    frame.contentDocument!.body.append(form);
    return { field, form };
  },
  async 'that it moves into'(kind) {
    const form = formNamed('b');
    document.body.append(formNamed('a'), form);
    const field = await mount(kind);
    form.append(field.box);
    return { field, form };
  },
};

describe.each(KINDS)('$name', (kind) => {
  it.each(Object.entries(WAYS))('resets with a form %s', async (_, way) => {
    const { field, form } = await way(kind);
    await settle();
    if (field.value() === field.initial) await field.change();
    form.reset();
    await settle();
    expect(field.value()).toEqual(field.initial);
  });

  it('keeps its value as a form that it had is reset', async () => {
    const old = formNamed('a');
    document.body.append(old, formNamed('b'));
    const field = await mount(kind, 'a');
    field.name('b');
    await settle();
    old.reset();
    await settle();
    expect(field.value()).toEqual(kind.changed);
  });
});

describe('what a field does as a form that comes later is submitted', () => {
  it('a number that is still being typed is in it', async () => {
    const field = await mount(
      KINDS.find(({ name }) => name === 'number-field')!,
      'a',
    );
    const form = formNamed('a');
    document.body.append(form);
    const control = field.box.querySelector('input')!;
    control.focus();
    control.value = '12';
    control.dispatchEvent(new InputEvent('input', { bubbles: true }));
    const seen: unknown[] = [];
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      seen.push(field.value());
    });
    form.requestSubmit();
    expect(seen).toEqual([12]);
  });

  it.each(['checkbox', 'radio'])(
    'a %s that is disabled but takes focus is not',
    async (type) => {
      const box = document.createElement('div');
      const [open, close] =
        type === 'radio'
          ? [
              '<uni-radio-group name="pick" default-value="a"><div data-uni="radio-group">',
              '</div></uni-radio-group>',
            ]
          : ['', ''];
      box.innerHTML = `${open}<uni-${type} value="a" disabled focusable-when-disabled>
        <label data-uni="${type}">
          <input data-element="Input" type="${type}" name="pick" form="a" checked />
          <span data-element="Label">A</span></label></uni-${type}>${close}`;
      document.body.append(box);
      await settle();
      const form = formNamed('a');
      document.body.append(form);
      const control = box.querySelector('input')!;
      expect([control.checked, control.disabled]).toEqual([true, false]);
      expect(new FormData(form).getAll('pick')).toEqual([]);
    },
  );
});
