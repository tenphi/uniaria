import { afterEach, describe, expect, it, vi } from 'vitest';

import { createHostBinder } from '../dom/host-binder';
import { createInstance, defineBehavior, prop } from '../runtime';
import { createLayoutMotion } from './index';
import type { LayoutMotionOptions } from './index';

const stops: (() => void)[] = [];

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

/** Two frames: the `ResizeObserver` has reported the items' places. */
const frames = () =>
  new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );

/** The items are measured in a microtask. */
const placed = () => Promise.resolve();

/** A list of rows 20px high, bound to an instance that slides them. */
async function list(
  keys: readonly string[],
  options: Partial<LayoutMotionOptions> = {},
) {
  const definition = defineBehavior({
    name: 'rows',
    parts: ['root'],
    itemParts: ['row'],
    props: { order: prop(keys.join('')) },
    setup(ctx) {
      const motion = createLayoutMotion(ctx, {
        part: 'row',
        response: 0.4,
        dampingRatio: 0.9,
        watch: ctx.props.order,
        ...options,
      });
      return { update: motion.update };
    },
    connect: () => ({ root: { attrs: {} } }),
    connectItem: () => ({ attrs: {} }),
  });
  const root = document.createElement('div');
  root.style.cssText = 'position: relative; width: 200px; overflow: auto';
  document.body.append(root);
  const instance = createInstance(definition, {});
  const binder = createHostBinder(instance, root);
  const rows = new Map<string, HTMLElement>();
  const add = (key: string, before: HTMLElement | null = null) => {
    const row = document.createElement('div');
    row.style.cssText = 'height: 20px; width: 200px';
    root.insertBefore(row, before);
    rows.set(key, row);
    binder.attachItem('row', key, row);
    return row;
  };
  binder.attach('root', root);
  for (const key of keys) add(key);
  instance.start();
  binder.start();
  const stop = () => {
    binder.stop();
    instance.stop();
  };
  stops.push(stop);
  await frames();
  return {
    root,
    instance,
    stop,
    add,
    row: (key: string) => rows.get(key)!,
    remove(key: string) {
      binder.attachItem('row', key, null);
      rows.get(key)!.remove();
      rows.delete(key);
    },
    /** Puts the rows in this order, as a framework would. */
    order(next: string) {
      for (const key of next) root.append(rows.get(key)!);
      instance.setProps({ order: next });
      instance.sync();
    },
    /** How far each row is from its place, held at `time`. */
    shifts(time = 0) {
      return [...rows].map(([key, row]) => {
        const [animation] = row.getAnimations();
        if (!animation) return `${key} 0`;
        animation.pause();
        animation.currentTime = time;
        const [, y = '0'] = getComputedStyle(row).translate.split(' ');
        return `${key} ${Math.round(parseFloat(y))}`;
      });
    },
  };
}

describe('createLayoutMotion', () => {
  it('slides the items a new order moves, from where they were', async () => {
    const rows = await list(['a', 'b', 'c', 'd']);
    expect(rows.shifts()).toEqual(['a 0', 'b 0', 'c 0', 'd 0']);
    rows.order('acbd');
    await placed();
    expect(rows.shifts()).toEqual(['a 0', 'b -20', 'c 20', 'd 0']);
    // Only what moved has an animation.
    expect(rows.row('a').getAnimations()).toEqual([]);
    expect(rows.shifts(120)[1]).not.toBe('b -20');
  });

  it('leaves nothing on an item once it is in place', async () => {
    const rows = await list(['a', 'b'], { response: 0.05, dampingRatio: 1 });
    rows.order('ba');
    await placed();
    const row = rows.row('a');
    expect(row.style.translate).not.toBe('');
    await vi.waitFor(() => expect(row.style.translate).toBe(''));
    expect(row.getAnimations()).toEqual([]);
  });

  it('closes the gap of an item that leaves, and opens one for an item that enters', async () => {
    const rows = await list(['a', 'b', 'c']);
    rows.remove('a');
    await placed();
    expect(rows.shifts()).toEqual(['b 20', 'c 20']);
    for (const key of ['b', 'c']) rows.row(key).getAnimations()[0]!.finish();
    await frames();
    rows.add('d', rows.row('c'));
    await placed();
    expect(rows.shifts()).toEqual(['b 0', 'c -20', 'd 0']);
  });

  it('catches an item on its way, where it shows and at its speed', async () => {
    const rows = await list(['a', 'b', 'c', 'd', 'e']);
    rows.order('bcdea');
    await placed();
    const row = rows.row('a');
    expect(rows.shifts(90)[0]).toMatch(/^a -\d+$/);
    const shown = row.getBoundingClientRect().top;
    rows.order('abcde');
    await placed();
    expect(rows.shifts()[0]).toMatch(/^a \d+$/);
    expect(Math.abs(row.getBoundingClientRect().top - shown)).toBeLessThan(1);
    // It was going down: it still is, for a moment.
    rows.shifts(16);
    expect(row.getBoundingClientRect().top).toBeGreaterThan(shown);
  });

  it('is one motion for several changes in one flush', async () => {
    const rows = await list(['a', 'b', 'c']);
    const animate = vi.spyOn(rows.row('c'), 'animate');
    rows.instance.batch(() => {
      rows.order('cab');
      rows.order('cba');
    });
    await placed();
    expect(rows.shifts()).toEqual(['a -40', 'b 0', 'c 40']);
    expect(animate).toHaveBeenCalledTimes(1);
  });

  it('starts each item a little after the one above it', async () => {
    const rows = await list(['a', 'b', 'c'], { stagger: 30 });
    rows.order('cab');
    await placed();
    expect(rows.shifts(29)).toEqual([
      'a -20',
      'b -20',
      expect.stringMatching(/^c 3\d$/),
    ]);
    expect(rows.shifts(59)[1]).toBe('b -20');
    // Caught on its way, one goes on at once.
    rows.shifts(120);
    rows.order('abc');
    await placed();
    const [, start] = rows.shifts(0)[1]!.split(' ');
    expect(rows.shifts(20)[1]).not.toBe(`b ${start}`);
  });

  it("doesn't slide on a scroll, a resize or an item that grows", async () => {
    const rows = await list(['a', 'b', 'c']);
    rows.root.style.height = '30px';
    await frames();
    rows.root.scrollTop = 20;
    rows.row('a').style.height = '50px';
    await frames();
    expect(rows.shifts()).toEqual(['a 0', 'b 0', 'c 0']);
    // The places it has now are the ones it slides from.
    rows.order('bac');
    await placed();
    expect(rows.shifts()).toEqual(['a -20', 'b 50', 'c 0']);
  });

  it('measures again when it is told to', async () => {
    const rows = await list(['a', 'b']);
    rows.root.style.display = 'flex';
    rows.root.style.flexDirection = 'column-reverse';
    rows.instance.api.update();
    expect(rows.shifts()).toEqual(['a -20', 'b 20']);
  });

  it('keeps the places of a list hidden for a while', async () => {
    const rows = await list(['a', 'b']);
    rows.root.style.display = 'none';
    await frames();
    rows.order('ba');
    await placed();
    expect(rows.shifts()).toEqual(['a 0', 'b 0']);
    rows.root.style.display = '';
    await frames();
    expect(rows.shifts()).toEqual(['a 0', 'b 0']);
  });

  it('lands at once under reduced motion', async () => {
    const rows = await list(['a', 'b']);
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
    } as MediaQueryList);
    rows.order('ba');
    await placed();
    expect(rows.shifts()).toEqual(['a 0', 'b 0']);
    expect(rows.row('a').style.translate).toBe('');
    vi.mocked(window.matchMedia).mockRestore();
    // It kept up with the places meanwhile.
    rows.order('ab');
    await placed();
    expect(rows.shifts()).toEqual(['a 20', 'b -20']);
  });

  it('leaves no animation behind when the instance stops', async () => {
    const rows = await list(['a', 'b']);
    rows.order('ba');
    await placed();
    expect(rows.row('a').getAnimations()).toHaveLength(1);
    rows.stop();
    for (const key of ['a', 'b']) {
      expect(rows.row(key).getAnimations()).toEqual([]);
      expect(rows.row(key).style.translate).toBe('');
    }
  });

  it('measures a long list with one layout', async () => {
    const keys = Array.from({ length: 26 }, (_, i) =>
      String.fromCharCode(97 + i),
    );
    const rows = await list(keys);
    const writes: string[] = [];
    for (const key of keys) {
      const row = rows.row(key);
      const { offsetTop } = Object.getOwnPropertyDescriptors(
        HTMLElement.prototype,
      );
      Object.defineProperty(row, 'offsetTop', {
        get() {
          writes.push('read');
          return offsetTop.get!.call(row) as number;
        },
      });
      const animate = row.animate.bind(row);
      row.animate = (...args) => {
        writes.push('write');
        return animate(...args);
      };
    }
    rows.order([...keys].reverse().join(''));
    await placed();
    expect(writes.lastIndexOf('read')).toBeLessThan(writes.indexOf('write'));
    expect(writes.filter((kind) => kind === 'write')).toHaveLength(26);
  });
});
