/**
 * `useSpring`: an element moved with no render, the latest options, and
 * what is left once unmounted. And `createLayoutMotion` in a definition Vue
 * renders: rows Vue moves, adds and removes slide.
 */

import { defineBehavior, prop } from '@uniaria/core';
import { createLayoutMotion } from '@uniaria/core/motion';
import type { App, Component } from 'vue';
import { createApp, h, nextTick, onMounted, ref, shallowRef } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';

import { useBehavior } from './index';
import { useSpring } from './motion';
import type { ElementSpring } from './motion';

const apps: App[] = [];

afterEach(() => {
  for (const app of apps.splice(0)) app.unmount();
  document.body.replaceChildren();
});

function mount(component: Component) {
  const container = document.createElement('div');
  document.body.append(container);
  const app = createApp(component);
  apps.push(app);
  app.mount(container);
  return container;
}

const frames = () =>
  new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );

describe('useSpring', () => {
  function card() {
    const response = ref(0.4);
    const isShown = ref(true);
    let renders = 0;
    let spring!: ElementSpring;
    const Card: Component = {
      setup() {
        const element = shallowRef<HTMLElement | null>(null);
        spring = useSpring(element, () => ({
          response: response.value,
          dampingRatio: 0.8,
        }));
        onMounted(() => spring.set({ y: 100 }));
        return () => {
          renders++;
          return h('div', { ref: element }, 'Card');
        };
      },
    };
    const container = mount({
      setup: () => () => (isShown.value ? h(Card) : null),
    });
    const element = container.firstElementChild as HTMLElement;
    return { element, spring, response, isShown, renders: () => renders };
  }

  it('moves the element, and renders nothing', async () => {
    const { element, spring, renders } = card();
    expect(element.style.translate).toBe('0px 100px');
    spring.to({ y: 0 });
    await frames();
    expect(element.getAnimations()).toHaveLength(1);
    element.getAnimations()[0]!.finish();
    await spring.settled;
    expect(spring.value('y')).toBe(0);
    expect(renders()).toBe(1);
  });

  it('uses the options it has now', () => {
    const { element, spring, response } = card();
    const duration = () =>
      Number(element.getAnimations()[0]!.effect!.getTiming().duration);
    response.value = 0.1;
    spring.to({ y: 0 });
    const quick = duration();
    response.value = 0.8;
    spring.set({ y: 100 });
    spring.to({ y: 0 });
    expect(duration()).toBeGreaterThan(quick * 7);
  });

  it('leaves nothing on the element once unmounted', async () => {
    const { element, spring, isShown } = card();
    spring.to({ y: 0 });
    const { settled } = spring;
    isShown.value = false;
    await nextTick();
    expect(element.isConnected).toBe(false);
    expect(element.getAnimations()).toEqual([]);
    expect(element.style.translate).toBe('');
    await settled;
  });
});

describe('createLayoutMotion', () => {
  const sortable = defineBehavior({
    name: 'sortable',
    parts: ['root'],
    itemParts: ['row'],
    props: { order: prop('') },
    setup(ctx) {
      createLayoutMotion(ctx, {
        part: 'row',
        response: 0.4,
        dampingRatio: 0.9,
        watch: ctx.props.order,
      });
      return {};
    },
    connect: () => ({ root: { attrs: {} } }),
    connectItem: () => ({ attrs: {} }),
  });

  /** How far each row is from its place, as it starts to move. */
  const shifts = (container: Element) =>
    [...container.querySelectorAll('li')].map((row) => {
      const [animation] = row.getAnimations();
      if (!animation) return `${row.textContent} 0`;
      animation.pause();
      animation.currentTime = 0;
      const [, y = '0'] = getComputedStyle(row).translate.split(' ');
      return `${row.textContent} ${Math.round(parseFloat(y))}`;
    });

  it('slides the rows Vue moves, adds and removes, with no render of its own', async () => {
    const order = ref('abc');
    let renders = 0;
    const container = mount({
      setup() {
        const list = useBehavior(sortable, () => ({ order: order.value }));
        return () => {
          renders++;
          return h(
            'ul',
            { ...list.parts.root, style: 'margin: 0; padding: 0' },
            [...order.value].map((key) =>
              h(
                'li',
                {
                  key,
                  ...list.getItemProps('row', key),
                  style: 'display: block; height: 20px',
                },
                key,
              ),
            ),
          );
        };
      },
    });
    await frames();
    expect(shifts(container)).toEqual(['a 0', 'b 0', 'c 0']);
    renders = 0;
    const show = async (next: string) => {
      for (const row of container.querySelectorAll('li')) {
        row.getAnimations()[0]?.finish();
      }
      await frames();
      order.value = next;
      await nextTick();
      await Promise.resolve();
    };
    await show('cab');
    expect(shifts(container)).toEqual(['c 40', 'a -20', 'b -20']);
    await show('cb');
    expect(shifts(container)).toEqual(['c 0', 'b 20']);
    await show('dcb');
    expect(shifts(container)).toEqual(['d 0', 'c -20', 'b -20']);
    // One render for each new order, and none for the motion.
    expect(renders).toBe(3);
  });
});
