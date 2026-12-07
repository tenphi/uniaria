import { afterEach, describe, expect, it } from 'vitest';

import { createAutoScroll, scrolledAround } from './auto-scroll';
import type { AutoScroll, AutoScrolled } from './auto-scroll';

const scrolls: AutoScroll[] = [];
afterEach(() => {
  for (const scroll of scrolls.splice(0)) scroll.stop();
  document.body.replaceChildren();
  document.body.removeAttribute('style');
  window.scrollTo(0, 0);
});

const frames = (count: number) =>
  new Promise<void>((resolve) => {
    const step = (left: number) =>
      left ? requestAnimationFrame(() => step(left - 1)) : resolve();
    step(count);
  });

/** A 200 px tall scroller at the page's top left, holding 1000 px of rows. */
function scroller(style = '', content = 'height: 1000px') {
  const box = document.createElement('div');
  box.setAttribute(
    'style',
    `position: absolute; left: 20px; top: 20px; width: 200px; height: 200px; overflow: auto; ${style}`,
  );
  const inner = document.createElement('div');
  inner.setAttribute('style', content);
  box.append(inner);
  document.body.append(box);
  return { box, inner };
}

function make(options: Parameters<typeof createAutoScroll>[0] = {}) {
  const scroll = createAutoScroll(options);
  scrolls.push(scroll);
  return scroll;
}

describe('createAutoScroll', () => {
  it('scrolls the scroller under the pointer near its edge, faster nearer, and reports how far', async () => {
    const { box } = scroller();
    const seen: AutoScrolled[][] = [];
    const near = make({ onScroll: ({ scrolled }) => seen.push([...scrolled]) });
    // 4 px from the bottom edge: deep in the band.
    near.update(100, 216);
    await frames(5);
    const fast = box.scrollTop;
    expect(fast).toBeGreaterThan(30);
    expect(seen.at(-1)).toEqual([{ scroller: box, x: 0, y: fast }]);
    near.stop();
    box.scrollTop = 0;
    const far = make();
    // 44 px in from the bottom edge, near the band's start.
    far.update(100, 176);
    await frames(5);
    expect(box.scrollTop).toBeGreaterThan(0);
    expect(box.scrollTop).toBeLessThan(fast / 4);
  });

  it('scrolls nothing in the middle, and stops on stop()', async () => {
    const { box } = scroller();
    const scroll = make();
    scroll.update(100, 120);
    await frames(4);
    expect(box.scrollTop).toBe(0);
    scroll.update(100, 218);
    await frames(3);
    const at = box.scrollTop;
    expect(at).toBeGreaterThan(0);
    scroll.stop();
    await frames(3);
    expect(box.scrollTop).toBe(at);
  });

  it('scrolls toward the start, and sideways, each axis on its own', async () => {
    const { box } = scroller('', 'width: 1000px; height: 1000px');
    box.scrollTop = 300;
    box.scrollLeft = 300;
    const scroll = make();
    // The top left corner: up and left at once.
    scroll.update(22, 22);
    await frames(4);
    expect(box.scrollTop).toBeLessThan(300);
    expect(box.scrollLeft).toBeLessThan(300);
  });

  it('keeps a calm middle: a band is at most a third of its scroller', async () => {
    const { box } = scroller('height: 90px');
    const scroll = make({ edge: 48 });
    // 31 px below the top of a 90 px scroller, outside its 30 px band.
    scroll.update(100, 51 + 20);
    await frames(4);
    expect(box.scrollTop).toBe(0);
  });

  it('scrolls the innermost scroller first, then hands over to the one around it', async () => {
    const outer = document.createElement('div');
    outer.setAttribute(
      'style',
      'position: absolute; left: 0; top: 0; width: 300px; height: 300px; overflow: auto',
    );
    const filler = document.createElement('div');
    filler.setAttribute('style', 'height: 900px; padding-top: 60px');
    const inner = document.createElement('div');
    inner.setAttribute(
      'style',
      'height: 236px; overflow: auto; margin-inline: 20px',
    );
    const rows = document.createElement('div');
    rows.setAttribute('style', 'height: 300px');
    inner.append(rows);
    filler.append(inner);
    outer.append(filler);
    document.body.append(outer);
    const scroll = make({ speed: 10 });
    // Near the bottom of both.
    scroll.update(150, 294);
    await frames(2);
    expect(inner.scrollTop).toBeGreaterThan(0);
    expect(outer.scrollTop).toBe(0);
    await frames(15);
    // The inner one ran out, 64 px down: the outer one takes over.
    expect(inner.scrollTop).toBe(64);
    expect(outer.scrollTop).toBeGreaterThan(0);
  });

  it('keeps scrolling the last scroller at full speed past its edge, in line with it', async () => {
    const { box } = scroller();
    box.scrollTop = 400;
    const scroll = make({ speed: 10 });
    scroll.update(100, 30);
    await frames(2);
    const before = box.scrollTop;
    // Above the scroller, in line with it.
    scroll.update(100, 5);
    await frames(3);
    expect(before - box.scrollTop).toBeGreaterThanOrEqual(20);
    // Off to its side scrolls nothing.
    scroll.stop();
    const aside = make({ speed: 10 });
    const at = box.scrollTop;
    aside.update(400, 5);
    await frames(3);
    expect(box.scrollTop).toBe(at);
  });

  it('starts the edge past an inset, like a sticky header', async () => {
    const { box } = scroller();
    box.scrollTop = 300;
    const scroll = make({
      inset: (element) => (element === box ? { top: 60 } : 0),
    });
    // 70 px below the top: inside the band once the header is counted.
    scroll.update(100, 20 + 70);
    await frames(3);
    expect(box.scrollTop).toBeLessThan(300);
    scroll.stop();
    const plain = make();
    box.scrollTop = 300;
    plain.update(100, 20 + 70);
    await frames(3);
    expect(box.scrollTop).toBe(300);
  });

  it('scrolls the page near the window edge when nothing else scrolls', async () => {
    document.body.setAttribute('style', 'height: 4000px; margin: 0');
    const seen: AutoScrolled[][] = [];
    const scroll = make({
      onScroll: ({ scrolled }) => seen.push([...scrolled]),
    });
    scroll.update(50, window.innerHeight - 2);
    await frames(3);
    expect(window.scrollY).toBeGreaterThan(0);
    expect(seen.at(-1)).toEqual([
      { scroller: document.scrollingElement, x: 0, y: window.scrollY },
    ]);
  });

  it('scrolls no further than the end a scroller had as the drag reached it', async () => {
    // A dragged item translated by the scroll grows the content as it goes.
    const { box, inner } = scroller('', 'height: 300px');
    const scroll = make({
      onScroll: ({ scrolled }) => {
        inner.style.height = `${300 + scrolled[0]!.y}px`;
      },
    });
    scroll.update(100, 216);
    await frames(30);
    expect(box.scrollTop).toBeGreaterThan(90);
    expect(box.scrollTop).toBeLessThanOrEqual(100);
    // The next drag starts from the end the scroller has then.
    scroll.stop();
    scroll.update(100, 216);
    await frames(3);
    expect(box.scrollTop).toBeGreaterThan(100);
  });

  it('caps the page at the end it had as the drag reached it, too', async () => {
    const height = window.innerHeight + 300;
    document.body.setAttribute('style', `height: ${height}px; margin: 0`);
    const page = document.scrollingElement!;
    const end = page.scrollHeight - page.clientHeight;
    expect(end).toBeGreaterThan(200);
    const scroll = make({
      onScroll: ({ scrolled }) => {
        document.body.style.height = `${height + scrolled[0]!.y}px`;
      },
    });
    scroll.update(50, window.innerHeight - 2);
    await frames(40);
    expect(window.scrollY).toBeGreaterThan(end - 20);
    expect(window.scrollY).toBeLessThanOrEqual(end);
  });

  it('looks past the element `ignore` returns', async () => {
    const { box } = scroller();
    const cover = document.createElement('div');
    cover.setAttribute(
      'style',
      'position: absolute; left: 0; top: 0; width: 400px; height: 400px; overflow: auto',
    );
    cover.append(Object.assign(document.createElement('div'), {}));
    (cover.firstChild as HTMLElement).setAttribute('style', 'height: 2000px');
    document.body.append(cover);
    const scroll = make({ ignore: () => cover });
    scroll.update(100, 216);
    await frames(3);
    expect(box.scrollTop).toBeGreaterThan(0);
    expect(cover.scrollTop).toBe(0);
  });

  it('reports a scroll it didn’t do, of a scroller that was under the pointer, once', async () => {
    const { box } = scroller();
    const seen: AutoScrolled[][] = [];
    const scroll = make({
      onScroll: ({ scrolled }) => seen.push([...scrolled]),
    });
    // The middle: nothing to scroll by itself.
    scroll.update(100, 120);
    await frames(2);
    expect(seen).toEqual([]);
    // The wheel, the keyboard or a script.
    box.scrollTop = 40;
    await frames(2);
    expect(seen).toEqual([[{ scroller: box, x: 0, y: 40 }]]);
  });

  it('reports a scroll of the page, measured from where the drag began', async () => {
    document.body.style.height = '3000px';
    window.scrollTo(0, 20);
    // From 0 to 600 px in the viewport: the pointer stays far from its edges.
    const { box } = scroller('height: 600px');
    const seen: AutoScrolled[][] = [];
    const scroll = make({
      onScroll: ({ scrolled }) => seen.push([...scrolled]),
    });
    scroll.update(100, 300);
    window.scrollTo(0, 80);
    await frames(2);
    expect(seen).toEqual([
      [{ scroller: document.scrollingElement, x: 0, y: 60 }],
    ]);
    expect(box.scrollTop).toBe(0);
  });

  it('ignores a scroll of something that wasn’t around the pointer, and any after stop()', async () => {
    const { box } = scroller();
    const other = scroller('left: 300px');
    const seen: AutoScrolled[][] = [];
    const scroll = make({
      onScroll: ({ scrolled }) => seen.push([...scrolled]),
    });
    scroll.update(100, 120);
    other.box.scrollTop = 40;
    await frames(2);
    expect(seen).toEqual([]);
    scroll.stop();
    box.scrollTop = 40;
    await frames(2);
    expect(seen).toEqual([]);
  });
});

describe('scrolledAround', () => {
  it('sums how far the scrollers around an element went', () => {
    const { box, inner } = scroller();
    const page = document.scrollingElement!;
    expect(
      scrolledAround(inner, [
        { scroller: box, x: 0, y: 30 },
        { scroller: page, x: 0, y: 10 },
        { scroller: document.createElement('div'), x: 5, y: 5 },
      ]),
    ).toEqual({ x: 0, y: 40 });
    expect(scrolledAround(box, [{ scroller: box, x: 0, y: 30 }])).toEqual({
      x: 0,
      y: 0,
    });
    expect(scrolledAround(null, [])).toEqual({ x: 0, y: 0 });
  });
});
