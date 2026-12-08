/**
 * TagField in Vue, its tags rendered from its state as its docs page does
 * (TagField spec, Public state): the component reads `tags` through
 * `useTagFieldState`, so it renders again when a tag comes or goes, and
 * never as the user types, moves between the tags or gets a refusal. The
 * conformance suite renders its tags from the template; these render them
 * from the state.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import type { App } from 'vue';
import { createApp, defineComponent, h } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';

import { useTagField, useTagFieldState } from './tag-field';

let renders = 0;

function recipients(
  defaultValue: readonly string[],
  changes: (readonly string[])[] = [],
) {
  return defineComponent({
    setup() {
      const field = useTagField(() => ({
        defaultValue,
        onValueChange: (value: readonly string[]) => changes.push(value),
      }));
      const tags = useTagFieldState(field, (state) => state.tags);
      return () => {
        renders++;
        return h('div', field.parts.root, [
          h('label', field.parts.label, 'Recipients'),
          h('div', field.parts.wrapper, [h('input', field.parts.input)]),
          h(
            'div',
            field.parts.tagList,
            tags.value.map((tag) =>
              h(
                'div',
                { key: tag.key, ...field.getItemProps('tag', tag.key) },
                [
                  h('div', field.getItemProps('tagCell', tag.key), [
                    h(
                      'span',
                      field.getItemProps('tagLabel', tag.key),
                      tag.textValue,
                    ),
                    h('button', field.getItemProps('tagRemove', tag.key), '×'),
                  ]),
                ],
              ),
            ),
          ),
          h('p', field.parts.error, [h('span', field.parts.errorText)]),
        ]);
      };
    },
  });
}

let app: App | undefined;

function mount(component: ReturnType<typeof defineComponent>): HTMLElement {
  const container = document.createElement('div');
  document.body.append(container);
  app = createApp(component);
  app.mount(container);
  return container;
}

afterEach(async () => {
  await releaseInput();
  app?.unmount();
  app = undefined;
  document.body.replaceChildren();
});

const input = (container: HTMLElement) =>
  container.querySelector<HTMLInputElement>('[data-element="Input"]')!;

/** The tag showing `text`. */
const tag = (container: HTMLElement, text: string) =>
  [...container.querySelectorAll<HTMLElement>('[data-element="Tag"]')].find(
    (row) =>
      row.querySelector('[data-element="TagLabel"]')?.textContent === text,
  )!;

/** The texts of the tags rendered now, in order. */
const tagTexts = (container: HTMLElement) =>
  [...container.querySelectorAll('[data-element="TagLabel"]')].map(
    (label) => label.textContent,
  );

async function type(text: string): Promise<void> {
  for (const character of text) await keyboard.press(character);
}

describe('TagField in Vue', () => {
  it('renders a tag once it is added, and nothing while typing or moving', async () => {
    const changes: (readonly string[])[] = [];
    const container = mount(recipients(['Ana'], changes));
    expect(tagTexts(container)).toEqual(['Ana']);
    renders = 0;
    input(container).focus();
    await type('Bo');
    await expect.poll(() => input(container).value).toBe('Bo');
    expect(renders).toBe(0);

    await keyboard.press('Enter');
    await expect.poll(() => tagTexts(container)).toEqual(['Ana', 'Bo']);
    expect(changes).toEqual([['Ana', 'Bo']]);
    expect(input(container).value).toBe('');
    expect(tag(container, 'Bo').getAttribute('role')).toBe('row');
    expect(renders).toBeGreaterThan(0);

    renders = 0;
    await keyboard.press('Backspace');
    await expect.poll(() => document.activeElement).toBe(tag(container, 'Bo'));
    await keyboard.press('Escape');
    await expect.poll(() => document.activeElement).toBe(input(container));
    await type('Ana');
    await keyboard.press('Enter');
    const error = container.querySelector('[data-element="Error"]')!;
    await expect.poll(() => error.hasAttribute('hidden')).toBe(false);
    expect(error.textContent).toBe('"Ana" is already added');
    expect(renders).toBe(0);
  });

  it('removes tags with Delete, then focuses the input', async () => {
    const changes: (readonly string[])[] = [];
    const container = mount(recipients(['Ana', 'Bo'], changes));
    input(container).focus();
    await keyboard.press('Backspace');
    await expect.poll(() => document.activeElement).toBe(tag(container, 'Bo'));
    await keyboard.press('Delete');
    await expect.poll(() => tagTexts(container)).toEqual(['Ana']);
    await expect.poll(() => document.activeElement).toBe(tag(container, 'Ana'));
    await keyboard.press('Delete');
    await expect.poll(() => tagTexts(container)).toEqual([]);
    await expect.poll(() => document.activeElement).toBe(input(container));
    expect(changes).toEqual([['Ana'], []]);
  });
});
