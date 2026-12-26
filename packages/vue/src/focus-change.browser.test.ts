/**
 * A list that `<KeepAlive>` takes out of the page with focus in it reports
 * that focus left (#639), as every other component does.
 */

import { afterEach, expect, it, vi } from 'vitest';
import type { App } from 'vue';
import { createApp, defineComponent, h, KeepAlive, ref } from 'vue';

import { useListbox } from './listbox';
import { useTagGroup } from './tag-group';

let app: App | undefined;
const page = document.createElement('main');

afterEach(() => {
  app?.unmount();
  app = undefined;
  page.remove();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const items = [{ key: 'a', textValue: 'a' }];

it.each(['listbox', 'tag-group'])('%s', async (name) => {
  const onFocusChange = vi.fn<(isFocusWithin: boolean) => void>();
  const List = defineComponent({
    setup() {
      const props = { items, onFocusChange };
      if (name === 'listbox') {
        const { parts, getItemProps } = useListbox(props);
        return () =>
          h('div', parts.root, [
            h('div', { ...parts.list, 'aria-label': 'Letters' }, [
              h('div', getItemProps('option', 'a'), 'a'),
            ]),
          ]);
      }
      const { parts, getItemProps } = useTagGroup(props);
      return () =>
        h('div', parts.root, [
          h('div', { ...parts.list, 'aria-label': 'Letters' }, [
            h('div', getItemProps('tag', 'a'), 'a'),
          ]),
        ]);
    },
  });
  const isShown = ref(true);
  app = createApp({
    render: () => h(KeepAlive, () => (isShown.value ? h(List) : undefined)),
  });
  document.body.append(page);
  app.mount(page);
  await settle();
  const changes = () => onFocusChange.mock.calls.map(([value]) => value);
  const item = () =>
    page.querySelector<HTMLElement>(
      '[data-element="Option"], [data-element="Tag"]',
    )!;

  item().focus();
  await settle();
  isShown.value = false;
  await settle();
  expect(changes()).toEqual([true, false]);
  isShown.value = true;
  await settle();
  expect(changes()).toEqual([true, false]);
  item().focus();
  await settle();
  expect(changes()).toEqual([true, false, true]);
});

it('an error in the app’s handler, as KeepAlive hides the list, leaves it working', async () => {
  let hasThrown = false;
  const List = defineComponent({
    setup() {
      const { parts, getItemProps } = useListbox({
        items,
        onFocusChange: (isFocusWithin) => {
          if (isFocusWithin || hasThrown) return;
          hasThrown = true;
          throw new Error('mine');
        },
      });
      return () =>
        h('div', parts.root, [
          h('div', { ...parts.list, 'aria-label': 'Letters' }, [
            h('div', getItemProps('option', 'a'), 'a'),
          ]),
        ]);
    },
  });
  const isShown = ref(true);
  app = createApp({
    render: () => h(KeepAlive, () => (isShown.value ? h(List) : undefined)),
  });
  const onError = vi.fn();
  app.config.errorHandler = onError;
  document.body.append(page);
  app.mount(page);
  await settle();
  const option = () =>
    page.querySelector<HTMLElement>('[data-element="Option"]')!;
  option().focus();
  await settle();
  isShown.value = false;
  await settle();
  expect(onError).toHaveBeenCalledOnce();
  isShown.value = true;
  await settle();
  option().click();
  await settle();
  expect(option().getAttribute('aria-selected')).toBe('true');
});
