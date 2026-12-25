/**
 * A checkbox that joins or leaves a running group (#612): the group tells its
 * members once for all of them, so its parent ("select all") checkbox must
 * still be right before the page paints, and nothing is reported.
 */

import { afterEach, expect, it, vi } from 'vitest';
import type { App } from 'vue';
import { createApp, defineComponent, h, ref } from 'vue';

import { useCheckbox } from './checkbox';
import { useCheckboxGroup } from './checkbox-group';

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
