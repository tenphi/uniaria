/**
 * What a component reports as its element leaves with focus (#639): that focus
 * left, and nothing else.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';
import './tag-field';
import './select';
import './radio';
import './radio-group';
import './checkbox';
import './checkbox-group';
import './tree';
import './listbox';
import './tag-group';
import './rating';
import './command-list';
afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
type Host = HTMLElement & { value: unknown; defaultValue: unknown };
interface Tag {
  readonly key: string;
  readonly textValue: string;
}
function renderTags(field: Element, tags: readonly Tag[]) {
  const list = field.querySelector('[data-element="TagList"]')!;
  list.replaceChildren(
    ...tags.map(({ key, textValue }) => {
      const row = document.createElement('div');
      row.dataset.element = 'Tag';
      row.dataset.key = key;
      row.innerHTML = `<div data-element="TagCell" data-key="${key}">${textValue}</div>`;
      return row;
    }),
  );
}
async function tagFieldOnPage() {
  document.body.innerHTML = `<form><uni-tag-field><div data-uni="tag-field">
    <label data-element="Label">Recipients</label>
    <div data-element="Wrapper"><input data-element="Input" /></div>
    <div data-element="TagList"></div>
    <select data-element="HiddenSelect" name="r"></select>
  </div></uni-tag-field><section></section></form>`;
  const field = document.querySelector('uni-tag-field') as unknown as Host;
  field.addEventListener('tagschange', (event) =>
    renderTags(field, (event as CustomEvent<Tag[]>).detail),
  );
  field.defaultValue = ['Ana'];
  renderTags(field, [{ key: 'Ana', textValue: 'Ana' }]);
  await settle();
  return field;
}
const rows = (field: Element) =>
  [...field.querySelectorAll<HTMLElement>('[data-element="Tag"]')].map(
    (row) => row.dataset.key,
  );

it.each(['Tag', 'Input'])(
  'a TagField that is moved with focus on its %s has a tag for each value',
  async (part) => {
    const field = await tagFieldOnPage();
    field.querySelector('input')!.focus();
    await keyboard.press('C');
    await keyboard.press('y');
    field.querySelector<HTMLElement>(`[data-element="${part}"]`)!.focus();
    await settle();
    document.querySelector('section')!.append(field);
    await settle();
    expect({
      value: field.value,
      submitted: new FormData(document.querySelector('form')!).getAll('r'),
      rows: rows(field),
    }).toEqual({
      value: field.value,
      submitted: field.value,
      rows: field.value,
    });
  },
);

const SELECT = `<uni-select id="host"><div data-uni="select"><span data-element="Label">Region</span>
  <button data-element="Trigger"><span data-element="Value"></span></button>
  <div data-element="Popover"><div data-element="List">
    <div data-element="Option" data-key="a" data-focus>Frankfurt</div></div></div></div></uni-select>`;
const RADIOS = `<uni-radio-group id="host"><div data-uni="radio-group" aria-label="Plan"><uni-radio value="a">
  <label data-uni="radio"><input data-element="Input" data-focus />Pro</label></uni-radio></div></uni-radio-group>`;
const IN_TREE = `<uni-tree><div data-uni="tree" aria-label="T"><div data-element="Item" data-key="x">x ${RADIOS}</div></div></uni-tree>`;
const IN_TREE_BOXES = IN_TREE.replaceAll('radio-group', 'checkbox-group')
  .replaceAll('uni-radio', 'uni-checkbox')
  .replaceAll('data-uni="radio"', 'data-uni="checkbox"');
const LISTBOX = `<uni-listbox id="host"><div data-uni="listbox"><div data-element="List" aria-label="L">
  <div data-element="Option" data-key="a" data-focus>a</div></div></div></uni-listbox>`;
const COMMANDS = `<uni-tree><div data-uni="tree" aria-label="T"><div data-element="Item" data-key="x">x
  <uni-command-list id="host"><div data-uni="command-list"><input data-element="Input" aria-label="C" data-focus />
  <div data-element="List"><div data-element="Item" data-key="a">A</div></div></div></uni-command-list></div></div></uni-tree>`;
it.each([
  ['a CommandList in a Tree row', COMMANDS, 'host'],
  ['a Select with its list open', SELECT, 'host'],
  ['a RadioGroup', RADIOS, 'host'],
  ['a RadioGroup in a Tree row', IN_TREE, 'host'],
  ['a CheckboxGroup in a Tree row', IN_TREE_BOXES, 'host'],
  ['a Listbox', LISTBOX, 'host'],
])('%s that is removed with focus says so', async (_name, html, where) => {
  document.body.innerHTML = `<main>${html}</main>`;
  await settle();
  const host = document.getElementById('host') as unknown as Host & {
    open(): void;
  };
  const changes: unknown[] = [];
  const listener = (event: Event) => {
    if (event.target === host) changes.push((event as CustomEvent).detail);
  };
  (where === 'host' ? host : document).addEventListener(
    'focuschange',
    listener,
  );
  if (html === SELECT) host.open();
  await settle();
  host.querySelector<HTMLElement>('[data-focus]')!.focus();
  await settle();
  document.querySelector('main')!.replaceChildren();
  await settle();
  document.removeEventListener('focuschange', listener);
  expect(changes).toEqual([true, false]);
});

it('a handler that puts the field back can hear of focus in its input again', async () => {
  const field = await tagFieldOnPage();
  const home = field.parentElement!;
  const changes: unknown[] = [];
  let isBack = false;
  field.addEventListener('focuschange', (event) => {
    changes.push((event as CustomEvent).detail);
    if ((event as CustomEvent).detail || isBack) return;
    isBack = true;
    home.append(field);
  });
  field.querySelector<HTMLElement>('[data-element="Tag"]')!.focus();
  await settle();
  document.querySelector('section')!.append(field);
  await settle();
  changes.length = 0;
  field.querySelector('input')!.focus();
  await settle();
  expect(changes).toEqual([true]);
});

it('a TagField that is moved keeps the text in its input', async () => {
  const field = await tagFieldOnPage();
  const events: string[] = [];
  for (const type of ['valuechange', 'tagschange', 'focuschange']) {
    field.addEventListener(type, (event) =>
      events.push(`${type} ${JSON.stringify((event as CustomEvent).detail)}`),
    );
  }
  field.querySelector('input')!.focus();
  await keyboard.press('C');
  field.querySelector<HTMLElement>('[data-element="Tag"]')!.focus();
  await settle();
  document.querySelector('section')!.append(field);
  await settle();
  expect(events).toEqual(['focuschange true', 'focuschange false']);
  expect(field.value).toEqual(['Ana']);
  expect(field.querySelector('input')!.value).toBe('C');
});

const TAGS = `<uni-tag-group id="host" selection-mode="single"><div data-uni="tag-group"><div data-element="List" aria-label="L">
  <div data-element="Tag" data-key="a" data-focus><div data-element="TagCell" data-key="a">a</div></div></div></div></uni-tag-group>`;
const STARS = `<uni-rating id="host"><div data-uni="rating"><span data-element="Label">Q</span>
  <span data-element="Star" data-key="1"><input data-element="Input" data-key="1" type="radio" data-focus /></span></div></uni-rating>`;
const BY_ITSELF: [string, string, string][] = [
  ['a Listbox', LISTBOX, 'Enter'],
  ['a TagGroup', TAGS, 'Enter'],
  ['a Select', SELECT, 'Enter'],
  ['a RadioGroup', RADIOS, 'Space'],
  [
    'a CheckboxGroup',
    RADIOS.replaceAll('radio-group', 'checkbox-group')
      .replaceAll('uni-radio', 'uni-checkbox')
      .replaceAll('data-uni="radio"', 'data-uni="checkbox"'),
    'Space',
  ],
  ['a Rating', STARS, 'Space'],
];
describe.each(['moves', 'removes'])('whose own handler %s it', (how) => {
  it.each(BY_ITSELF)('%s says that focus left', async (_name, html, key) => {
    document.body.innerHTML = `<main>${html.replace(
      '<uni-listbox',
      '<uni-listbox selection-mode="single"',
    )}</main><section></section>`;
    await settle();
    const host = document.getElementById('host') as unknown as Host & {
      open(): void;
    };
    const changes: unknown[] = [];
    host.addEventListener('focuschange', (event) => {
      if (event.target === host) changes.push((event as CustomEvent).detail);
    });
    let isDone = false;
    host.addEventListener('valuechange', (event) => {
      if (event.target !== host || isDone) return;
      isDone = true;
      if (how === 'moves') document.querySelector('section')!.append(host);
      else host.remove();
    });
    if (html === SELECT) host.open();
    await settle();
    host.querySelector<HTMLElement>('[data-focus]')!.focus();
    await settle();
    await keyboard.press(key as 'Enter');
    await settle();
    expect(isDone).toBe(true);
    // A Select takes focus again after the move.
    const isBack = host.contains(document.activeElement);
    expect(changes).toEqual(isBack ? [true, false, true] : [true, false]);
  });

  it('a TagField says so, and adds no text', async () => {
    const field = await tagFieldOnPage();
    const events: string[] = [];
    let isDone = false;
    for (const type of ['valuechange', 'focuschange']) {
      field.addEventListener(type, (event) => {
        events.push(`${type} ${JSON.stringify((event as CustomEvent).detail)}`);
        if (type !== 'valuechange' || isDone) return;
        isDone = true;
        if (how === 'moves') document.querySelector('section')!.append(field);
        else field.remove();
      });
    }
    field.querySelector('input')!.focus();
    await keyboard.press('C');
    field.querySelector<HTMLElement>('[data-element="Tag"]')!.focus();
    await settle();
    await keyboard.press('Delete');
    await settle();
    expect(events).toEqual([
      'focuschange true',
      'valuechange []',
      'focuschange false',
    ]);
    expect(field.querySelector('input')!.value).toBe('C');
  });
});
