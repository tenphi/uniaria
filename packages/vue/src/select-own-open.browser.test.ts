/** A Select whose list the app renders by its own `isOpen` (#702). */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';
import type { App } from 'vue';
import { createApp, defineComponent, h, ref } from 'vue';

import { useSelect } from './select';

let app: App | undefined;
const page = document.createElement('main');
afterEach(async () => {
  await releaseInput();
  app?.unmount();
  app = undefined;
  page.remove();
});
const pause = () => new Promise((resolve) => setTimeout(resolve, 80));
const KEYS = ['a', 'b', 'c'];

it.each(['a click', 'ArrowDown'])('opened with %s', async (how) => {
  const isOpen = ref(false);
  app = createApp(
    defineComponent({
      setup() {
        const { parts, getItemProps } = useSelect(() => ({
          items: KEYS.map((key) => ({ key, textValue: key })),
          defaultValue: ['b'],
          isOpen: isOpen.value,
          onOpenChange: (next: boolean) => {
            isOpen.value = next;
          },
        }));
        return () =>
          h('div', parts.root, [
            h('span', parts.label, 'Letter'),
            h('button', { ...parts.trigger, id: 'trigger' }, [
              h('span', parts.value),
            ]),
            h('div', parts.popover, [
              isOpen.value
                ? h(
                    'div',
                    parts.list,
                    KEYS.map((key) =>
                      h('div', getItemProps('option', key), key),
                    ),
                  )
                : undefined,
            ]),
          ]);
      },
    }),
  );
  document.body.append(page);
  app.mount(page);
  await pause();
  const trigger = page.querySelector<HTMLElement>('#trigger')!;
  if (how === 'a click') await pointer.click(trigger);
  else {
    trigger.focus();
    await keyboard.press('ArrowDown');
  }
  await pause();
  expect(document.activeElement?.textContent).toBe('b');
  await keyboard.press('ArrowDown');
  expect(document.activeElement?.textContent).toBe('c');
});
