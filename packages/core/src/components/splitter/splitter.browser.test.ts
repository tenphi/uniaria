import { afterEach, describe, expect, it } from 'vitest';

import { createHostBinder } from '../../dom';
import type { ChangeDetails } from '../../runtime';
import { createInstance } from '../../runtime';
import type { SplitterLayout } from './splitter';
import { splitter } from './splitter';

const stops: (() => void)[] = [];

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

/**
 * A started 400px splitter of two panels, files at 25 and editor at 75,
 * its parts attached as the custom element does, with each change and
 * commit logged as `change|commit <reason> <files>`. `setProps()` adds
 * props to those it starts with.
 */
function start({ isInShadowRoot = false } = {}) {
  const host = document.createElement('div');
  host.innerHTML = `
    <div data-uni="splitter" style="display: flex; width: 400px; height: 100px">
      <nav data-element="Panel" data-key="files">Files</nav>
      <div data-element="Handle" data-key="files" aria-label="Files"
        style="flex: none; width: 0"></div>
      <main data-element="Panel" data-key="editor">Editor</main>
    </div>`;
  if (isInShadowRoot) {
    const outer = document.createElement('div');
    outer.attachShadow({ mode: 'open' }).append(host);
    document.body.append(outer);
  } else {
    document.body.append(host);
  }
  const log: string[] = [];
  const entry =
    (name: string) => (layout: SplitterLayout, details: ChangeDetails) =>
      log.push(`${name} ${details.reason} ${Math.round(layout.files!)}`);
  const props = {
    panels: [{ key: 'files', defaultSize: 25 }, { key: 'editor' }],
    onLayoutChange: entry('change'),
    onLayoutCommit: entry('commit'),
  };
  const instance = createInstance(splitter, {
    props: props as never,
    env: { document },
  });
  const setProps = (more: Record<string, unknown>) => {
    instance.setProps({ ...props, ...more } as never);
    instance.sync();
  };
  const binder = createHostBinder(instance, host);
  binder.attach('root', host.querySelector('[data-uni="splitter"]'));
  for (const element of host.querySelectorAll<HTMLElement>('[data-key]')) {
    const part = element.dataset.element!.toLowerCase();
    binder.attachItem(part, element.dataset.key!, element);
  }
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
  const handle = host.querySelector<HTMLElement>('[data-element="Handle"]')!;
  // Where the handle starts: it moves as the layout changes.
  const box = handle.getBoundingClientRect();
  /** A mouse event `dx` px right of the handle's center at the start. */
  const pointer = (type: string, dx = 0, on: EventTarget = document) => {
    on.dispatchEvent(
      new PointerEvent(type, {
        pointerId: 5,
        pointerType: 'mouse',
        isPrimary: true,
        button: 0,
        buttons: type === 'pointerup' ? 0 : 1,
        bubbles: true,
        cancelable: true,
        composed: true,
        clientX: box.left + box.width / 2 + dx,
        clientY: box.top + box.height / 2,
      }),
    );
  };
  /** Presses the handle and drags it 40px (10 percent) right. */
  const dragRight = () => {
    pointer('pointerdown', 0, handle);
    pointer('pointermove', 20);
    pointer('pointermove', 40);
  };
  /** A key on the handle, bubbling as a real one does. */
  const key = (type: 'keydown' | 'keyup', name: string, repeat = false) =>
    handle.dispatchEvent(
      new KeyboardEvent(type, {
        key: name,
        repeat,
        bubbles: true,
        cancelable: true,
      }),
    );
  const files = () => Math.round(instance.getState().layout.files!);
  return {
    instance,
    handle,
    pointer,
    dragRight,
    key,
    files,
    log,
    stop,
    setProps,
  };
}

describe('splitter drags', () => {
  it('commits on release', () => {
    const { dragRight, pointer, files, log } = start();
    dragRight();
    pointer('pointerup', 40);
    expect(files()).toBe(35);
    expect(log).toEqual(['change drag 30', 'change drag 35', 'commit drag 35']);
  });

  it('commits the layout a drag reached when the browser cancels the pointer', () => {
    const { dragRight, pointer, files, log } = start();
    dragRight();
    pointer('pointercancel', 40);
    expect(files()).toBe(35);
    expect(log).toEqual(['change drag 30', 'change drag 35', 'commit drag 35']);
  });

  it('puts the layout back when the window loses focus, without a commit', () => {
    const { dragRight, files, log } = start();
    dragRight();
    expect(files()).toBe(35);
    window.dispatchEvent(new FocusEvent('blur'));
    expect(files()).toBe(25);
    expect(log).toEqual(['change drag 30', 'change drag 35', 'change drag 25']);
  });

  it('commits the layout a drag reached when it stops mid-drag', () => {
    const { dragRight, stop, log } = start();
    dragRight();
    stop();
    expect(log).toEqual(['change drag 30', 'change drag 35', 'commit drag 35']);
  });
});

describe('splitter keys', () => {
  it('commit once a held key comes up', () => {
    const { key, files, log } = start();
    key('keydown', 'ArrowRight');
    key('keydown', 'ArrowRight', true);
    expect(files()).toBe(27);
    expect(log).toEqual(['change step 26', 'change step 27']);
    key('keyup', 'ArrowRight');
    expect(log).toEqual(['change step 26', 'change step 27', 'commit step 27']);
  });

  it('commit what a held key moved when the splitter stops', () => {
    const { key, stop, log } = start();
    key('keydown', 'ArrowRight');
    key('keydown', 'ArrowRight', true);
    stop();
    expect(log).toEqual(['change step 26', 'change step 27', 'commit step 27']);
    key('keyup', 'ArrowRight');
    expect(log).toHaveLength(3);
  });
});

describe('splitter keys and a disabled handle', () => {
  it.each([
    ['focused', true],
    ['not focused', false],
  ] as const)(
    'disabling the handle a held key moves, %s, commits what it moved once',
    async (_focus, isFocused) => {
      const { handle, key, setProps, log } = start();
      if (isFocused) handle.focus();
      key('keydown', 'ArrowRight');
      key('keydown', 'ArrowRight', true);
      expect(log).toEqual(['change step 26', 'change step 27']);
      // Chromium blurs a focused handle as its `tabindex` goes; Firefox and
      // WebKit don't, so there, as for a handle not focused, only the
      // disabling commits.
      setProps({ disabledHandleKeys: ['files'] });
      await new Promise(requestAnimationFrame);
      expect(handle.hasAttribute('tabindex')).toBe(false);
      expect(log).toEqual([
        'change step 26',
        'change step 27',
        'commit step 27',
      ]);
      key('keydown', 'ArrowRight', true);
      key('keyup', 'ArrowRight');
      expect(log).toHaveLength(3);
    },
  );
});

describe('splitter focus', () => {
  it.each([
    ['the page', false],
    ['a shadow root', true],
  ] as const)(
    'a handle disabled while focused, in %s, shows its focus again once enabled',
    async (_where, isInShadowRoot) => {
      const { handle, setProps } = start({ isInShadowRoot });
      handle.focus();
      expect(handle.hasAttribute('data-focused')).toBe(true);
      setProps({ disabledHandleKeys: ['files'] });
      await new Promise(requestAnimationFrame);
      expect(handle.hasAttribute('tabindex')).toBe(false);
      expect(handle.hasAttribute('data-focused')).toBe(false);
      // Chromium blurs it; Firefox and WebKit keep focus on it.
      const root = handle.getRootNode() as Document | ShadowRoot;
      const hasKeptFocus = root.activeElement === handle;

      setProps({});
      expect(handle.hasAttribute('data-focused')).toBe(hasKeptFocus);
      handle.focus();
      expect(handle.hasAttribute('data-focused')).toBe(true);
    },
  );
});
