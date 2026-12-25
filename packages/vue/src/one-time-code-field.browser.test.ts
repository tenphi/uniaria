/**
 * OneTimeCodeField in Vue before and as the page becomes interactive (spec,
 * Server HTML): the input lies over the slots with its text in sight, and what
 * the consumer set on it stays.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { App } from 'vue';
import {
  createSSRApp,
  defineComponent,
  h,
  mergeProps,
  nextTick,
  ref,
} from 'vue';
import { renderToString } from 'vue/server-renderer';

import { useOneTimeCodeField } from './one-time-code-field';

const padding = ref<string>();

const completed: string[] = [];

const Code = defineComponent(() => {
  const code = useOneTimeCodeField({
    defaultValue: '482',
    onValueComplete: (value) => completed.push(value),
  });
  return () =>
    h(
      'div',
      mergeProps(code.parts.root, { style: 'color: rgb(200, 200, 200)' }),
      [
        h('label', code.parts.label, 'Code'),
        h(
          'div',
          mergeProps(code.parts.wrapper, {
            style: 'position: relative; width: 240px; height: 40px',
          }),
          [
            ...['0', '1', '2', '3', '4', '5'].map((key) =>
              h('span', { key, ...code.getItemProps('slot', key) }),
            ),
            h(
              'input',
              padding.value === undefined
                ? code.parts.input
                : mergeProps(code.parts.input, {
                    autocomplete: 'off',
                    style: { padding: padding.value },
                  }),
            ),
          ],
        ),
      ],
    );
});

let app: App | undefined;
let container: HTMLElement;

async function serve(): Promise<HTMLInputElement> {
  container = document.createElement('div');
  container.innerHTML = await renderToString(createSSRApp(Code));
  document.body.append(container);
  return container.querySelector('input')!;
}

afterEach(() => {
  app?.unmount();
  app = undefined;
  container.remove();
  padding.value = undefined;
  vi.restoreAllMocks();
});

describe('server HTML', () => {
  it('has the input over the slots, with its text and the hints', async () => {
    const input = await serve();
    expect(input.value).toBe('482');
    expect(getComputedStyle(input).color).toBe('rgb(200, 200, 200)');
    expect(input.getBoundingClientRect().width).toBe(240);
    expect(input.getBoundingClientRect().height).toBe(40);
    expect(input.getAttribute('autocomplete')).toBe('one-time-code');
    expect(input.getAttribute('inputmode')).toBe('numeric');
    expect(input.getAttribute('autocapitalize')).toBe('none');
    expect(input.parentElement!.getAttribute('dir')).toBe('ltr');
  });

  it('hides the text once live, and keeps a shorthand of the page', async () => {
    const warn = vi.spyOn(console, 'warn');
    padding.value = '8px';
    const input = await serve();
    app = createSSRApp(Code);
    app.mount(container);
    for (const own of ['8px', '12px']) {
      padding.value = own;
      await nextTick();
      expect(getComputedStyle(input).color).toBe('rgba(0, 0, 0, 0)');
      expect(input.style.padding).toBe(own);
      expect(input.getAttribute('autocomplete')).toBe('off');
    }
    expect(container.querySelector('[data-element="Slot"]')!.textContent).toBe(
      '4',
    );
    expect(warn).not.toHaveBeenCalled();
  });

  it('reports no code with the next key that was full before', async () => {
    completed.length = 0;
    const input = await serve();
    input.value = '482915';
    app = createSSRApp(Code);
    app.mount(container);
    await nextTick();
    input.focus();
    input.select();
    document.execCommand('insertText', false, '7');
    const slot = container.querySelector('[data-element="Slot"]')!;
    await expect.poll(() => slot.textContent).toBe('7');
    expect(completed).toEqual([]);
  });
});
