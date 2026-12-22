/**
 * `useSpring`: an element moved with no render, the latest options, and
 * what is left on unmount and in StrictMode. And `createLayoutMotion` in a
 * definition React renders: rows React moves, adds and removes slide.
 */

import { defineBehavior, prop } from '@uniaria/core';
import { createLayoutMotion } from '@uniaria/core/motion';
import { StrictMode, useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { useBehavior } from './index';
import { useSpring } from './motion';
import type { ElementSpring } from './motion';

const roots: Root[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) root.unmount();
  document.body.replaceChildren();
});

function mount(node: ReactNode) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  roots.push(root);
  const render = (next: ReactNode) => flushSync(() => root.render(next));
  render(node);
  return { container, render, root };
}

const frames = () =>
  new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );

let renders = 0;
let card: ElementSpring;

function Card({ response = 0.4 }: { readonly response?: number }) {
  renders++;
  const ref = useRef<HTMLDivElement>(null);
  const spring = useSpring(ref, { response, dampingRatio: 0.8 });
  card = spring;
  useLayoutEffect(() => {
    spring.set({ y: 100 });
  }, [spring]);
  return <div ref={ref}>Card</div>;
}

describe('useSpring', () => {
  it('moves the element, and renders nothing', async () => {
    const { container, render } = mount(<Card />);
    const element = container.firstElementChild as HTMLElement;
    expect(element.style.translate).toBe('0px 100px');
    const first = card;
    render(<Card />);
    expect(card).toBe(first);
    renders = 0;
    card.to({ y: 0 });
    await frames();
    expect(element.getAnimations()).toHaveLength(1);
    element.getAnimations()[0]!.finish();
    await card.settled;
    expect(card.value('y')).toBe(0);
    expect(renders).toBe(0);
  });

  it('uses the options of the last render', () => {
    const { container, render } = mount(<Card response={0.1} />);
    const [element] = container.children;
    const duration = () =>
      Number(element!.getAnimations()[0]!.effect!.getTiming().duration);
    card.to({ y: 0 });
    const quick = duration();
    render(<Card response={0.8} />);
    card.set({ y: 100 });
    card.to({ y: 0 });
    expect(duration()).toBeGreaterThan(quick * 7);
  });

  it('leaves nothing on the element once unmounted', async () => {
    const { container, root } = mount(<Card />);
    const element = container.firstElementChild as HTMLElement;
    card.to({ y: 0 });
    const { settled } = card;
    flushSync(() => root.unmount());
    expect(element.getAnimations()).toEqual([]);
    expect(element.style.translate).toBe('');
    await settled;
  });

  it('works in StrictMode, which runs effects twice', () => {
    const { container } = mount(
      <StrictMode>
        <Card />
      </StrictMode>,
    );
    const element = container.firstElementChild as HTMLElement;
    expect(element.style.translate).toBe('0px 100px');
    card.to({ y: 0 });
    expect(element.getAnimations()).toHaveLength(1);
  });
});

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

function Rows({ order }: { readonly order: string }) {
  renders++;
  const list = useBehavior(sortable, { order });
  return (
    <ul {...list.parts.root} style={{ margin: 0, padding: 0 }}>
      {[...order].map((key) => (
        <li
          key={key}
          {...list.getItemProps('row', key)}
          style={{ display: 'block', height: 20 }}
        >
          {key}
        </li>
      ))}
    </ul>
  );
}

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

describe('createLayoutMotion', () => {
  it('slides the rows React moves, adds and removes, with no render of its own', async () => {
    const { container, render } = mount(<Rows order="abc" />);
    await frames();
    expect(shifts(container)).toEqual(['a 0', 'b 0', 'c 0']);
    renders = 0;
    render(<Rows order="cab" />);
    await Promise.resolve();
    expect(shifts(container)).toEqual(['c 40', 'a -20', 'b -20']);
    for (const row of container.querySelectorAll('li')) {
      row.getAnimations()[0]!.finish();
    }
    await frames();

    render(<Rows order="cb" />);
    await Promise.resolve();
    expect(shifts(container)).toEqual(['c 0', 'b 20']);
    container.querySelectorAll('li')[1]!.getAnimations()[0]!.finish();
    await frames();

    render(<Rows order="dcb" />);
    await Promise.resolve();
    expect(shifts(container)).toEqual(['d 0', 'c -20', 'b -20']);
    // One render for each new order, and none for the motion.
    expect(renders).toBe(3);
  });
});
