import {
  createCookieStorage,
  createSessionStorage,
} from '@uniaria/core/preferences';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';

import type { UniChangeEvent } from './define-element';
import './button';
import './splitter';
import type { UniSplitterElement } from './splitter';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

function render(html: string): UniSplitterElement {
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.append(container);
  return container.querySelector('uni-splitter')!;
}

/** Waits for the observer that reads the markup again. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

const MARKUP = `
  <uni-splitter>
    <div data-uni="splitter" style="width: 402px; height: 100px">
      <nav data-element="Panel" data-key="files" data-default-size="100px"
        data-min-size="40px" data-collapsible data-keep-size>Files</nav>
      <div data-element="Handle" data-key="files" aria-label="Files"
        style="flex: none; width: 2px"></div>
      <main data-element="Panel" data-key="editor" data-min-size="30">Editor</main>
    </div>
  </uni-splitter>`;

const handle = (host: Element, key: string) =>
  host.querySelector<HTMLElement>(
    `[data-element="Handle"][data-key="${key}"]`,
  )!;
const panel = (host: Element, key: string) =>
  host.querySelector<HTMLElement>(`[data-element="Panel"][data-key="${key}"]`)!;

describe('<uni-splitter>', () => {
  it('drags from beside a handle over a uni-button without pressing it', async () => {
    const host = render(MARKUP);
    const editor = panel(host, 'editor');
    // The first 6 pixels of Editor: its middle is 3 from the handle.
    editor.innerHTML =
      '<uni-button><button data-uni="button" style="display: block; box-sizing: border-box; width: 6px; height: 50px; padding: 0; border: 0"></button></uni-button>';
    await settle();
    const button = editor.querySelector('button')!;
    const seen: string[] = [];
    for (const type of ['press', 'click']) {
      button.addEventListener(type, () => seen.push(type));
      editor.firstElementChild!.addEventListener(type, () => seen.push(type));
    }
    for (const target of [button, editor]) {
      await pointer.down(button);
      await pointer.move(target);
      await pointer.up();
      expect(button.hasAttribute('data-pressed')).toBe(false);
    }
    // Longer than a release waits for its click.
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(seen).toEqual([]);
    expect(document.activeElement).toBe(handle(host, 'files'));
    expect(host.instance.getState().layout).not.toEqual({
      files: 25,
      editor: 75,
    });
  });

  it('reads its panels from the markup, sizes in pixels measured once it connects', () => {
    const host = render(MARKUP);
    expect(host.instance.getState().layout).toEqual({
      files: 25,
      editor: 75,
    });
    const files = handle(host, 'files');
    expect(files.getAttribute('tabindex')).toBe('0');
    // Files reaches 10 percent (40px of 400), and 70 before Editor's 30.
    expect(files.getAttribute('aria-valuemin')).toBe('0');
    expect(files.getAttribute('aria-valuemax')).toBe('70');
    expect(panel(host, 'files').hasAttribute('data-collapsible')).toBe(true);
    expect(panel(host, 'files').getBoundingClientRect().width).toBeCloseTo(
      100,
      0,
    );
    expect(host.panels).toEqual([
      {
        key: 'files',
        defaultSize: '100px',
        minSize: '40px',
        isCollapsible: true,
        shouldKeepSizeOnResize: true,
      },
      { key: 'editor', minSize: '30' },
    ]);
  });

  it("keeps the consumer's flex on a panel's new element (#601)", async () => {
    const host = render(MARKUP);
    const swap = async (style: string) => {
      const files = panel(host, 'files');
      const next = files.cloneNode(true) as HTMLElement;
      next.style.cssText = style;
      files.replaceWith(next);
      await settle();
      return next;
    };
    const pinned = await swap('flex: 0 0 120px');
    expect([pinned.style.flex, pinned.offsetWidth]).toEqual(['0 0 120px', 120]);
    handle(host, 'files').focus();
    await keyboard.press('ArrowRight');
    expect([pinned.style.flex, pinned.offsetWidth]).toEqual(['0 0 120px', 120]);
    // And back: one without it follows the layout.
    const free = await swap('');
    expect(getComputedStyle(free).flexGrow).toBe(
      String(host.instance.getState().layout['files']),
    );
  });

  it('follows its handle after its markup is put back', async () => {
    const host = render(MARKUP);
    await settle();
    const press = async (times: number) => {
      handle(host, 'files').focus();
      for (let time = 0; time < times; time++) {
        await keyboard.press('ArrowRight');
      }
    };
    const expectLayout = (name: string) => {
      const { layout } = host.instance.getState();
      expect(
        Number(getComputedStyle(panel(host, 'files')).flexGrow),
        name,
      ).toBeCloseTo(layout['files']!, 3);
      return layout['files']!;
    };
    const start = host.innerHTML;
    await press(5);
    const later = host.innerHTML;
    // From the start, then a later one, then the first again.
    for (const [index, html] of [start, later, start].entries()) {
      await press(3);
      host.innerHTML = html;
      await settle();
      const before = expectLayout(`put back ${index}`);
      await press(2);
      expect(expectLayout(`moved ${index}`)).toBeCloseTo(before + 2, 3);
    }
  });

  it.each([
    ['flex-shrink: 0', '25 0 0px', '26 0 0px'],
    ['flex-basis: 90px', '25 1 90px', '26 1 90px'],
    ['flex-grow: 5', '5 1 0px', '5 1 0px'],
    ['flex: none', '0 0 auto', '0 0 auto'],
  ])(
    '%s of a panel, and a key on the handle (#589)',
    async (own, ...flexes) => {
      const host = render(
        MARKUP.replace('data-key="files"', `data-key="files" style="${own}"`),
      );
      await settle();
      const flex = () => getComputedStyle(panel(host, 'files')).flex;
      const seen = [flex()];
      handle(host, 'files').focus();
      await keyboard.press('ArrowRight');
      seen.push(flex());
      expect(seen).toEqual(flexes);
    },
  );

  it('knows a size with many decimals again, after a drag', async () => {
    const host = render(
      MARKUP.replace(
        'data-default-size="100px"',
        'data-default-size="33.333333"',
      )
        .replace('data-min-size="40px" ', '')
        .replace(' data-keep-size', ''),
    );
    await settle();
    const grow = () => Number(getComputedStyle(panel(host, 'files')).flexGrow);
    const size = () => host.instance.getState().layout['files']!;
    panel(host, 'editor').innerHTML = '<i style="margin-left: 31px">x</i>';
    for (let round = 0; round < 2; round++) {
      await pointer.down(handle(host, 'files'));
      await pointer.move(panel(host, 'editor').querySelector('i')!);
      await pointer.up();
      const saved = host.innerHTML;
      handle(host, 'files').focus();
      await keyboard.press('ArrowLeft');
      host.innerHTML = saved;
      await settle();
      expect(grow(), `put back ${round}`).toBeCloseTo(size(), 3);
      const before = size();
      handle(host, 'files').focus();
      await keyboard.press('ArrowLeft');
      expect(size()).toBeCloseTo(before - 1, 3);
      expect(grow(), `moved ${round}`).toBeCloseTo(size(), 3);
    }
  });

  it.each(['100px', '25'])(
    'a panel of %s follows as it is collapsed and expanded twice, and its markup put back',
    async (size) => {
      const host = render(
        MARKUP.replace(
          'data-default-size="100px"',
          `data-default-size="${size}"`,
        ),
      );
      await settle();
      const grow = () =>
        Number(getComputedStyle(panel(host, 'files')).flexGrow);
      for (let round = 0; round < 2; round++) {
        host.collapse('files');
        expect(grow(), `collapsed ${round}`).toBe(0);
        const saved = host.innerHTML;
        host.innerHTML = saved;
        await settle();
        host.expand('files');
        expect(grow(), `expanded ${round}`).toBeCloseTo(
          host.instance.getState().layout['files']!,
          3,
        );
        expect(grow()).toBeGreaterThan(0);
        handle(host, 'files').focus();
        await keyboard.press('ArrowRight');
        expect(grow(), `moved ${round}`).toBeCloseTo(
          host.instance.getState().layout['files']!,
          3,
        );
      }
    },
  );

  it("keeps the consumer's flex on a new element of a collapsed panel", async () => {
    const host = render(MARKUP);
    await settle();
    host.collapse('files');
    const files = panel(host, 'files');
    const next = files.cloneNode(true) as HTMLElement;
    next.style.cssText = 'flex: 0 0 120px';
    files.replaceWith(next);
    await settle();
    expect(next.offsetWidth).toBe(120);
    host.expand('files');
    expect(next.offsetWidth).toBe(120);
  });

  it('keeps the sizes of panels whose keys move to other elements', async () => {
    const markup = (panels: readonly (readonly [string, string])[]) =>
      `<uni-splitter><div data-uni="splitter" style="width: 600px">${panels
        .map(
          ([key, size], index) =>
            `<div data-element="Panel" data-key="${key}" data-default-size="${size}"></div>${
              index < panels.length - 1
                ? `<div data-element="Handle" data-key="${key}" aria-label="${key}"></div>`
                : ''
            }`,
        )
        .join('')}</div></uni-splitter>`;
    const host = render(
      markup([
        ['a', '30'],
        ['b', '70'],
      ]),
    );
    await settle();
    expect(panel(host, 'a').offsetWidth).toBe(180);
    const [first, second] = [panel(host, 'a'), panel(host, 'b')];
    first.dataset['key'] = 'b';
    first.dataset['defaultSize'] = '70';
    second.dataset['key'] = 'a';
    second.dataset['defaultSize'] = '30';
    handle(host, 'a').dataset['key'] = 'b';
    await settle();
    expect([first.offsetWidth, second.offsetWidth]).toEqual([420, 180]);

    // One more at the start, each key one element further.
    const root = host.querySelector('[data-uni="splitter"]')!;
    const elements = [...root.querySelectorAll<HTMLElement>('[data-key]')];
    const added = document.createElement('div');
    added.dataset['element'] = 'Panel';
    const bar = document.createElement('div');
    bar.dataset['element'] = 'Handle';
    bar.setAttribute('aria-label', 'last');
    root.append(bar, added);
    for (const [index, key] of ['new', 'new', 'b', 'b', 'a'].entries()) {
      ([...elements, bar, added][index] as HTMLElement).dataset['key'] = key;
    }
    await settle();
    const { layout } = host.instance.getState();
    for (const key of ['new', 'b', 'a']) {
      expect(
        Number(getComputedStyle(panel(host, key)).flexGrow),
        key,
      ).toBeCloseTo(layout[key]!, 3);
    }
  });

  it('reads them again when the markup changes', async () => {
    const host = render(MARKUP);
    panel(host, 'editor').setAttribute('data-min-size', '50');
    await settle();
    expect(handle(host, 'files').getAttribute('aria-valuemax')).toBe('50');

    const root = host.querySelector('[data-uni="splitter"]')!;
    const second = document.createElement('div');
    second.setAttribute('data-element', 'Handle');
    second.setAttribute('data-key', 'editor');
    second.setAttribute('aria-label', 'Editor');
    second.style.cssText = 'flex: none; width: 2px';
    const preview = document.createElement('aside');
    preview.setAttribute('data-element', 'Panel');
    preview.setAttribute('data-key', 'preview');
    preview.setAttribute('data-default-size', '20');
    root.append(second, preview);
    await settle();
    expect(Object.keys(host.instance.getState().layout)).toEqual([
      'files',
      'editor',
      'preview',
    ]);
    expect(handle(host, 'editor').getAttribute('role')).toBe('slider');
  });

  it('takes the panels property over the markup', () => {
    const host = render(MARKUP);
    host.panels = [{ key: 'files', defaultSize: 40 }, { key: 'editor' }];
    expect(host.instance.getState().layout).toEqual({
      files: 40,
      editor: 60,
    });
  });

  it('reports each change and the commit with their reason and source', async () => {
    const host = render(MARKUP);
    const log: string[] = [];
    for (const type of ['layoutchange', 'layoutcommit']) {
      host.addEventListener(type, (event) => {
        const change = event as UniChangeEvent;
        log.push(
          `${type} ${change.reason} ${change.source} ${Math.round(
            (change.detail as Record<string, number>).files!,
          )}`,
        );
      });
    }
    handle(host, 'files').focus();
    await keyboard.press('ArrowRight');
    await keyboard.press('Enter');
    expect(log).toEqual([
      'layoutchange step keyboard 26',
      'layoutcommit step keyboard 26',
      'layoutchange collapse keyboard 0',
      'layoutcommit collapse keyboard 0',
    ]);
    expect(host.layout).toEqual({ files: 0, editor: 100 });
  });

  it('keeps a pixel default’s share when the space changes before anyone moved it, and reports it', async () => {
    const host = render(`
      <uni-splitter>
        <div data-uni="splitter" style="width: 402px; height: 100px">
          <nav data-element="Panel" data-key="files" data-default-size="100px">Files</nav>
          <div data-element="Handle" data-key="files" aria-label="Files"
            style="flex: none; width: 2px"></div>
          <main data-element="Panel" data-key="editor">Editor</main>
        </div>
      </uni-splitter>`);
    const reasons: string[] = [];
    host.addEventListener('layoutchange', (event) =>
      reasons.push((event as UniChangeEvent).reason),
    );
    expect(host.instance.getState().layout).toEqual({ files: 25, editor: 75 });
    host.querySelector<HTMLElement>('[data-uni="splitter"]')!.style.width =
      '802px';
    // The resize observer reports on the next frame.
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
    // Only a panel with data-keep-size keeps its pixels.
    expect(host.instance.getState().layout).toEqual({ files: 25, editor: 75 });
    expect(reasons).toEqual(['resize']);
  });

  it('keeps its layout while hidden, and a pixel size across a resize while hidden', async () => {
    const host = render(
      MARKUP.replace(
        '<uni-splitter>',
        `<uni-splitter default-layout='{"files": 25, "editor": 75}'>`,
      ),
    );
    const root = host.querySelector<HTMLElement>('[data-uni="splitter"]')!;
    const frames = () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
    const reasons: string[] = [];
    host.addEventListener('layoutchange', (event) =>
      reasons.push((event as UniChangeEvent).reason),
    );
    host.collapse('files');
    // Hidden as a closed tab hides it.
    host.style.display = 'none';
    await frames();
    expect(root.getBoundingClientRect().width).toBe(0);
    // Hidden, the panel is still collapsed, inert, and can be expanded.
    expect(host.instance.getState().collapsedKeys).toEqual(['files']);
    expect(panel(host, 'files').hasAttribute('inert')).toBe(true);
    expect(handle(host, 'files').getAttribute('tabindex')).toBe('0');
    expect(host.expand('files')).toBe(true);
    expect(host.layout).toEqual({ files: 25, editor: 75 });

    // The space doubles while hidden: Files keeps its 100 pixels.
    root.style.width = '802px';
    host.style.display = '';
    await frames();
    expect(host.instance.getState().layout.files).toBeCloseTo(12.5, 6);
    expect(panel(host, 'files').getBoundingClientRect().width).toBeCloseTo(
      100,
      0,
    );
    expect(reasons).toEqual(['action', 'action', 'resize']);
  });

  it('leaves the panels of a splitter inside a panel to that one', () => {
    const outer = render(`
      <uni-splitter id="outer">
        <div data-uni="splitter" style="width: 402px; height: 100px">
          <div data-element="Panel" data-key="files">Files</div>
          <div data-element="Handle" data-key="files" aria-label="Files"
            style="flex: none; width: 2px"></div>
          <div data-element="Panel" data-key="code">
            <uni-splitter id="inner" orientation="vertical">
              <div data-uni="splitter" style="height: 100%">
                <div data-element="Panel" data-key="source">Source</div>
                <div data-element="Handle" data-key="source"
                  aria-label="Source" style="flex: none; height: 2px"></div>
                <div data-element="Panel" data-key="terminal"
                  data-default-size="25">Terminal</div>
              </div>
            </uni-splitter>
          </div>
        </div>
      </uni-splitter>`);
    const inner = outer.querySelector<UniSplitterElement>('#inner')!;
    expect(outer.layout).toEqual({ files: 50, code: 50 });
    expect(inner.layout).toEqual({ source: 75, terminal: 25 });
    expect(handle(inner, 'source').getAttribute('data-orientation')).toBe(
      'vertical',
    );
    expect(handle(outer, 'files').getAttribute('data-orientation')).toBe(
      'horizontal',
    );
  });

  it('leaves a flex of the page alone, one with a variable too', () => {
    const host = render(
      MARKUP.replace(
        'data-key="files" data-default',
        'data-key="files" style="--side: 0 0 120px; flex: var(--side)" data-default',
      ),
    );
    const files = panel(host, 'files');
    expect(files.style.getPropertyValue('flex')).toBe('var(--side)');
    expect(files.getBoundingClientRect().width).toBeCloseTo(120, 0);
  });

  it('starts from a cookie given as its storage after it connects, until the layout changes', async () => {
    const key = `uniaria-splitter-${Math.random().toString(36).slice(2)}`;
    const saved = (files: number) =>
      JSON.stringify({ 'files,editor': { files, editor: 100 - files } });
    document.cookie = `${key}=${encodeURIComponent(saved(40))}; path=/`;
    sessionStorage.setItem(key, saved(20));
    try {
      const host = render(
        MARKUP.replace('<uni-splitter>', `<uni-splitter storage-key="${key}">`),
      );
      expect(host.layout).toEqual({ files: 25, editor: 75 });
      host.storage = createCookieStorage();
      expect(host.layout).toEqual({ files: 40, editor: 60 });
      expect(panel(host, 'files').getBoundingClientRect().width).toBeCloseTo(
        160,
        0,
      );
      handle(host, 'files').focus();
      await keyboard.press('ArrowRight');
      expect(host.layout).toEqual({ files: 41, editor: 59 });
      expect(createCookieStorage().get(key)).toBe(saved(41));
      // Changed, the layout stays: the next commit saves in the new storage.
      host.storage = createSessionStorage();
      expect(host.layout).toEqual({ files: 41, editor: 59 });
      await keyboard.press('ArrowRight');
      expect(sessionStorage.getItem(key)).toBe(saved(42));
    } finally {
      document.cookie = `${key}=; path=/; max-age=0`;
      sessionStorage.removeItem(key);
    }
  });

  it('seeds the layout from default-layout and calls its actions as methods', () => {
    const host = render(
      MARKUP.replace(
        '<uni-splitter>',
        `<uni-splitter default-layout='{"files": 40, "editor": 60}'>`,
      ),
    );
    expect(host.layout).toEqual({ files: 40, editor: 60 });
    expect(host.collapse('files')).toBe(true);
    expect(host.instance.getState().collapsedKeys).toEqual(['files']);
    expect(panel(host, 'files').hasAttribute('inert')).toBe(true);
    expect(host.expand('files')).toBe(true);
    expect(host.layout).toEqual({ files: 40, editor: 60 });
  });
});
