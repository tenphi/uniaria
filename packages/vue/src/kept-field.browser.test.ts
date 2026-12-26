/**
 * A field that `<KeepAlive>` takes out of a form on the page, a `<uni-form>`,
 * and puts back (#678): the form holds its value, so nothing is reported.
 */

import '@uniaria/elements/form';
import { afterEach, expect, it } from 'vitest';
import type { App } from 'vue';
import { createApp, defineComponent, h, KeepAlive, ref } from 'vue';

import { useTagField } from './tag-field';

let app: App | undefined;

afterEach(() => {
  app?.unmount();
  app = undefined;
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

it('a tag field reports only what changed while it was away', async () => {
  document.body.innerHTML =
    '<uni-form><form data-uni="form"><main></main></form></uni-form>';
  const form = document.querySelector('uni-form') as HTMLElement & {
    setValue(name: string, value: unknown): void;
  };
  const changes: unknown[] = [];
  const Field = defineComponent({
    setup() {
      const { parts } = useTagField({
        name: 'f',
        defaultValue: ['Ana'],
        onTagsChange: (tags) => changes.push(tags.map(({ key }) => key)),
      });
      return () =>
        h('div', parts.root, [
          h('label', parts.label, 'To'),
          h('input', parts.input),
        ]);
    },
  });
  const isShown = ref(true);
  app = createApp({
    render: () => h(KeepAlive, () => (isShown.value ? h(Field) : undefined)),
  });
  app.mount(document.querySelector('main')!);
  await settle();
  form.setValue('f', ['Ana', 'Cy']);
  await settle();
  const toggle = async (isOn: boolean) => {
    isShown.value = isOn;
    await settle();
  };
  changes.length = 0;
  await toggle(false);
  await toggle(true);
  expect(changes).toEqual([]);
  await toggle(false);
  form.setValue('f', ['Dee']);
  await toggle(true);
  expect(changes).toEqual([['Dee']]);
});
