/**
 * The consumer's inline styles over a part's, through later renders (#589;
 * React's test of the same name has the why). Vue writes a changed style
 * again whole, in order, so the consumer's comes after the part's, as the
 * docs say.
 */

import { defineBehavior, prop } from '@uniaria/core';
import { createBaseStyle } from '@uniaria/core/dom';
import { keyboard, releaseInput } from '@uniaria/testing/browser';
import {
  createApp,
  defineComponent,
  h,
  mergeProps,
  nextTick,
  reactive,
  ref,
} from 'vue';
import type { App } from 'vue';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { useSplitter } from './splitter';
import { useBehavior } from './use-behavior';

let app: App | undefined;
let container: HTMLElement;

beforeEach(() => {
  container = document.createElement('div');
  container.style.width = '600px';
  document.body.append(container);
});

afterEach(async () => {
  await releaseInput();
  app?.unmount();
  container.remove();
});

const find = (selector: string) =>
  container.querySelector<HTMLElement>(selector)!;

const BASE = createBaseStyle({ padding: 'var(--box-size)', color: 'red' });

const box = defineBehavior({
  name: 'box',
  parts: ['root'],
  itemParts: ['row'],
  props: { size: prop('10px') },
  setup(ctx) {
    ctx.watch(ctx.props.size, () => ctx.invalidateItems());
    return {
      styles: () => ({
        style: { '--box-size': ctx.props.size() },
        baseStyle: BASE,
      }),
    };
  },
  expose: () => ({}),
  connect: ({ api }) => ({ root: { attrs: {}, ...api.styles() } }),
  connectItem: ({ api }) => ({ attrs: {}, ...api.styles() }),
});

it("the consumer's flex stays over Splitter's through later renders", async () => {
  const state = reactive({ turn: 0 });
  app = createApp(
    defineComponent(() => {
      const split = useSplitter({ panels: [{ key: 'a' }, { key: 'b' }] });
      return () =>
        h('div', { ...split.parts.root, title: String(state.turn) }, [
          h(
            'div',
            mergeProps(split.getItemProps('panel', 'a') as never, {
              style: 'flex: 0 0 120px',
            }),
          ),
          h('div', { ...split.getItemProps('handle', 'a'), 'aria-label': 'A' }),
          h('div', split.getItemProps('panel', 'b')),
        ]);
    }),
  );
  app.mount(container);
  for (let turn = 0; turn < 4; turn++) {
    state.turn = turn;
    await nextTick();
    const panel = find('[data-element="Panel"]');
    expect(panel.style.flex, `turn ${turn}`).toBe('0 0 120px');
    expect(panel.offsetWidth, `turn ${turn}`).toBe(120);
  }
});

it.each(['flex-grow: 5', 'flex-shrink: 0', 'flex-basis: 90px', 'flex: none'])(
  '"%s" taken away gives the layout back at once',
  async (own) => {
    const state = reactive({ own: '' });
    app = createApp(
      defineComponent(() => {
        const split = useSplitter({ panels: [{ key: 'a' }, { key: 'b' }] });
        return () =>
          h('div', split.parts.root, [
            h(
              'div',
              mergeProps(split.getItemProps('panel', 'a') as never, {
                style: state.own,
              }),
            ),
            h('div', {
              ...split.getItemProps('handle', 'a'),
              'aria-label': 'A',
            }),
            h('div', split.getItemProps('panel', 'b')),
          ]);
      }),
    );
    app.mount(container);
    const flex = () => getComputedStyle(find('[data-element="Panel"]')).flex;
    for (const size of [50, 51]) {
      state.own = own;
      await nextTick();
      expect(flex()).not.toBe(`${size} 1 0px`);
      state.own = '';
      await nextTick();
      expect(flex()).toBe(`${size} 1 0px`);
      find('[aria-label="A"]').focus();
      await keyboard.press('ArrowRight');
      expect(flex()).toBe(`${size + 1} 1 0px`);
    }
  },
);

it("the consumer's flex goes with its element: a new one without it follows the layout", async () => {
  const state = reactive({ turn: 0, isPinned: true });
  app = createApp(
    defineComponent(() => {
      const split = useSplitter({ panels: [{ key: 'a' }, { key: 'b' }] });
      return () =>
        h('div', { ...split.parts.root, title: String(state.turn) }, [
          h(
            'div',
            mergeProps(split.getItemProps('panel', 'a') as never, {
              key: String(state.isPinned),
              style: state.isPinned ? 'flex: 0 0 120px' : '',
            }),
          ),
          h('div', { ...split.getItemProps('handle', 'a'), 'aria-label': 'A' }),
          h('div', split.getItemProps('panel', 'b')),
        ]);
    }),
  );
  app.mount(container);
  const panel = (key: string) => find(`[id$="-panel-${key}"]`);
  const seen = () => {
    const element = panel('a');
    return [getComputedStyle(element).flex, element.offsetWidth];
  };
  state.turn = 1;
  await nextTick();
  expect(seen(), 'before').toEqual(['0 0 120px', 120]);
  state.isPinned = false;
  await nextTick();
  expect(seen(), 'at the switch').toEqual(['50 1 0px', 300]);
  state.turn = 2;
  await nextTick();
  expect(seen(), 'a render later').toEqual(['50 1 0px', 300]);
  find('[aria-label="A"]').focus();
  await keyboard.press('ArrowRight');
  await keyboard.press('ArrowRight');
  expect(seen(), 'after the keys').toEqual(['52 1 0px', 312]);
  state.turn = 3;
  await nextTick();
  expect(seen(), 'a render after the keys').toEqual(['52 1 0px', 312]);
});

it("the consumer's flex comes with a new element, and stays as the layout changes (#601)", async () => {
  const state = reactive({ turn: 0, isPinned: false });
  app = createApp(
    defineComponent(() => {
      const split = useSplitter({ panels: [{ key: 'a' }, { key: 'b' }] });
      return () =>
        h('div', { ...split.parts.root, title: String(state.turn) }, [
          h(
            'div',
            mergeProps(split.getItemProps('panel', 'a') as never, {
              key: String(state.isPinned),
              style: state.isPinned ? 'flex: 0 0 120px' : '',
            }),
          ),
          h('div', { ...split.getItemProps('handle', 'a'), 'aria-label': 'A' }),
          h('div', split.getItemProps('panel', 'b')),
        ]);
    }),
  );
  app.mount(container);
  const seen = () => {
    const element = find('[id$="-panel-a"]');
    return [getComputedStyle(element).flex, element.offsetWidth];
  };
  for (let round = 0; round < 2; round++) {
    state.isPinned = true;
    await nextTick();
    expect(seen(), `${round}: at the switch`).toEqual(['0 0 120px', 120]);
    state.turn++;
    await nextTick();
    expect(seen(), `${round}: a render later`).toEqual(['0 0 120px', 120]);
    find('[aria-label="A"]').focus();
    await keyboard.press('ArrowRight');
    expect(seen(), `${round}: after a key`).toEqual(['0 0 120px', 120]);
    state.isPinned = false;
    await nextTick();
    expect(seen()[0], `${round}: back`).toBe(`${51 + round} 1 0px`);
  }
});

it("the consumer's flex stays at its place, as unkeyed panels change order", async () => {
  const state = reactive({ turn: 0, keys: ['a', 'b'] });
  app = createApp(
    defineComponent(() => {
      const split = useSplitter(() => ({
        panels: state.keys.map((key) => ({ key })),
      }));
      return () =>
        h('div', { ...split.parts.root, title: String(state.turn) }, [
          h(
            'div',
            mergeProps(split.getItemProps('panel', state.keys[0]!) as never, {
              style: 'flex: 0 0 120px',
            }),
          ),
          h('div', {
            ...split.getItemProps('handle', state.keys[0]!),
            'aria-label': 'A',
          }),
          h('div', split.getItemProps('panel', state.keys[1]!)),
        ]);
    }),
  );
  app.mount(container);
  for (const keys of [
    ['b', 'a'],
    ['a', 'b'],
  ]) {
    state.keys = keys;
    for (let turn = 0; turn < 3; turn++) {
      state.turn++;
      await nextTick();
      const widths = keys.map(
        (key) => find(`[id$="-panel-${key}"]`).offsetWidth,
      );
      expect(widths, `${keys.join()}, turn ${turn}`).toEqual([120, 480]);
    }
  }
});

it('a panel whose own component replaces its element after a resize keeps its size', async () => {
  const tag = ref('div');
  const Panel = defineComponent({
    props: { part: { type: Object, required: true } },
    setup: (props) => () => h(tag.value, props.part),
  });
  app = createApp(
    defineComponent(() => {
      const split = useSplitter({ panels: [{ key: 'a' }, { key: 'b' }] });
      return () =>
        h('div', split.parts.root, [
          h(Panel, { part: split.getItemProps('panel', 'a') }),
          h('div', { ...split.getItemProps('handle', 'a'), 'aria-label': 'A' }),
          h('div', split.getItemProps('panel', 'b')),
        ]);
    }),
  );
  app.mount(container);
  const press = async (times: number) => {
    for (let time = 0; time < times; time++) await keyboard.press('ArrowRight');
  };
  const panel = () => find('[id$="-panel-a"]');
  find('[aria-label="A"]').focus();
  await press(10);
  expect(getComputedStyle(panel()).flexGrow).toBe('60');
  tag.value = 'section';
  await nextTick();
  expect(panel().tagName).toBe('SECTION');
  expect(getComputedStyle(panel()).flexGrow).toBe('60');
  await press(10);
  expect(getComputedStyle(panel()).flexGrow).toBe('70');
});

it("the consumer's flex stays over a size in pixels, as the layout changes", async () => {
  app = createApp(
    defineComponent(() => {
      const split = useSplitter({
        panels: [{ key: 'a', defaultSize: '200px' }, { key: 'b' }],
      });
      return () =>
        h('div', split.parts.root, [
          h(
            'div',
            mergeProps(split.getItemProps('panel', 'a') as never, {
              style: 'flex: 0 0 120px',
            }),
          ),
          h('div', { ...split.getItemProps('handle', 'a'), 'aria-label': 'A' }),
          h('div', split.getItemProps('panel', 'b')),
        ]);
    }),
  );
  app.mount(container);
  await nextTick();
  find('[aria-label="A"]').focus();
  await keyboard.press('ArrowRight');
  expect(find('[id$="-panel-a"]').offsetWidth).toBe(120);
});

it("a side of the consumer's stays over a shorthand, as its value changes", async () => {
  const state = reactive({ size: '10px', own: 'padding-left: 3px' });
  app = createApp(
    defineComponent(() => {
      const ui = useBehavior(box, () => ({ size: state.size }));
      return () =>
        [ui.parts.root, ui.getItemProps('row', 'a')].map((part, index) =>
          h(
            index === 0 ? 'div' : 'p',
            mergeProps(part as never, { style: state.own }),
          ),
        );
    }),
  );
  app.mount(container);
  const paddings = () =>
    ['[data-uni="box"]', 'p'].map(
      (each) => getComputedStyle(find(each)).padding,
    );
  for (const size of ['10px', '11px', '12px']) {
    state.size = size;
    await nextTick();
    expect(paddings()).toEqual(Array(2).fill(`${size} ${size} ${size} 3px`));
  }
  state.own = '';
  await nextTick();
  expect(paddings()).toEqual(['12px', '12px']);
});
