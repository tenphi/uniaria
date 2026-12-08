/**
 * `<uni-tag-field>` with its tags rendered by the page from `tagschange`,
 * as its docs page does (TagField spec, Adapter surface): the element
 * never creates a tag, and finds each row the page adds by its `data-key`.
 * The conformance suite writes its tags in the template; these add and
 * remove them as the values change.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';

import './tag-field';
import type { UniTagFieldElement } from './tag-field';
import type { TagFieldTag } from '@uniaria/core/tag-field';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

function renderTag(tag: TagFieldTag): HTMLElement {
  const part = (name: string, tagName = 'div') => {
    const element = document.createElement(tagName);
    element.dataset.element = name;
    element.dataset.key = tag.key;
    return element;
  };
  const row = part('Tag');
  const cell = part('TagCell');
  const remove = part('TagRemove', 'button');
  remove.textContent = '×';
  cell.append(tag.textValue, remove);
  row.append(cell);
  return row;
}

/** The docs page's renderer: keeps the rows that stay, adds the new ones. */
function renderTags(field: UniTagFieldElement, tags: readonly TagFieldTag[]) {
  const list = field.querySelector('[data-element="TagList"]')!;
  const keys = new Set(tags.map((tag) => tag.key));
  for (const row of [...list.children] as HTMLElement[]) {
    if (!keys.has(row.dataset.key!)) row.remove();
  }
  for (const tag of tags) {
    const selector = `[data-element="Tag"][data-key="${CSS.escape(tag.key)}"]`;
    if (!list.querySelector(selector)) list.append(renderTag(tag));
  }
}

function render(defaultValue: readonly string[]): UniTagFieldElement {
  const form = document.createElement('form');
  form.innerHTML = `
    <uni-tag-field>
      <div data-uni="tag-field">
        <label data-element="Label">Recipients</label>
        <div data-element="Wrapper"><input data-element="Input" /></div>
        <div data-element="TagList"></div>
        <select data-element="HiddenSelect" name="recipients"></select>
      </div>
    </uni-tag-field>`;
  document.body.append(form);
  const field = form.querySelector('uni-tag-field')!;
  field.addEventListener('tagschange', (event) =>
    renderTags(field, (event as CustomEvent<readonly TagFieldTag[]>).detail),
  );
  field.defaultValue = defaultValue;
  renderTags(field, field.instance.getState().tags);
  return field;
}

const input = (field: UniTagFieldElement) =>
  field.querySelector<HTMLInputElement>('[data-element="Input"]')!;

const row = (field: UniTagFieldElement, key: string) =>
  field.querySelector<HTMLElement>(`[data-element="Tag"][data-key="${key}"]`)!;

const rowKeys = (field: UniTagFieldElement) =>
  [...field.querySelectorAll<HTMLElement>('[data-element="Tag"]')].map(
    (each) => each.dataset.key,
  );

const submitted = (field: UniTagFieldElement) =>
  new FormData(field.closest('form')!).getAll('recipients');

async function type(text: string): Promise<void> {
  for (const character of text) await keyboard.press(character);
}

it('binds the rows the page renders from tagschange, and submits the values', async () => {
  const field = render(['Ana']);
  await expect.poll(() => row(field, 'Ana').getAttribute('role')).toBe('row');
  expect(submitted(field)).toEqual(['Ana']);

  input(field).focus();
  await type('Bo');
  await keyboard.press('Enter');
  await expect.poll(() => rowKeys(field)).toEqual(['Ana', 'Bo']);
  await expect.poll(() => row(field, 'Bo').getAttribute('role')).toBe('row');
  expect(row(field, 'Bo').getAttribute('aria-label')).toBe('Bo');
  expect(input(field).value).toBe('');
  expect(field.value).toEqual(['Ana', 'Bo']);
  expect(submitted(field)).toEqual(['Ana', 'Bo']);
});

it('moves focus on as the page takes a removed row out', async () => {
  const field = render(['Ana', 'Bo']);
  const changes: unknown[] = [];
  field.addEventListener('valuechange', (event) =>
    changes.push((event as CustomEvent).detail),
  );
  input(field).focus();
  await keyboard.press('Backspace');
  await expect.poll(() => document.activeElement).toBe(row(field, 'Bo'));
  await keyboard.press('Delete');
  await expect.poll(() => rowKeys(field)).toEqual(['Ana']);
  await expect.poll(() => document.activeElement).toBe(row(field, 'Ana'));
  await keyboard.press('Delete');
  await expect.poll(() => rowKeys(field)).toEqual([]);
  await expect.poll(() => document.activeElement).toBe(input(field));
  expect(
    field.querySelector('[data-element="TagList"]')!.hasAttribute('hidden'),
  ).toBe(true);
  expect(changes).toEqual([['Ana'], []]);
  expect(submitted(field)).toEqual([]);
});

it('clear() keeps the locked values', async () => {
  const field = render(['Ana', 'Root', 'Bo']);
  field.disabledKeys = ['Root'];
  await expect
    .poll(() => row(field, 'Root').getAttribute('aria-disabled'))
    .toBe('true');
  field.clear();
  await expect.poll(() => rowKeys(field)).toEqual(['Root']);
  expect(field.value).toEqual(['Root']);
});
