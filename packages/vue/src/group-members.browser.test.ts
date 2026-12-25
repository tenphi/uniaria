/**
 * A checkbox that joins or leaves a running group (#612): the group tells its
 * members once for all of them, so its parent ("select all") checkbox must
 * still be right before the page paints, and nothing is reported.
 */

import { afterEach, expect, it, vi } from 'vitest';
import type { App } from 'vue';
import { createApp, defineComponent, h, nextTick, ref } from 'vue';

import { useCheckbox } from './checkbox';
import { useCheckboxGroup } from './checkbox-group';
import { useRadio } from './radio';
import { useRadioGroup } from './radio-group';

let app: App | undefined;
const page = document.createElement('main');

afterEach(() => {
  app?.unmount();
  app = undefined;
  page.remove();
});

const Box = defineComponent({
  props: { value: String, isParent: Boolean },
  setup(props) {
    const { parts } = useCheckbox(props);
    return () =>
      h('label', parts.root, [
        h('input', { ...parts.input, type: 'checkbox' }),
      ]);
  },
});

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

it('a parent checkbox is right in the frame in which one joins or leaves, and nothing is reported', async () => {
  const onValueChange = vi.fn();
  const values = ref(['a']);
  app = createApp({
    setup() {
      const group = useCheckboxGroup({ defaultValue: ['a'], onValueChange });
      return () =>
        h('div', group.parts.root, [
          h(Box, { isParent: true }),
          ...values.value.map((value) => h(Box, { key: value, value })),
        ]);
    },
  });
  document.body.append(page);
  app.mount(page);
  /** The parent as the page paints with `count` checkboxes. */
  const painted = async (count: number) => {
    await frame();
    const [parent, ...others] = page.querySelectorAll('input');
    expect(others.length).toBe(count);
    return [parent!.checked, parent!.indeterminate];
  };
  expect(await painted(1)).toEqual([true, false]);
  values.value = ['a', 'b'];
  expect(await painted(2)).toEqual([false, true]);
  values.value = ['a'];
  expect(await painted(1)).toEqual([true, false]);
  expect(onValueChange).not.toHaveBeenCalled();
});

it('a radio whose input is created again takes nothing from the selected one', async () => {
  const version = ref(0);
  const Choice = defineComponent({
    props: { value: { type: String, required: true } },
    setup(props) {
      const { parts } = useRadio({ value: props.value });
      return () =>
        h('label', parts.root, [
          h('input', {
            ...parts.input,
            type: 'radio',
            key: props.value === 'b' ? version.value : 0,
          }),
        ]);
    },
  });
  const form = document.createElement('form');
  page.replaceChildren(form);
  document.body.append(page);
  app = createApp({
    setup() {
      // Selected as it mounts, so its attribute says `checked` from then on.
      const group = useRadioGroup({ name: 'plan', defaultValue: 'b' });
      return () =>
        h(
          'div',
          group.parts.root,
          ['a', 'b', 'c'].map((value) => h(Choice, { key: value, value })),
        );
    },
  });
  app.mount(form);
  await frame();
  form.querySelectorAll('input')[0]!.click();
  await frame();
  expect(new FormData(form).getAll('plan')).toEqual(['a']);
  version.value++;
  await nextTick();
  await frame();
  expect(new FormData(form).getAll('plan')).toEqual(['a']);
});

it.each([
  ['attribute', 'x', ['ac', 'xc']],
  ['property', 'b', ['ac', 'xabc', 'xbac']],
])(
  'rows with index keys, and a checked %s of the page’s own, keep the selected radio',
  async (how, own, [first, ...steps]) => {
    const rows = ref([...first!]);
    const Choice = defineComponent({
      props: { value: { type: String, required: true } },
      setup(props) {
        const { parts } = useRadio(() => ({ value: props.value }));
        return () => {
          const isOwn = props.value === own;
          return h('label', parts.root, [
            h('input', {
              ...parts.input,
              type: 'radio',
              ...(how === 'property'
                ? { checked: isOwn }
                : { '^checked': isOwn ? '' : null }),
            }),
          ]);
        };
      },
    });
    const form = document.createElement('form');
    page.replaceChildren(form);
    document.body.append(page);
    app = createApp({
      setup() {
        const group = useRadioGroup({ name: 'plan', defaultValue: 'c' });
        return () =>
          h(
            'div',
            group.parts.root,
            rows.value.map((value, index) => h(Choice, { key: index, value })),
          );
      },
    });
    app.mount(form);
    await frame();
    for (const next of steps) {
      rows.value = [...next];
      await nextTick();
      await frame();
      expect(new FormData(form).getAll('plan')).toEqual(['c']);
    }
  },
);
