import { afterEach, describe, expect, it } from 'vitest';

import { createInstance, defineBehavior } from '../runtime';
import { virtualizer as engine } from '../virtual';
import { createHostBinder } from './host-binder';
import { createVirtualizer } from './virtualizer';
import type { VirtualizerHandle, VirtualizerOptions } from './virtualizer';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

const keysOf = (count: number) =>
  Array.from({ length: count }, (_, index) => `row-${index}`);

const frame = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );

interface MountOptions extends Partial<
  Omit<VirtualizerOptions, 'keys' | 'scroller' | 'items'>
> {
  readonly count?: number;
  /** A row's rendered height (width when horizontal), by key. 20 by default. */
  readonly rendered?: (key: string) => number;
  /** A sticky header inside the scroller, before the rows' box, in px. */
  readonly header?: number;
  readonly dir?: 'ltr' | 'rtl';
  /** Render the scroller hidden, so it has no size. */
  readonly isHidden?: boolean;
  /** Start without the engine, until `setVirtualized(true)`. */
  readonly isVirtualizedAtFirst?: boolean;
}

/**
 * A log: a scroller 200 px long around a box of rows, each row rendered
 * when `renderedKeys` lists it, the way a consumer renders them.
 */
function mount(options: MountOptions = {}) {
  let keys = keysOf(options.count ?? 1000);
  const keyListeners = new Set<() => void>();
  let setVirtualized: (value: boolean) => void = () => undefined;
  let setMeasured: (value: boolean) => void = () => undefined;
  const isHorizontal = options.isHorizontal?.() ?? false;
  const definition = defineBehavior({
    name: 'log',
    parts: ['scroller', 'list'],
    itemParts: ['row'],
    props: {},
    setup(ctx) {
      const version = ctx.state(0);
      keyListeners.add(() => version.set(version.get() + 1));
      const isVirtualized = ctx.state(options.isVirtualizedAtFirst ?? true);
      setVirtualized = (value) => isVirtualized.set(value);
      const isMeasured = ctx.state(false);
      setMeasured = (value) => isMeasured.set(value);
      return createVirtualizer(ctx, {
        virtualizer: () => (isVirtualized.get() ? engine : undefined),
        shouldMeasureItems: () => isMeasured.get(),
        scroller: 'scroller',
        list: 'list',
        items: 'row',
        keys: () => (version.get(), keys),
        overscan: () => 2,
        ...options,
      });
    },
    expose: ({ api }) => ({ renderedKeys: api.renderedKeys() }),
    connect: ({ api }) => ({
      scroller: { attrs: {}, style: api.scrollerStyle() },
      list: { attrs: {}, style: api.listStyle() },
    }),
    connectItem: ({ api }, _part, key) => ({
      attrs: {
        'aria-posinset': api.position(key)?.toString(),
        'aria-setsize': api.setSize()?.toString(),
      },
      style: api.itemStyle(key),
    }),
  });
  const host = document.createElement('uni-log');
  host.dir = options.dir ?? 'ltr';
  const scroller = document.createElement('div');
  scroller.setAttribute(
    'style',
    isHorizontal
      ? 'width: 200px; height: 40px; overflow: auto'
      : `height: 200px; width: 300px; overflow: auto;${options.isHidden ? ' display: none' : ''}`,
  );
  if (options.header) {
    const header = document.createElement('div');
    header.setAttribute(
      'style',
      `position: sticky; top: 0; height: ${options.header}px; z-index: 1`,
    );
    scroller.append(header);
  }
  const list = document.createElement('div');
  scroller.append(list);
  host.append(scroller);
  document.body.append(host);

  const instance = createInstance(definition, { props: {} });
  const binder = createHostBinder(instance, host);
  binder.attach('scroller', scroller);
  binder.attach('list', list);
  const api = instance.api as unknown as VirtualizerHandle;
  const rows = new Map<string, HTMLElement>();
  const size = options.rendered ?? (() => 20);
  const render = () => {
    const wanted = new Set(api.renderedKeys());
    for (const [key, row] of rows) {
      if (wanted.has(key)) continue;
      binder.attachItem('row', key, null);
      row.remove();
      rows.delete(key);
    }
    for (const key of wanted) {
      if (rows.has(key)) continue;
      const row = document.createElement('div');
      row.textContent = key;
      row.setAttribute(
        'style',
        isHorizontal
          ? `width: ${size(key)}px; height: 40px`
          : `height: ${size(key)}px; width: 100%`,
      );
      list.append(row);
      rows.set(key, row);
      binder.attachItem('row', key, row);
    }
  };
  const unsubscribe = instance.subscribe(render);
  render();
  // Firefox gives a scroller made in an earlier one's place its offset back,
  // and the engine starts where the scroller is: each test starts at the top.
  scroller.scrollTop = 0;
  scroller.scrollLeft = 0;
  instance.start();
  binder.start();
  stops.push(() => {
    unsubscribe();
    binder.stop();
    instance.stop();
  });
  return {
    instance,
    api,
    scroller,
    list,
    rows,
    rendered: () => api.renderedKeys(),
    /** New keys the store hasn't heard of yet, as a render before `sync()`. */
    replaceKeys(next: string[]) {
      keys = next;
    },
    header: () => scroller.firstElementChild as HTMLElement,
    setVirtualized: (value: boolean) =>
      instance.batch(() => setVirtualized(value)),
    setMeasured: (value: boolean) => instance.batch(() => setMeasured(value)),
    /** Where a row's top is in the scroller's view. */
    top: (key: string) =>
      rows.get(key)!.getBoundingClientRect().top -
      scroller.getBoundingClientRect().top,
    setKeys(next: string[]) {
      keys = next;
      instance.batch(() => {
        for (const listener of keyListeners) listener();
      });
    },
    async scroll(offset: number) {
      if (isHorizontal) scroller.scrollLeft = offset;
      else scroller.scrollTop = offset;
      scroller.dispatchEvent(new Event('scroll'));
      await frame();
    },
  };
}

/** Where a row sits along the axis, from its `translate`. */
const along = (row: HTMLElement, isHorizontal = false) => {
  const [x = '0', y = '0'] = row.style.translate.split(' ');
  return Number.parseFloat(isHorizontal ? x : y);
};

describe('createVirtualizer', () => {
  it('renders every key and writes no style without an engine', async () => {
    const log = mount({ count: 5, virtualizer: () => undefined });
    await frame();
    expect(log.rendered()).toEqual(keysOf(5));
    expect(log.api.isOn()).toBe(false);
    expect(log.api.range()).toBeNull();
    expect(log.list.style.position).toBe('');
    expect(log.rows.get('row-0')!.style.position).toBe('');
    expect(log.rows.get('row-0')!.hasAttribute('aria-setsize')).toBe(false);
  });

  it('renders the rows in view and the overscan, placed by their sizes', async () => {
    const log = mount({ itemSize: () => 20 });
    await frame();
    // 200 px of 20 px rows is 10 in view, and 2 past the edge.
    expect(log.rendered()).toEqual(keysOf(12));
    expect(log.list.style.position).toBe('relative');
    expect(log.list.style.blockSize).toBe('20000px');
    expect(log.scroller.style.overflowAnchor).toBe('none');
    const row = log.rows.get('row-3')!;
    expect(row.style.position).toBe('absolute');
    expect(along(row)).toBe(60);
    expect(row.getAttribute('aria-posinset')).toBe('4');
    expect(row.getAttribute('aria-setsize')).toBe('1000');
  });

  it('renders other rows as the view scrolls, and keeps the array until they change', async () => {
    const log = mount({ itemSize: () => 20 });
    await frame();
    const first = log.rendered();
    await log.scroll(4000);
    await expect.poll(() => log.rendered()[0]).toBe('row-198');
    expect(log.rendered()).toEqual(keysOf(212).slice(198));
    expect(log.rows.has('row-0')).toBe(false);
    expect(along(log.rows.get('row-200')!)).toBe(4000);
    // Rows 200 to 210 stay in view from 4005 px to 4010 px.
    await log.scroll(4005);
    await expect.poll(() => log.rendered().at(-1)).toBe('row-212');
    const now = log.rendered();
    await log.scroll(4010);
    expect(log.rendered()).toBe(now);
    expect(now).not.toBe(first);
  });

  it('keeps the kept keys rendered wherever the view is', async () => {
    const log = mount({ itemSize: () => 20, keep: () => ['row-500', null] });
    await frame();
    expect(log.rendered()).toContain('row-500');
    expect(along(log.rows.get('row-500')!)).toBe(10000);
    await log.scroll(8000);
    await expect.poll(() => log.rendered()[0]).toBe('row-398');
    expect(log.rendered()).toContain('row-500');
  });

  it('renders the first initialItemCount rows until the scroller has a size', async () => {
    const log = mount({
      itemSize: () => 20,
      isHidden: true,
      initialItemCount: () => 5,
      keep: () => ['row-40'],
    });
    await frame();
    expect(log.api.range()).toBeNull();
    expect(log.rendered()).toEqual([...keysOf(5), 'row-40']);
    log.scroller.style.display = '';
    // Firefox may restore an earlier scroller's offset here, so the rows are
    // read from the range rather than assumed at the top.
    await expect.poll(() => log.api.range()).not.toBeNull();
    const { start, end } = log.api.range()!;
    expect(end - start).toBeGreaterThanOrEqual(11);
    expect(log.rendered()).toEqual(
      [...keysOf(1000).slice(start, end + 1), 'row-40'].sort(
        (a, b) => Number(a.slice(4)) - Number(b.slice(4)),
      ),
    );
  });

  it('scrolls a row into view to the nearest edge, or to its start, center or end', async () => {
    const log = mount({ itemSize: () => 20 });
    await frame();
    log.api.scrollTo('row-100');
    await frame();
    // The nearest edge: the row's end at the view's end.
    expect(log.scroller.scrollTop).toBe(2020 - 200);
    log.api.scrollTo('row-300', { align: 'start' });
    await frame();
    expect(log.scroller.scrollTop).toBe(6000);
    log.api.scrollTo('row-300', { align: 'center' });
    await frame();
    expect(log.scroller.scrollTop).toBe(6000 - 90);
    log.api.scrollTo('row-300', { align: 'end' });
    await frame();
    expect(log.scroller.scrollTop).toBe(6020 - 200);
    await expect.poll(() => log.rendered()).toContain('row-300');
  });

  it('measures rows without an itemSize, and keeps a size with its key', async () => {
    const heights = (key: string) => (Number(key.slice(4)) % 2 === 0 ? 30 : 50);
    const log = mount({ count: 100, rendered: heights });
    await expect.poll(() => along(log.rows.get('row-2')!)).toBe(80);
    expect(along(log.rows.get('row-3')!)).toBe(110);
    // Reversed, the measured sizes move with their keys.
    log.setKeys(keysOf(100).reverse());
    await frame();
    expect(log.api.startOf('row-99')).toBe(0);
    expect(log.api.endOf('row-99')).toBe(50);
    expect(log.api.startOf('row-98')).toBe(50);
  });

  it('places the rows of a horizontal list along the inline axis, right to left too', async () => {
    const ltr = mount({
      count: 50,
      itemSize: () => 40,
      isHorizontal: () => true,
    });
    await frame();
    expect(ltr.list.style.inlineSize).toBe('2000px');
    expect(ltr.rendered()).toEqual(keysOf(7));
    expect(along(ltr.rows.get('row-2')!, true)).toBe(80);
    for (const stop of stops.splice(0)) stop();
    document.body.replaceChildren();

    const rtl = mount({
      count: 50,
      itemSize: () => 40,
      isHorizontal: () => true,
      dir: 'rtl',
    });
    await frame();
    expect(along(rtl.rows.get('row-2')!, true)).toBe(-80);
    expect(rtl.rows.get('row-2')!.style.insetInlineStart).toBe('0px');
  });

  it('calls onEnd once per row count as the view nears the last row', async () => {
    const ends: number[] = [];
    const log: ReturnType<typeof mount> = mount({
      count: 50,
      itemSize: () => 20,
      endThreshold: 5,
      onEnd: () => ends.push(log.api.setSize()!),
    });
    await frame();
    expect(ends).toEqual([]);
    // Rows 35 to 44 in view: within 5 rows of row 49.
    await log.scroll(700);
    await expect.poll(() => ends).toEqual([50]);
    await log.scroll(720);
    expect(ends).toEqual([50]);
    log.setKeys(keysOf(100));
    await log.scroll(1800);
    await expect.poll(() => ends).toEqual([50, 100]);
  });

  it('counts a sticky header before the rows in the scroll margin', async () => {
    const log = mount({ itemSize: () => 20, header: 40 });
    await frame();
    // 160 px of rows below the header: 8 in view, and 2 past the edge.
    expect(log.rendered()).toEqual(keysOf(10));
    const top = () =>
      log.rows.get('row-100')!.getBoundingClientRect().top -
      log.scroller.getBoundingClientRect().top;
    log.api.scrollTo('row-100', { align: 'start' });
    await frame();
    // The row shows right below the header, not under it.
    expect(log.scroller.scrollTop).toBe(2000);
    expect(along(log.rows.get('row-100')!)).toBe(2000);
    expect(top()).toBe(40);
    // Brought into view from below it, and back from above it.
    log.api.scrollTo('row-300');
    await frame();
    expect(log.scroller.scrollTop).toBe(40 + 6020 - 200);
    log.api.scrollTo('row-100');
    await frame();
    expect(top()).toBe(40);
    // Centred in the 160 px of rows below the header.
    log.api.scrollTo('row-100', { align: 'center' });
    await frame();
    expect(top()).toBe(40 + 80 - 10);
  });

  it('takes a new scroll margin when the content before the rows resizes', async () => {
    const log = mount({ itemSize: () => 20, header: 40 });
    await frame();
    log.header().style.height = '60px';
    await expect
      .poll(async () => {
        log.api.scrollTo('row-100', { align: 'start' });
        await frame();
        return (
          (log.rows.get('row-100')?.getBoundingClientRect().top ?? 0) -
          log.scroller.getBoundingClientRect().top
        );
      })
      .toBe(60);
  });

  it('scrolls a right-to-left horizontal list to a row', async () => {
    const rtl = mount({
      count: 50,
      itemSize: () => 40,
      isHorizontal: () => true,
      dir: 'rtl',
    });
    await frame();
    rtl.api.scrollTo('row-30', { align: 'start' });
    await frame();
    // Right to left, the offset runs below 0.
    expect(rtl.scroller.scrollLeft).toBe(-1200);
    await expect.poll(() => rtl.rendered()).toContain('row-30');
    rtl.api.scrollTo('row-2');
    await frame();
    expect(rtl.scroller.scrollLeft).toBe(-80);
  });

  it('keeps the scroll offset when it starts again', async () => {
    const log = mount({ itemSize: () => 20 });
    await frame();
    await log.scroll(4000);
    await expect.poll(() => log.rendered()[0]).toBe('row-198');
    log.instance.stop();
    log.instance.start();
    await frame();
    expect(log.scroller.scrollTop).toBe(4000);
    await expect.poll(() => log.rendered()[0]).toBe('row-198');
  });

  it('keeps the scroll offset when the virtualizer turns on', async () => {
    const log = mount({ itemSize: () => 20, isVirtualizedAtFirst: false });
    await frame();
    expect(log.rendered()).toHaveLength(1000);
    await log.scroll(800);
    log.setVirtualized(true);
    await frame();
    expect(log.scroller.scrollTop).toBe(800);
    await expect.poll(() => log.rendered()[0]).toBe('row-38');
  });

  it('keeps the first visible row in place when a row above it grows at the end', async () => {
    const log = mount({ count: 100, itemSize: () => 20 });
    log.setMeasured(true);
    await frame();
    // Scrolled to the end: rows 90 to 99 in view, 88 and 89 above it.
    await log.scroll(100_000);
    await expect.poll(() => log.rendered()[0]).toBe('row-88');
    const before = log.top('row-95');
    log.rows.get('row-88')!.style.height = '60px';
    await expect.poll(() => log.list.style.blockSize).toBe('2040px');
    await frame();
    // The list grew below the old end, so the view could follow.
    expect(log.scroller.scrollTop).toBe(1840);
    expect(log.top('row-95')).toBe(before);
  });

  it('shows the rows where they were while the engine holds a correction', async () => {
    const log = mount({ count: 100, itemSize: () => 20 });
    log.setMeasured(true);
    await frame();
    await log.scroll(100_000);
    await expect.poll(() => log.rendered()[0]).toBe('row-88');
    const before = log.top('row-95');
    // Past the end, as an overscroll bounce reports it: the scroller can't
    // take a write, so the engine holds the correction.
    Object.defineProperty(log.scroller, 'scrollTop', {
      configurable: true,
      get: () => 1810,
      set: () => undefined,
    });
    log.scroller.dispatchEvent(new Event('scroll'));
    log.rows.get('row-88')!.style.height = '60px';
    // The grown row reaches up instead, and the rows below it stay put.
    await expect.poll(() => along(log.rows.get('row-88')!)).toBe(1760 - 40);
    expect(along(log.rows.get('row-95')!)).toBe(1900);
    expect(log.top('row-95')).toBe(before);
    expect(log.list.style.blockSize).toBe('2000px');
    // Back in range: the engine writes it, and the rows take their places.
    delete (log.scroller as { scrollTop?: number }).scrollTop;
    log.scroller.dispatchEvent(new Event('scroll'));
    await expect.poll(() => log.list.style.blockSize).toBe('2040px');
    await frame();
    expect(along(log.rows.get('row-95')!)).toBe(1940);
    expect(log.top('row-95')).toBe(before);
  });

  it('measures rows without a ResizeObserver loop error', async () => {
    const errors: string[] = [];
    const onError = (event: ErrorEvent) => errors.push(event.message);
    window.addEventListener('error', onError);
    try {
      const log = mount({ rendered: () => 50 });
      await frame();
      for (const offset of [1000, 2000, 3000]) {
        await log.scroll(offset);
        await frame();
      }
      expect(log.rendered().length).toBeGreaterThan(0);
    } finally {
      window.removeEventListener('error', onError);
    }
    expect(errors).toEqual([]);
  });

  it('measures the rows rendered before the virtualizer was set', async () => {
    const log = mount({
      count: 100,
      rendered: () => 50,
      isVirtualizedAtFirst: false,
    });
    await frame();
    log.setVirtualized(true);
    await expect.poll(() => along(log.rows.get('row-2')!)).toBe(100);
    expect(log.list.style.blockSize).not.toBe('');
  });

  it('drops measured sizes when the rows turn to an exact itemSize', async () => {
    const log = mount({ count: 100, itemSize: () => 20, rendered: () => 50 });
    log.setMeasured(true);
    await expect.poll(() => along(log.rows.get('row-2')!)).toBe(100);
    log.setMeasured(false);
    await frame();
    expect(along(log.rows.get('row-2')!)).toBe(40);
  });

  it('calls onEnd for the rows in view, not the overscan', async () => {
    const ends: number[] = [];
    const log = mount({
      count: 25,
      itemSize: () => 20,
      overscan: () => 10,
      onEnd: () => ends.push(1),
    });
    await frame();
    await frame();
    // Rows 0 to 9 in view, 19 with the overscan: row 14 is 10 from the end.
    expect(ends).toEqual([]);
    await log.scroll(100);
    await expect.poll(() => ends).toEqual([1]);
  });

  it('never lists a key past the end when the keys shrink before a sync', async () => {
    const log = mount({ itemSize: () => 20 });
    await frame();
    await log.scroll(4000);
    await expect.poll(() => log.rendered()[0]).toBe('row-198');
    // A render reads the state between new props and `sync()`.
    log.replaceKeys(keysOf(10));
    expect(log.rendered()).not.toContain(undefined);
    log.setKeys(keysOf(10));
    await frame();
    expect(log.rendered().length).toBeGreaterThan(0);
    expect(log.rendered()).not.toContain(undefined);
  });
});
