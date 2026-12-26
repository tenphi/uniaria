/**
 * Fields, buttons and combo boxes say that focus left as their element goes
 * with it (#679): moved or removed, by the page or by their own handler.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';
import './autocomplete';
import './button';
import './checkbox';
import './combobox';
import './file-field';
import './form';
import './number-field';
import './one-time-code-field';
import './radio';
import './radio-group';
import './switch';
import './text-field';
import './toggle-button';
import './tree';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

const field = (name: string) =>
  `<uni-${name} id="host" name="f"><div data-uni="${name}"><label data-element="Label">L</label>
  <div data-element="Wrapper"><input data-element="Input" data-focus /></div></div></uni-${name}>`;
const toggle = (name: string) =>
  `<uni-${name} id="host"><label data-uni="${name}"><input data-element="Input" data-focus />L</label></uni-${name}>`;
const CODE = field('one-time-code-field').replace(
  '<input',
  '<span data-element="Slot" data-key="0"></span><input',
);
const RADIO = `<uni-radio-group><div data-uni="radio-group" aria-label="G">${toggle(
  'radio',
).replace('id="host"', 'id="host" value="a"')}</div></uni-radio-group>`;

/** Name, markup, the key that has it report, and the event it reports. */
const OWN: [string, string, string, string][] = [
  [
    'Button',
    '<uni-button id="host"><button data-uni="button" data-focus>B</button></uni-button>',
    'Enter',
    'press',
  ],
  [
    'ToggleButton',
    '<uni-toggle-button id="host"><button data-uni="toggle-button" data-focus>B</button></uni-toggle-button>',
    'Enter',
    'selectedchange',
  ],
  ['Checkbox', toggle('checkbox'), 'Space', 'selectedchange'],
  ['Switch', toggle('switch'), 'Space', 'selectedchange'],
  ['Radio', RADIO, 'Space', 'valuechange'],
  ['TextField', field('text-field'), '1', 'valuechange'],
  ['NumberField', field('number-field'), 'ArrowUp', 'valuechange'],
  ['OneTimeCodeField', CODE, '1', 'valuechange'],
];

const LIST = `<div data-element="List" aria-label="O"><div data-element="Option" data-key="apple">Apple</div>
  <div data-element="Option" data-key="pear">Pear</div></div>`;
const COMBOBOX = `<uni-combobox id="host" allows-custom-value><div data-uni="combobox"><label data-element="Label">F</label>
  <div data-element="Wrapper"><input data-element="Input" data-focus /></div>
  <div data-element="Popover">${LIST}</div></div></uni-combobox>`;
const AUTOCOMPLETE = `<uni-autocomplete id="host"><div data-uni="autocomplete"><input data-element="Input" aria-label="F" data-focus />
  ${LIST}</div></uni-autocomplete>`;
const inTree = (html: string) =>
  `<uni-tree><div data-uni="tree" aria-label="T"><div data-element="Item" data-key="x">x ${html}</div></div></uni-tree>`;

type Host = HTMLElement & { value: unknown };

async function show(html: string) {
  document.body.innerHTML = `<main>${html}</main><section></section>`;
  await settle();
  const host = document.getElementById('host') as Host;
  const changes: unknown[] = [];
  host.addEventListener('focuschange', (event) => {
    if (event.target === host) changes.push((event as CustomEvent).detail);
  });
  const target = host.querySelector<HTMLElement>('[data-focus]')!;
  const go = (how: string) => {
    if (how === 'moved') document.querySelector('section')!.append(host);
    else host.remove();
  };
  target.focus();
  await settle();
  return { host, target, changes, go };
}

describe.each(['moved', 'removed'])('%s by its own handler', (how) => {
  it.each(OWN)('a %s says that focus left', async (_name, html, key, type) => {
    const { target, changes, go } = await show(html);
    let isDone = false;
    document.querySelector('main')!.addEventListener(type, () => {
      if (isDone) return;
      isDone = true;
      go(how);
    });
    await keyboard.press(key as 'Enter');
    await settle();
    expect(isDone).toBe(true);
    expect(document.activeElement).toBe(document.body);
    expect(changes).toEqual([true, false]);
    if (how === 'removed') return;
    // It started again where it is now, and reports as before.
    target.focus();
    await settle();
    target.blur();
    await settle();
    expect(changes).toEqual([true, false, true, false]);
  });

  it('a FileField says that focus left', async () => {
    const { host, target, changes, go } = await show(field('file-field'));
    host.addEventListener('valuechange', () => go(how), { once: true });
    const files = new DataTransfer();
    files.items.add(new File(['a'], 'a.txt'));
    (target as HTMLInputElement).files = files.files;
    target.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    expect(changes).toEqual([true, false]);
  });
});

describe.each(['moved', 'removed'])('%s by the page', (how) => {
  it.each([
    ['a Combobox in a Tree row', inTree(COMBOBOX)],
    ['an Autocomplete in a Tree row', inTree(AUTOCOMPLETE)],
    ['a Combobox', COMBOBOX],
    ['a TextField', field('text-field')],
  ])('%s says that focus left', async (_name, html) => {
    const { target, changes, go } = await show(html);
    go(how);
    await settle();
    expect(changes).toEqual([true, false]);
    if (how === 'removed') return;
    target.focus();
    await settle();
    target.blur();
    await settle();
    expect(changes).toEqual([true, false, true, false]);
  });

  it('a Combobox in a Tree row settles nothing', async () => {
    const { host, target, changes, go } = await show(inTree(COMBOBOX));
    const values: unknown[] = [];
    host.addEventListener('valuechange', (event) =>
      values.push((event as CustomEvent).detail),
    );
    await keyboard.press('z');
    await keyboard.press('q');
    await settle();
    go(how);
    await settle();
    expect(changes).toEqual([true, false]);
    expect(values).toEqual([]);
    expect((target as HTMLInputElement).value).toBe('zq');
    if (how === 'removed') return;
    // Left for real, it settles as ever.
    target.focus();
    await settle();
    target.blur();
    await settle();
    expect(values).toEqual([['zq']]);
  });
});

it('a field that is put back with focus by its own handler still has it', async () => {
  const { host, target, changes } = await show(field('text-field'));
  host.addEventListener(
    'valuechange',
    () => {
      document.querySelector('section')!.append(host);
      target.focus();
    },
    { once: true },
  );
  await keyboard.press('1');
  await settle();
  expect(document.activeElement).toBe(target);
  expect(changes.at(-1)).toBe(true);
  target.blur();
  await settle();
  expect(changes.at(-1)).toBe(false);
});

it('a field whose form holds a value already reports the same', async () => {
  document.body.innerHTML = `<main><uni-form><form data-uni="form">${field('text-field')}<section></section></form></uni-form></main>`;
  const form = document.querySelector('uni-form') as HTMLElement & {
    setValue?(name: string, value: unknown): void;
    defaultValues?: unknown;
  };
  form.defaultValues = { f: 'given' };
  await settle();
  const host = document.getElementById('host')!;
  const input = host.querySelector('input')!;
  const changes: unknown[] = [];
  host.addEventListener('focuschange', (event) =>
    changes.push((event as CustomEvent).detail),
  );
  host.addEventListener(
    'valuechange',
    () => document.querySelector('section')!.append(host),
    { once: true },
  );
  input.focus();
  await settle();
  await keyboard.press('End');
  await keyboard.press('1');
  await settle();
  expect(changes).toEqual([true, false]);
  expect(input.value).toBe('given1');
});

describe.each(['moved', 'removed'])('%s by what it does on focus', (how) => {
  // The first focus makes a Button's interactions, unless a mouse came before.
  it.each(OWN)('a %s says that focus left', async (_name, html) => {
    document.body.innerHTML = `<main style="padding: 300px">${html}</main><section style="padding: 300px"></section>`;
    await settle();
    const host = document.getElementById('host')!;
    const target = host.querySelector<HTMLElement>('[data-focus]')!;
    const changes: unknown[] = [];
    host.addEventListener('focuschange', (event) => {
      if (event.target !== host) return;
      changes.push((event as CustomEvent).detail);
      if (changes.length > 1) return;
      if (how === 'moved') document.querySelector('section')!.append(host);
      else host.remove();
    });
    target.focus();
    await settle();
    expect(changes).toEqual([true, false]);
    if (how === 'removed') return;
    target.focus();
    await settle();
    target.blur();
    await settle();
    expect(changes).toEqual([true, false, true, false]);
  });
});
