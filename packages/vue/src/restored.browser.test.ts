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
  const frame = document.createElement('iframe');
  document.body.append(frame);
  const doc = frame.contentDocument!;
  doc.open();
  const html = await renderToString(createSSRApp(Root));
  doc.write(`<!doctype html><body><main>${html}</main>`);
  app = createSSRApp(Root);
  app.mount(doc.querySelector('main')!);
  await settle();
  const input = doc.querySelector('input')!;
  frame.contentWindow!.addEventListener('load', () => (input.value = 'hello'));
  doc.close();
  await vi.waitFor(() => expect(doc.readyState).toBe('complete'));
  await settle();
  expect(input.value).toBe('hello');
  expect(changes).toEqual(['hello']);
});
