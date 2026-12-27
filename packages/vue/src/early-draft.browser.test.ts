/**
 * A draft that the app puts into its form while a part of the page hydrates
 * later (#688), as in React (`packages/react/src/early-draft.browser.test.tsx`).
 */

import type { App } from 'vue';
import {
  createSSRApp,
  defineAsyncComponent,
  defineComponent,
  h,
  onMounted,
} from 'vue';
import { renderToString } from 'vue/server-renderer';
import { afterEach, expect, it, vi } from 'vitest';

import { useCheckbox } from './checkbox';
import { useForm } from './form';
import { useRadio } from './radio';
import { useRadioGroup } from './radio-group';

let app: App | undefined;

afterEach(() => {
  app?.unmount();
  app = undefined;
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));
const calls: unknown[] = [];

const News = defineComponent({
  setup() {
    const { parts } = useCheckbox({
      name: 'f',
      onSelectedChange: (isSelected) => calls.push(isSelected),
    });
    return () =>
      h('label', parts.root, [
        h('input', parts.input),
        h('span', parts.label, 'News'),
      ]);
  },
});
const Plan = defineComponent({
  props: { value: { type: String, required: true } },
  setup(props) {
    const { parts } = useRadio({ value: props.value });
    return () =>
      h('label', parts.root, [
        h('input', parts.input),
        h('span', parts.label, props.value),
      ]);
  },
});
const Plans = defineComponent({
  setup() {
    const { parts } = useRadioGroup({
      name: 'f',
      onValueChange: (value) => calls.push(value),
    });
    return () =>
      h('div', parts.root, [
        h('span', parts.label, 'Plan'),
        ...['a', 'b'].map((value) => h(Plan, { value })),
      ]);
  },
});

it.each([
  ['a checkbox', News, false, true, [true]],
  ['a ticked checkbox', News, true, false, [false]],
  ['radios', Plans, 'a', 'b', [false, true]],
])(
  '%s keeps the draft, and tells nobody',
  async (_n, Field, held, draft, shown) => {
    calls.length = 0;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    let open!: () => void;
    let form!: ReturnType<typeof useForm>;
    // One for each side: once loaded, an async component stays so.
    const pageWith = (load: () => Promise<typeof Field>) => {
      const Late = defineAsyncComponent(load);
      return defineComponent({
        setup() {
          form = useForm({ defaultValues: { f: held } });
          onMounted(() => form.actions.setValue('f', draft));
          return () => h('form', form.parts.root, [h(Late)]);
        },
      });
    };
    const box = document.createElement('main');
    box.innerHTML = await renderToString(
      createSSRApp(pageWith(() => Promise.resolve(Field))),
    );
    document.body.append(box);
    const inputs = [...box.querySelectorAll('input')];
    app = createSSRApp(
      pageWith(() => new Promise((resolve) => (open = () => resolve(Field)))),
    );
    app.mount(box);
    await settle();
    open();
    await settle();
    // The app overrides nothing: its server had another value (#709).
    const warnings = warn.mock.calls
      .map(([text]) => String(text))
      .filter((text) => text.includes('[uniaria]'));
    warn.mockRestore();
    expect(warnings).toEqual([]);
    const { value, isTouched } = form.instance.getState().fields.f!;
    expect({ value, isTouched, calls }).toEqual({
      value: draft,
      isTouched: false,
      calls: [],
    });
    expect(inputs.every((input) => input.isConnected)).toBe(true);
    expect(inputs.map((input) => input.checked)).toEqual(shown);
  },
);
