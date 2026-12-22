import { afterEach, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { createHostBinder } from '../../dom';
import { createInstance } from '../../runtime';
import { tagGroup } from './tag-group';

const FRUIT = [
  { key: 'apple', textValue: 'Apple' },
  { key: 'banana', textValue: 'Banana' },
  { key: 'cherry', textValue: 'Cherry' },
];

const stops: (() => void)[] = [];

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

/**
 * A started tag group whose consumer takes a removed tag out of `items` and
 * out of the page, as the custom element's consumer does, and a button
 * after it.
 */
function start() {
  const host = document.createElement('div');
  host.innerHTML = `
    <div data-uni="tag-group">
      <span data-element="Label">Fruit</span>
      <div data-element="List">
        ${FRUIT.map(
          ({ key, textValue }) =>
            `<div data-element="Tag" data-key="${key}">
              <div data-element="TagCell" data-key="${key}">${textValue}</div>
            </div>`,
        ).join('')}
      </div>
    </div>`;
  const after = document.createElement('button');
  after.textContent = 'After';
  document.body.append(host, after);
  const focusChanges: boolean[] = [];
  let items: readonly { key: string; textValue: string }[] = FRUIT;
  const instance = createInstance(tagGroup, {
    props: {
      items,
      allowsRemoving: true,
      onFocusChange: (isFocusWithin: boolean) =>
        focusChanges.push(isFocusWithin),
      onRemove(keys: readonly string[]) {
        items = items.filter(({ key }) => !keys.includes(key));
        for (const key of keys) tag(key).remove();
        instance.setProps({ ...instance.getProps(), items } as never);
        instance.sync();
      },
    } as never,
    env: { document },
  });
  const binder = createHostBinder(instance, host);
  binder.attach('root', host.querySelector('[data-uni="tag-group"]'));
  for (const element of host.querySelectorAll<HTMLElement>('[data-element]')) {
    const part = element.dataset.element!;
    const name = part[0]!.toLowerCase() + part.slice(1);
    if (element.dataset.key) {
      binder.attachItem(name, element.dataset.key, element);
    } else {
      binder.attach(name, element);
    }
  }
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  function tag(key: string) {
    return host.querySelector<HTMLElement>(
      `[data-element="Tag"][data-key="${key}"]`,
    )!;
  }
  return { instance, tag, after, focusChanges };
}

// Chromium fires focusout on a focused element as it is removed; focus
// within must not end for the moment until recovery focuses the next tag.
it('stays focused within when the focused tag is removed', async () => {
  const { instance, tag, focusChanges } = start();
  tag('banana').focus();
  expect(focusChanges).toEqual([true]);

  await userEvent.keyboard('{Delete}');
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(document.activeElement).toBe(tag('cherry'));
  expect(focusChanges).toEqual([true]);
  expect(instance.getState().isFocusWithin).toBe(true);
});

it('ends focus within once when the removed tag takes focus out with it', async () => {
  const { instance, tag, after, focusChanges } = start();
  tag('banana').focus();
  tag('banana').remove();
  after.focus();
  expect(focusChanges).toEqual([true, false]);
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(focusChanges).toEqual([true, false]);
  expect(instance.getState().isFocusWithin).toBe(false);
});
