/**
 * What the browser puts back after Back, once Vue has hydrated the page
 * already (#583), as in React (`packages/react/src/restored.browser.test.tsx`).
 */

import type { App } from 'vue';
import { createSSRApp, defineComponent, h, ref } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { afterEach, expect, it, vi } from 'vitest';

import { useTextField } from './text-field';

let app: App | undefined;

afterEach(() => {
  app?.unmount();
  app = undefined;
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

it('a controlled text field takes the text, and reports it once', async () => {
  const changes: string[] = [];
  const Root = defineComponent({
    setup() {
      const value = ref('Ann');
      const { parts } = useTextField(() => ({
        value: value.value,
        onValueChange: (next: string) => {
          changes.push(next);
          value.value = next;
        },
      }));
      return () =>
        h('div', parts.root, [
          h('label', parts.label, 'Name'),
          h('input', parts.input),
        ]);
    },
  });
  const loading = vi
    .spyOn(document, 'readyState', 'get')
    .mockReturnValue('loading');
  const container = document.createElement('main');
  container.innerHTML = await renderToString(createSSRApp(Root));
  document.body.append(container);
  app = createSSRApp(Root);
  app.mount(container);
  await settle();
  const input = container.querySelector('input')!;
  loading.mockRestore();
  input.value = 'hello';
  window.dispatchEvent(new Event('pageshow'));
  await settle();
  expect(input.value).toBe('hello');
  expect(changes).toEqual(['hello']);
});
