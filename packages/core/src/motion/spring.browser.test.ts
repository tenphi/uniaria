import { afterEach, describe, expect, it, vi } from 'vitest';

import { createPresence } from '../dom/presence';
import { partEffect } from '../dom/types';
import { solveSpring } from '../gesture';
import { createInstance, defineBehavior, prop } from '../runtime';
import { createSpring } from './index';
import type { ElementSpring } from './index';

const SHEET = { response: 0.4, dampingRatio: 0.8 };

const springs: ElementSpring[] = [];

afterEach(() => {
  for (const spring of springs.splice(0)) spring.cancel();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function box(style = '') {
  const element = document.createElement('div');
  element.setAttribute('style', `width: 100px; height: 100px; ${style}`);
  document.body.append(element);
  return element;
}

function spring(...args: Parameters<typeof createSpring>) {
  const created = createSpring(...args);
  springs.push(created);
  return created;
}

/** The one animation on the element, held at `time` so it can be read. */
function hold(element: Element, time: number): Animation {
  const [animation, ...others] = element.getAnimations();
  expect(others).toEqual([]);
  animation!.pause();
  animation!.currentTime = time;
  return animation!;
}

const translateOf = (element: Element) =>
  getComputedStyle(element)
    .translate.split(' ')
    .map((part) => parseFloat(part));

function reduceMotion() {
  vi.spyOn(window, 'matchMedia').mockReturnValue({
    matches: true,
  } as MediaQueryList);
}

describe('createSpring', () => {
  it('puts values there at once with set()', () => {
    const element = box();
    const sheet = spring(element, SHEET);
    sheet.set({ x: 10, y: 120, scale: 0.5, rotate: 45, opacity: 0.25 });
    sheet.set({ '--panel-height': 80 });
    expect(element.style.translate).toBe('10px 120px');
    expect(element.style.scale).toBe('0.5');
    expect(element.style.rotate).toBe('45deg');
    expect(element.style.opacity).toBe('0.25');
    expect(element.style.getPropertyValue('--panel-height')).toBe('80');
    expect(element.getAnimations()).toEqual([]);
    expect([sheet.value('y'), sheet.velocity('y')]).toEqual([120, 0]);
  });

  it('follows the spring all the way, and leaves the end inline', async () => {
    const element = box();
    const sheet = spring(element, SHEET);
    sheet.set({ y: 400 });
    sheet.to({ y: 0 });
    expect(element.style.translate.replace(/ 0px$/, '')).toBe('0px');
    const solved = solveSpring(0.4, 0.8, 400, 0);
    const animation = hold(element, 0);
    for (const time of [0, 20, 80, 150, 240, 400]) {
      animation.currentTime = time;
      const [, y = 0] = translateOf(element);
      expect(Math.abs(y - solved.position(time)), `${time} ms`).toBeLessThan(1);
      expect(sheet.value('y')).toBeCloseTo(solved.position(time), 6);
      expect(sheet.velocity('y')).toBeCloseTo(solved.velocity(time), 6);
    }
    animation.play();
    await sheet.settled;
    expect(element.getAnimations()).toEqual([]);
    expect(translateOf(element)[1] ?? 0).toBe(0);
    expect([sheet.value('y'), sheet.velocity('y')]).toEqual([0, 0]);
  });

  it('is caught where it shows, and turns around at the speed it has', () => {
    const element = box();
    const sheet = spring(element, SHEET);
    sheet.set({ y: 400 });
    sheet.to({ y: 0 });
    hold(element, 90);
    const [, shown = 0] = translateOf(element);
    const at = sheet.value('y');
    const speed = sheet.velocity('y');
    expect(speed).toBeLessThan(-1);

    sheet.to({ y: 400 });
    const animation = hold(element, 0);
    expect(Math.abs(translateOf(element)[1]! - shown)).toBeLessThan(1);
    expect(sheet.value('y')).toBeCloseTo(at, 6);
    expect(sheet.velocity('y')).toBeCloseTo(speed, 6);
    // Still on its way down before it comes back up.
    animation.currentTime = 16;
    expect(translateOf(element)[1]).toBeLessThan(shown);
  });

  it('starts at the speed of a release', () => {
    const element = box();
    const sheet = spring(element, SHEET);
    sheet.set({ y: 100 });
    sheet.to({ y: 100 }, { velocity: { y: 2 } });
    const animation = hold(element, 0);
    expect(sheet.velocity('y')).toBe(2);
    animation.currentTime = 10;
    expect(translateOf(element)[1]).toBeGreaterThan(115);
  });

  it('moves x and y on springs of their own', () => {
    const element = box();
    const card = spring(element, SHEET);
    card.set({ x: 300, y: 300 });
    card.to({ x: 0, y: 0 });
    hold(element, 100);
    const x = card.value('x');
    const speed = card.velocity('x');
    // `y` turns around; `x` goes on as if nothing happened.
    card.to({ y: 300 });
    const animation = hold(element, 0);
    expect(card.value('x')).toBeCloseTo(x, 6);
    expect(card.velocity('x')).toBeCloseTo(speed, 6);
    animation.currentTime = 50;
    const solved = solveSpring(0.4, 0.8, 300, 0);
    expect(card.value('x')).toBeCloseTo(solved.position(150), 6);
    // Held under the finger on one axis, it still moves on the other.
    card.set({ y: 40 });
    expect(card.value('y')).toBe(40);
    expect(card.value('x')).toBeCloseTo(solved.position(150), 6);
    expect(element.getAnimations()).toHaveLength(1);
  });

  it('starts scale and opacity from 1, the rest from 0', () => {
    const element = box();
    const card = spring(element, SHEET);
    const names = ['x', 'y', 'scale', 'rotate', 'opacity', '--size'] as const;
    expect(names.map((name) => card.value(name))).toEqual([0, 0, 1, 0, 1, 0]);
    card.to({ scale: 0.5, opacity: 0 });
    const animations = element.getAnimations();
    expect(animations).toHaveLength(2);
    for (const animation of animations) {
      animation.pause();
      animation.currentTime = 0;
    }
    expect(getComputedStyle(element).scale).toBe('1');
    expect(getComputedStyle(element).opacity).toBe('1');
  });

  it('moves a CSS variable a frame at a time', () => {
    const element = box('height: calc(var(--panel-height) * 1px)');
    const panel = spring(element, SHEET);
    panel.set({ '--panel-height': 0 });
    panel.to({ '--panel-height': 300 });
    const animation = hold(element, 0);
    const heights = new Set<number>();
    for (let time = 0; time < 200; time += 10) {
      animation.currentTime = time;
      heights.add(element.offsetHeight);
      expect(
        Math.abs(element.offsetHeight - panel.value('--panel-height')),
      ).toBeLessThan(14);
    }
    expect(heights.size).toBeGreaterThan(15);
  });

  it('waits first with a delay, held where it was', () => {
    const element = box();
    const row = spring(element, SHEET);
    row.set({ y: 80 });
    row.to({ y: 0 }, { delay: 100 });
    const animation = hold(element, 60);
    expect(translateOf(element)[1]).toBe(80);
    expect([row.value('y'), row.velocity('y')]).toEqual([80, 0]);
    animation.currentTime = 180;
    expect(row.value('y')).toBeCloseTo(
      solveSpring(0.4, 0.8, 80, 0).position(80),
      6,
    );
  });

  it('settles once nothing moves, also when sent elsewhere meanwhile', async () => {
    const element = box();
    const sheet = spring(element, { response: 0.05, dampingRatio: 1 });
    await sheet.settled;
    sheet.to({ y: 50 });
    const { settled } = sheet;
    const onSettled = vi.fn();
    void settled.then(onSettled);
    sheet.to({ y: 100 });
    await Promise.resolve();
    expect(onSettled).not.toHaveBeenCalled();
    await settled;
    expect(sheet.value('y')).toBe(100);
    expect(element.getAnimations()).toEqual([]);
  });

  it('stops where it is, and settles', async () => {
    const element = box();
    const sheet = spring(element, SHEET);
    sheet.set({ y: 400 });
    sheet.to({ y: 0 });
    hold(element, 90);
    const at = sheet.value('y');
    sheet.stop();
    await sheet.settled;
    expect(element.getAnimations()).toEqual([]);
    expect(translateOf(element)[1]).toBeCloseTo(at, 1);
    expect([sheet.value('y'), sheet.velocity('y')]).toEqual([at, 0]);
  });

  it('takes away only what it wrote with cancel()', async () => {
    const element = box('opacity: 0.5; color: red');
    const sheet = spring(element, SHEET);
    sheet.to({ y: 100, opacity: 1 });
    sheet.cancel();
    await sheet.settled;
    expect(element.getAnimations()).toEqual([]);
    expect(element.style.translate).toBe('');
    expect(element.style.opacity).toBe('0.5');
    expect(element.style.color).toBe('red');
    expect(sheet.value('y')).toBe(0);
  });

  it('lands at once under reduced motion, and settles', async () => {
    reduceMotion();
    const element = box();
    const sheet = spring(element, SHEET);
    sheet.set({ y: 400 });
    sheet.to({ y: 0 }, { velocity: { y: 3 }, delay: 100 });
    expect(element.getAnimations()).toEqual([]);
    expect(translateOf(element)[1] ?? 0).toBe(0);
    await sheet.settled;
  });

  it('forces no layout or style when it is interrupted', () => {
    const element = box();
    const sheet = spring(element, SHEET);
    const styles = vi.spyOn(window, 'getComputedStyle');
    const rects = vi.spyOn(element, 'getBoundingClientRect');
    sheet.to({ y: 100 });
    sheet.to({ y: 0 });
    sheet.stop();
    expect(styles).not.toHaveBeenCalled();
    expect(rects).not.toHaveBeenCalled();
  });

  it('follows the element it is given now', () => {
    const elements = [box(), box()];
    let index = 0;
    const card = spring(() => elements[index] ?? null, SHEET);
    card.set({ x: 20 });
    card.to({ x: 0 });
    index = 1;
    card.set({ y: 30 });
    expect(elements[0]!.getAnimations()).toEqual([]);
    expect(elements[1]!.style.translate).toBe('0px 30px');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    index = 2;
    card.to({ y: 0 });
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('refuses what is not a number, and leaves the element as it is', () => {
    const element = box();
    const sheet = spring(element, SHEET);
    sheet.set({ y: 40 });
    expect(() => sheet.to({ y: Number.NaN })).toThrow(RangeError);
    expect(element.style.translate).toBe('0px 40px');
    expect(sheet.value('y')).toBe(40);
    sheet.to({ y: undefined, x: 10 });
    expect(sheet.value('y')).toBe(40);
  });
});

describe('createSpring in a definition', () => {
  /** A sheet that springs up as it opens, and away as it closes. */
  const sheet = defineBehavior({
    name: 'sheet',
    parts: ['root'],
    props: { isOpen: prop(true) },
    setup(ctx) {
      const presence = createPresence(ctx, {
        part: 'root',
        isOpen: ctx.props.isOpen,
      });
      let spring: ElementSpring | null = null;
      partEffect(ctx, 'root', (element) => {
        spring = createSpring(element, { response: 0.8, dampingRatio: 1 });
        return () => spring?.cancel();
      });
      ctx.watch(ctx.props.isOpen, (isOpen) =>
        spring?.to({ y: isOpen ? 0 : 400 }),
      );
      return presence;
    },
    expose: ({ api }) => ({
      isShown: api.isShown(),
      isExiting: api.isExiting(),
    }),
    connect: () => ({ root: { attrs: {} } }),
  });

  function mount() {
    const element = box();
    const instance = createInstance(sheet, { props: { isOpen: true } });
    instance.attach('root', element);
    instance.start();
    const set = (isOpen: boolean) => {
      instance.setProps({ isOpen });
      instance.sync();
    };
    return { element, instance, set };
  }

  it('keeps a closing part shown until the spring is there', async () => {
    const { element, instance, set } = mount();
    set(false);
    expect(instance.getState()).toEqual({ isShown: true, isExiting: true });
    // Presence would hide it on the next frame with nothing playing.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(instance.getState().isExiting).toBe(true);
    element.getAnimations()[0]!.finish();
    await vi.waitFor(() =>
      expect(instance.getState()).toEqual({ isShown: false, isExiting: false }),
    );
    instance.stop();
  });

  it('leaves no animation behind when the instance stops', () => {
    const { element, instance, set } = mount();
    set(false);
    expect(element.getAnimations()).toHaveLength(1);
    instance.stop();
    expect(element.getAnimations()).toEqual([]);
    expect(element.style.translate).toBe('');
  });
});
