/**
 * The consumer's inline styles over a part's, through later renders (#589;
 * React's test of the same name has the why). Vue writes a changed style
 * again whole, in order, so the consumer's comes after the part's, as the
 * docs say. A property that left it is cleared first: without UniAria's
 * `padding`, a `padding-left` of the consumer's stood alone.
 */

import { defineBehavior, prop } from '@uniaria/core';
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

/**
 * Yields as the definitions do: once started, `yields` move to
 * `yieldedStyle`, as if it had found the consumer's on the element. It takes
 * `drops` away by leaving them out.
 */
const box = defineBehavior({
  name: 'box',
  parts: ['root'],
  itemParts: ['row'],
  props: {
    yields: prop<readonly string[]>([], { attribute: false }),
    drops: prop<readonly string[]>([], { attribute: false }),
  },
  setup(ctx) {
    const isRead = ctx.state(false);
    ctx.effect(() => isRead.set(true));
    const { yields, drops } = ctx.props;
    /** The styles it yields, or those it doesn't. */
    const pick = (isYielded: boolean) =>
      Object.fromEntries(
        Object.entries({ padding: '10px', color: 'red' }).filter(
          ([name]) =>
            !drops().includes(name) &&
            (isRead.get() && yields().includes(name)) === isYielded,
        ),
      );
    return {
      styles: () => {
        const style = pick(false);
        const yieldedStyle = pick(true);
        // A part whose styles are all yielded may return no `style`.
        return Object.keys(style).length > 0
          ? { style, yieldedStyle }
          : { yieldedStyle };
      },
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

it("UniAria's shorthand stays under one side of the consumer's, and goes once it is taken away", async () => {
  const state = reactive({
    turn: 0,
    own: 'padding-left: 3px',
    yields: ['padding'],
    drops: [] as string[],
  });
  app = createApp(
    defineComponent(() => {
      const ui = useBehavior(box, () => ({
        yields: state.yields,
        drops: state.drops,
      }));
      return () => [
        h(
          'div',
          mergeProps(ui.parts.root as never, {
            style: state.own,
            title: String(state.turn),
          }),
        ),
        h(
          'p',
          mergeProps(ui.getItemProps('row', 'a') as never, {
            style: state.own,
          }),
        ),
      ];
    }),
  );
  app.mount(container);
  const paddings = () =>
    ['[data-uni="box"]', 'p'].map((selector) => find(selector).style.padding);
  for (let turn = 0; turn < 4; turn++) {
    state.turn = turn;
    await nextTick();
    expect(paddings(), `turn ${turn}`).toEqual(
      Array(2).fill('10px 10px 10px 3px'),
    );
  }
  Object.assign(state, { own: '', yields: [] });
  await nextTick();
  expect(paddings()).toEqual(['10px', '10px']);
  state.drops = ['padding'];
  for (let turn = 4; turn < 7; turn++) {
    state.turn = turn;
    await nextTick();
    expect(paddings(), `turn ${turn}`).toEqual(['', '']);
  }
});

it("nothing of UniAria's stays behind, once both took theirs away", async () => {
  const state = reactive({
    own: 'padding: 3px',
    yields: ['padding'],
    drops: [] as string[],
    turn: 0,
  });
  app = createApp(
    defineComponent(() => {
      const ui = useBehavior(box, () => ({
        yields: state.yields,
        drops: state.drops,
      }));
      return () =>
        h(
          'p',
          mergeProps(ui.getItemProps('row', 'a') as never, {
            style: state.own,
            title: String(state.turn),
          }),
        );
    }),
  );
  app.mount(container);
  await nextTick();
  expect(find('p').style.padding).toBe('3px');
  Object.assign(state, { yields: [], drops: ['padding'] });
  await nextTick();
  state.own = '';
  for (let turn = 4; turn < 7; turn++) {
    state.turn = turn;
    await nextTick();
    expect(find('p').style.padding, `turn ${turn}`).toBe('');
  }
});

it('stays when UniAria yields every property, and returns no style', async () => {
  const state = reactive({ turn: 0 });
  app = createApp(
    defineComponent(() => {
      const ui = useBehavior(box, { yields: ['padding', 'color'] });
      return () =>
        [ui.parts.root, ui.getItemProps('row', 'a')].map((part, index) =>
          h(
            index === 0 ? 'div' : 'p',
            mergeProps(part as never, {
              style: 'padding-left: 3px',
              title: String(state.turn),
            }),
          ),
        );
    }),
  );
  app.mount(container);
  for (let turn = 0; turn < 4; turn++) {
    state.turn = turn;
    await nextTick();
    for (const selector of ['[data-uni="box"]', 'p']) {
      const { padding, color } = find(selector).style;
      expect([padding, color], `turn ${turn}`).toEqual([
        '10px 10px 10px 3px',
        'red',
      ]);
    }
  }
});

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
    const { style, offsetWidth } = panel('a');
    return [style.flex, offsetWidth];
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
    const { style, offsetWidth } = find('[id$="-panel-a"]');
    return [style.flex, offsetWidth];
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
  expect(panel().style.flexGrow).toBe('60');
  tag.value = 'section';
  await nextTick();
  expect(panel().tagName).toBe('SECTION');
  expect(panel().style.flexGrow).toBe('60');
  await press(10);
  expect(panel().style.flexGrow).toBe('70');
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
