/**
 * A native `<select>` in a form whose options come after it started, or are
 * replaced (#623). React's `late-options.browser.test.tsx` has every case.
 */

import { afterEach, expect, it } from 'vitest';
import type { App } from 'vue';
import { createApp, defineComponent, h, ref } from 'vue';

import { useField } from './field';
import type { FormHandle } from './form';
import { useForm } from './form';

let app: App | undefined;
const page = document.createElement('main');

afterEach(() => {
  app?.unmount();
  app = undefined;
  page.remove();
});

const settle = () => new Promise((resolve) => setTimeout(resolve));

it.each<[string, object, string]>([
  ['no default', {}, 'a'],
  ['a default', { defaultValue: 'b' }, 'b'],
])(
  'with %s, the form holds what the page shows',
  async (_name, props, value) => {
    const options = ref<string[]>([]);
    let form!: FormHandle;
    const Country = defineComponent({
      setup() {
        const { parts } = useField({ name: 'country', ...props });
        return () =>
          h('div', parts.root, [
            h('label', parts.label, 'Country'),
            h(
              'select',
              parts.control,
              options.value.map((option) =>
                h('option', { key: option, value: option }, option),
              ),
            ),
          ]);
      },
    });
    app = createApp({
      setup() {
        form = useForm({});
        return () => h('form', form.parts.root, [h(Country)]);
      },
    });
    document.body.append(page);
    app.mount(page);
    const country = () => {
      const { values, isDirty } = form.instance.getState();
      return [page.querySelector('select')!.value, values.country, isDirty];
    };

    options.value = ['a', 'b'];
    await settle();
    expect(country()).toEqual([value, value, false]);
    options.value = ['p', 'q'];
    await settle();
    expect(country().slice(0, 2)).toEqual(['p', 'p']);
  },
);
