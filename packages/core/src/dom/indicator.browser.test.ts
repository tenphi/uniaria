import { afterEach, describe, expect, it, vi } from 'vitest';

import { createInstance, defineBehavior, prop } from '../runtime';
import { createHostBinder } from './host-binder';
import {
  createIndicator,
  directionBetween,
  indicatorStyle,
  measureBox,
} from './indicator';

/**
 * A list 400px wide with a 2px border and padding 5px 30px 5px 10px, and
 * three tabs of 60px by 20px with 4px before each.
 */
function list(options: { dir?: string; around?: string; list?: string } = {}) {
  const box = document.createElement('div');
  box.dir = options.dir ?? 'ltr';
  box.setAttribute('style', options.around ?? '');
  box.innerHTML =
    `<div style="display: flex; width: 400px; margin: 0; padding: 5px 30px 5px 10px; border: 2px solid; ${options.list ?? ''}">` +
    ['a', 'b', 'c']
      .map(
        (name) =>
          `<button data-name="${name}" style="flex: none; width: 60px; height: 20px; margin: 0; margin-inline-start: 4px; padding: 0; border: 0; box-sizing: border-box">${name}</button>`,
      )
      .join('') +
    '</div>';
  document.body.append(box);
  const container = box.firstElementChild as HTMLElement;
  const tab = (name: string) =>
    container.querySelector<HTMLElement>(`[data-name="${name}"]`)!;
  return { box, container, tab };
}

const stops: (() => void)[] = [];

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const rounded = (box: ReturnType<typeof measureBox>) =>
  Object.fromEntries(
    Object.entries(box).map(([side, value]) => [side, Math.round(value)]),
  );

describe('measureBox', () => {
  it("measures a tab's border box against the list's padding box", () => {
    const { container, tab } = list();
    expect(rounded(measureBox(tab('b'), container))).toEqual({
      start: 78,
      end: 302,
      top: 5,
      bottom: 5,
      width: 60,
      height: 20,
    });
  });

  it('measures start and end from the right in right-to-left text', () => {
    const { container, tab } = list({ dir: 'rtl' });
    expect(rounded(measureBox(tab('a'), container))).toMatchObject({
      start: 34,
      end: 346,
    });
  });

  it('leaves out a scale around the list and a transform on the tab', () => {
    const { container, tab } = list({
      around: 'transform: scale(0.5); transform-origin: 0 0',
    });
    tab('c').style.transform = 'scale(0.8)';
    expect(rounded(measureBox(tab('c'), container))).toMatchObject({
      start: 142,
      width: 60,
      height: 20,
    });
  });

  it("measures over a scrolled list's content", () => {
    const { container, tab } = list({ list: 'width: 100px; overflow: auto' });
    container.scrollLeft = 50;
    expect(rounded(measureBox(tab('c'), container)).start).toBe(142);
  });

  it('keeps right to left right in a scrolled list', () => {
    const { container, tab } = list({
      dir: 'rtl',
      list: 'width: 100px; overflow: auto',
    });
    container.scrollLeft = -50;
    expect(rounded(measureBox(tab('c'), container)).start).toBe(162);
  });
});

describe('directionBetween', () => {
  it('is physical along the orientation, and none without both', () => {
    const { tab } = list();
    expect(directionBetween(tab('a'), tab('c'), 'horizontal')).toBe('right');
    expect(directionBetween(tab('c'), tab('a'), 'horizontal')).toBe('left');
    expect(directionBetween(tab('a'), tab('a'), 'horizontal')).toBe('none');
    expect(directionBetween(null, tab('a'), 'horizontal')).toBe('none');
    document.body.replaceChildren();
    const rtl = list({ dir: 'rtl' });
    expect(directionBetween(rtl.tab('a'), rtl.tab('b'), 'horizontal')).toBe(
      'left',
    );
  });

  it('is up or down in a column', () => {
    const { tab } = list({ list: 'flex-direction: column' });
    expect(directionBetween(tab('a'), tab('b'), 'vertical')).toBe('down');
    expect(directionBetween(tab('c'), tab('a'), 'vertical')).toBe('up');
  });
});

describe('indicatorStyle', () => {
  it('writes the box in pixels, and removes it without one', () => {
    expect(
      indicatorStyle('tabs-indicator', {
        start: 14.0000001,
        end: 1,
        top: 2,
        bottom: 3,
        width: 60.25,
        height: 20,
      }),
    ).toEqual({
      '--tabs-indicator-start': '14px',
      '--tabs-indicator-end': '1px',
      '--tabs-indicator-top': '2px',
      '--tabs-indicator-bottom': '3px',
      '--tabs-indicator-width': '60.25px',
      '--tabs-indicator-height': '20px',
    });
    expect(indicatorStyle('x', null)['--x-start']).toBeUndefined();
  });
});

/** Two frames: a `ResizeObserver` reports, and its measure is written. */
const frames = () =>
  new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );

/**
 * A list bound to an instance whose indicator measures the tab `target`
 * names, through the binder, in `parent` (the body, or a shadow root).
 */
function bound(parent: ParentNode = document.body) {
  const strip = defineBehavior({
    name: 'strip',
    parts: ['list'],
    itemParts: ['tab'],
    props: { target: prop<string | null>(null) },
    setup(ctx) {
      const indicator = createIndicator(ctx, {
        part: 'list',
        itemPart: 'tab',
        target: () => {
          const key = ctx.props.target();
          return key === null
            ? null
            : (ctx.itemElement('tab', key) as HTMLElement | null);
        },
      });
      ctx.watch(ctx.props.target, () =>
        ctx.afterFlush(() => ctx.batch(indicator.measure)),
      );
      return { indicator };
    },
    expose: ({ api }) => ({ box: api.indicator.box() }),
    connect: ({ api }) => {
      const box = api.indicator.box();
      return {
        list: {
          attrs: { 'data-measured': box === null ? undefined : '' },
          style: indicatorStyle('strip', box),
        },
      };
    },
    connectItem: () => ({ attrs: {} }),
  });
  const { box, container, tab } = list();
  if (parent !== document.body) parent.append(box);
  const instance = createInstance(strip, { props: { target: 'b' } });
  const binder = createHostBinder(instance, box);
  binder.attach('list', container);
  for (const name of ['a', 'b', 'c']) binder.attachItem('tab', name, tab(name));
  instance.start();
  binder.start();
  let isStopped = false;
  const stop = () => {
    if (isStopped) return;
    isStopped = true;
    binder.stop();
    instance.stop();
  };
  stops.push(stop);
  return { instance, binder, container, tab, stop };
}

describe('createIndicator', () => {
  it("removes the box once the target's element detaches while its item stays", async () => {
    const { instance, binder, container, tab } = bound();
    await frames();
    expect(container.hasAttribute('data-measured')).toBe(true);
    expect(container.style.getPropertyValue('--strip-start')).toBe('78px');
    // Nothing resizes the list, which is as wide as before.
    const element = tab('b');
    binder.attachItem('tab', 'b', null);
    element.remove();
    await frames();
    expect(instance.getState().box).toBeNull();
    expect(container.hasAttribute('data-measured')).toBe(false);
    expect(container.style.getPropertyValue('--strip-start')).toBe('');
  });

  it('disconnects its observers when it stops', async () => {
    const disconnects = vi.spyOn(ResizeObserver.prototype, 'disconnect');
    const watchers = Symbol.for('@uniaria/direction-watchers/v1');
    const { instance, stop } = bound();
    await frames();
    expect(watchers in document).toBe(true);
    expect(instance.getState().box).not.toBeNull();
    stop();
    expect(disconnects).toHaveBeenCalled();
    expect(watchers in document).toBe(false);
    // The box went with the container, and no measure brings it back.
    await frames();
    expect(instance.getState().box).toBeNull();
  });

  it('shares one dir observer per root between indicators', async () => {
    const observes = vi.spyOn(MutationObserver.prototype, 'observe');
    const first = bound();
    const second = bound();
    await frames();
    const dirObservers = () =>
      observes.mock.calls.filter(
        ([target, init]) =>
          target === document && init?.attributeFilter?.includes('dir'),
      ).length;
    expect(dirObservers()).toBe(1);
    first.stop();
    second.stop();
  });

  it('follows a dir change in a shadow root around the list', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const shadow = host.attachShadow({ mode: 'open' });
    const wrapper = document.createElement('div');
    shadow.append(wrapper);
    const { container } = bound(wrapper);
    await frames();
    expect(container.style.getPropertyValue('--strip-start')).toBe('78px');
    // The box `list()` makes says `ltr`: the flip comes from above it.
    (container.parentElement as HTMLElement).removeAttribute('dir');
    await frames();
    wrapper.dir = 'rtl';
    await frames();
    expect(container.style.getPropertyValue('--strip-start')).toBe('98px');
  });
});
