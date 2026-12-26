/**
 * A CheckboxGroup in a form that holds an empty list, in Vue: nothing chosen
 * is a value too, and the markup's checks don't come back over it.
 */

import type { App } from 'vue';
import { createApp, defineComponent, h, nextTick, ref } from 'vue';
import { afterEach, expect, it } from 'vitest';

import { useCheckbox } from './checkbox';
import { useCheckboxGroup } from './checkbox-group';
import { useForm } from './form';

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  app = undefined;
  document.body.replaceChildren();
});

const News = defineComponent({
  setup() {
    const { parts } = useCheckbox({ value: 'news' });
    // As an attribute: Vue would set `checked` as a property.
    return () => h('input', { ...parts.input, id: 'news', '^checked': '' });
  },
});
const Group = defineComponent({
  setup() {
    const { parts } = useCheckboxGroup({ name: 'plans' });
    return () => h('div', { ...parts.root, 'aria-label': 'Plans' }, [h(News)]);
  },
});

it.each([
  ['by its defaults', { plans: [] }],
  ['since the person unticked it, and went on and back', undefined],
])('%s', async (_name, defaultValues) => {
  const step = ref(1);
  let form!: ReturnType<typeof useForm>;
  const Page = defineComponent({
    setup() {
      form = useForm({ defaultValues });
      return () =>
        h('form', form.parts.root, step.value === 1 ? [h(Group)] : ['Step 2']);
    },
  });
  const container = document.createElement('div');
  document.body.append(container);
  app = createApp(Page);
  app.mount(container);
  const wait = async () => {
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 30));
  };
  await wait();
  const box = () => container.querySelector<HTMLInputElement>('#news')!;
  if (!defaultValues) {
    if (!box().checked) box().click();
    await wait();
    box().click();
    await wait();
    step.value = 2;
    await wait();
    step.value = 1;
    await wait();
  }
  expect(form.instance.getState().values.plans).toEqual([]);
  expect(box().checked).toBe(false);
  expect(
    new FormData(container.querySelector('form')!).getAll('plans'),
  ).toEqual([]);
});
