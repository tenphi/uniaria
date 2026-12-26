import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ValueStorage } from '../../preferences';
import type { ChangeDetails } from '../../runtime';
import { createInstance } from '../../runtime';
import type { SplitterLayout, SplitterPanel } from './splitter';
import { splitter } from './splitter';

const TWO: readonly SplitterPanel[] = [{ key: 'files' }, { key: 'editor' }];
const COLLAPSIBLE: readonly SplitterPanel[] = [
  { key: 'files', minSize: 20, isCollapsible: true },
  { key: 'editor' },
];

const install = (props: Record<string, unknown> = {}) =>
  createInstance(splitter, { props: { panels: TWO, ...props } as never });

/** A storage in memory, with its texts by key. */
function memory(isServerReadable = false) {
  const texts = new Map<string, string>();
  const storage: ValueStorage = {
    isServerReadable,
    get: (key) => texts.get(key) ?? null,
    set(key, value) {
      texts.set(key, value);
      return true;
    },
    remove: (key) => texts.delete(key),
  };
  return { storage, texts };
}

/** Records each layout reported and its reason. */
function recorder() {
  const log: string[] = [];
  const entry =
    (name: string) => (layout: SplitterLayout, details: ChangeDetails) =>
      log.push(
        `${name} ${details.reason} ${Object.values(layout)
          .map((size) => Math.round(size))
          .join('/')}`,
      );
  return {
    log,
    props: {
      onLayoutChange: entry('change'),
      onLayoutCommit: entry('commit'),
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the layout', () => {
  it('starts from the panels’ default sizes, the others sharing the rest', () => {
    const instance = install({
      panels: [
        { key: 'files', defaultSize: 30 },
        { key: 'editor' },
        { key: 'preview', defaultSize: '20' },
      ],
    });
    expect(instance.getState().layout).toEqual({
      files: 30,
      editor: 50,
      preview: 20,
    });
  });

  it('fits defaultLayout and a controlled layout to the bounds', () => {
    const bounded = [{ key: 'files', maxSize: 60 }, { key: 'editor' }];
    expect(
      install({
        panels: bounded,
        defaultLayout: { files: 80, editor: 20 },
      }).getState().layout,
    ).toEqual({ files: 60, editor: 40 });
    expect(
      install({ panels: bounded, layout: { files: 90, editor: 10 } }).getState()
        .layout,
    ).toEqual({ files: 60, editor: 40 });
  });

  it('carries a saved layout over panels that came or went', () => {
    const instance = install({
      panels: [{ key: 'files' }, { key: 'editor' }, { key: 'preview' }],
      defaultLayout: { files: 20, editor: 80, gone: 50 },
    });
    const { layout } = instance.getState();
    expect(layout.preview).toBeCloseTo(100 / 3, 6);
    expect(layout.files! / layout.editor!).toBeCloseTo(0.25, 6);
  });

  it('lays out the first key of a duplicate, with a warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const instance = install({
      panels: [{ key: 'files' }, { key: 'files' }, { key: 'editor' }],
    });
    expect(Object.keys(instance.getState().layout)).toEqual([
      'files',
      'editor',
    ]);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('"files" appears more than once'),
    );
  });
});

describe('saving the layout', () => {
  /** A storage in memory holding `layout` as the entry for TWO. */
  const holding = (layout: SplitterLayout, isServerReadable = false) => {
    const saved = memory(isServerReadable);
    saved.texts.set('ide', JSON.stringify({ 'files,editor': layout }));
    return saved;
  };

  it('reads again when storage or storageKey changes, until the layout changes', () => {
    const { log, props } = recorder();
    const first = holding({ files: 30, editor: 70 });
    const second = holding({ files: 40, editor: 60 });
    const other = memory();
    other.texts.set(
      'notes',
      JSON.stringify({ 'files,editor': { files: 20, editor: 80 } }),
    );
    const instance = install({
      panels: COLLAPSIBLE,
      storageKey: 'ide',
      ...props,
    });
    const render = (more: Record<string, unknown>) => {
      instance.setProps({ panels: COLLAPSIBLE, ...props, ...more } as never);
      instance.sync();
    };
    instance.start();
    expect(instance.getState().layout).toEqual({ files: 50, editor: 50 });
    // A storage given after the start, as an element's property often is.
    render({ storageKey: 'ide', storage: first.storage });
    expect(instance.getState().layout).toEqual({ files: 30, editor: 70 });
    render({ storageKey: 'ide', storage: second.storage });
    expect(instance.getState().layout).toEqual({ files: 40, editor: 60 });
    render({ storageKey: 'notes', storage: other.storage });
    expect(instance.getState().layout).toEqual({ files: 20, editor: 80 });
    expect(log).toEqual([]);

    // Once a change was made, a new storage moves nothing: the next commit
    // saves there.
    instance.actions.collapse('files');
    expect(log).toEqual(['change action 0/100', 'commit action 0/100']);
    render({ storageKey: 'ide', storage: first.storage });
    expect(instance.getState().layout).toEqual({ files: 0, editor: 100 });
    instance.actions.expand('files');
    expect(JSON.parse(first.texts.get('ide')!)).toEqual({
      'files,editor': { files: 20, editor: 80 },
    });
  });

  it('keeps the layout as it is when a storage made on every render holds the same entry', () => {
    const instance = install({
      storageKey: 'ide',
      storage: holding({ files: 30, editor: 70 }).storage,
    });
    instance.start();
    const { layout } = instance.getState();
    expect(layout).toEqual({ files: 30, editor: 70 });
    instance.setProps({
      panels: TWO,
      storageKey: 'ide',
      storage: holding({ files: 30, editor: 70 }).storage,
    } as never);
    instance.sync();
    expect(instance.getState().layout).toBe(layout);
  });

  it('follows no other tab’s save when a storage of the same kind is made on every render', () => {
    const { log, props } = recorder();
    // One text, shared as a cookie or localStorage is across tabs.
    const { texts, storage } = holding({ files: 30, editor: 70 });
    const make = (): ValueStorage => ({ ...storage, kind: 'cookie' });
    const render = () => {
      instance.setProps({
        panels: TWO,
        storageKey: 'ide',
        storage: make(),
        ...props,
      } as never);
      instance.sync();
    };
    const instance = install({ storageKey: 'ide', storage: make(), ...props });
    instance.start();
    expect(instance.getState().layout).toEqual({ files: 30, editor: 70 });
    // Another tab saves; a render here passes a storage made again.
    texts.set(
      'ide',
      JSON.stringify({ 'files,editor': { files: 60, editor: 40 } }),
    );
    render();
    expect(instance.getState().layout).toEqual({ files: 30, editor: 70 });
    expect(log).toEqual([]);
  });
});

describe('part props', () => {
  it('writes each panel’s share inline, and the handle’s ARIA', () => {
    const instance = install({
      panels: [
        { key: 'files', defaultSize: 25, minSize: 10 },
        { key: 'editor' },
      ],
    });
    const { root } = instance.connect();
    expect(root.style).toEqual({ '--splitter-direction': 'row' });
    expect(root.baseStyle?.styles).toEqual({
      display: 'flex',
      'flex-direction': 'var(--splitter-direction)',
    });
    const files = instance.connectItem('panel', 'files');
    expect(files.style).toEqual({ '--splitter-panel-flex': '25 1 0px' });
    expect(files.baseStyle?.styles).toEqual({
      flex: 'var(--splitter-panel-flex)',
      'min-width': '0px',
      'min-height': '0px',
    });
    // One for every panel, whatever its size.
    expect(instance.connectItem('panel', 'editor').baseStyle).toBe(
      files.baseStyle,
    );
    const handle = instance.connectItem('handle', 'files');
    expect(handle.attrs).toMatchObject({
      role: 'slider',
      tabindex: '0',
      'aria-orientation': 'horizontal',
      'aria-controls': `${instance.ids.root}-panel-files`,
      'aria-valuenow': '25',
      'aria-valuemin': '10',
      'aria-valuemax': '100',
      'aria-valuetext': '25%',
    });
    expect(handle.baseStyle?.styles).toEqual({ 'touch-action': 'none' });
  });

  it('makes panel ids from the root’s id and the encoded key', () => {
    const instance = install({
      panels: [{ key: 'file tree' }, { key: 'editor' }],
    });
    expect(instance.connectItem('panel', 'file tree').attrs.id).toBe(
      `${instance.ids.root}-panel-file%20tree`,
    );
  });

  it('leaves alone a handle after the last panel and parts with no panel', () => {
    const instance = install();
    expect(instance.connectItem('handle', 'editor').attrs).toEqual({
      'data-element': 'Handle',
    });
    expect(instance.connectItem('panel', 'preview').attrs).toEqual({
      'data-element': 'Panel',
    });
  });

  it('before the space is known, lays out pixel sizes as a basis and gives handles no value', () => {
    const instance = install({
      panels: [
        { key: 'files', defaultSize: '240px', minSize: '160px' },
        { key: 'editor', defaultSize: 70 },
        { key: 'preview' },
      ],
    });
    expect(instance.connectItem('panel', 'files').style).toMatchObject({
      '--splitter-panel-flex': '0 0 240px',
    });
    expect(instance.connectItem('panel', 'editor').style).toMatchObject({
      '--splitter-panel-flex': '70 1 0px',
    });
    expect(instance.connectItem('panel', 'preview').style).toMatchObject({
      '--splitter-panel-flex': '30 1 0px',
    });
    const handle = instance.connectItem('handle', 'files').attrs;
    expect(handle.role).toBe('slider');
    for (const name of [
      'tabindex',
      'aria-valuenow',
      'aria-valuemin',
      'aria-valuemax',
      'aria-valuetext',
    ]) {
      expect(handle[name], name).toBeUndefined();
    }
  });

  it('before the space is known, lays out a saved layout rather than the default sizes', () => {
    const panels = [
      { key: 'files', defaultSize: '240px', minSize: '160px', maxSize: 50 },
      { key: 'editor', minSize: 30 },
      { key: 'preview', defaultSize: '200px' },
    ];
    const saved = install({
      panels,
      defaultLayout: { files: 30, editor: 70 },
    });
    expect(saved.connectItem('panel', 'files').style).toMatchObject({
      '--splitter-panel-flex': `${saved.getState().layout.files} 1 0px`,
    });
    expect(saved.connectItem('panel', 'editor').style).toMatchObject({
      '--splitter-panel-flex': `${saved.getState().layout.editor} 1 0px`,
    });
    expect(
      saved.getState().layout.files! / saved.getState().layout.editor!,
    ).toBeCloseTo(30 / 70, 6);
    // A panel the saved layout doesn't have starts at its default size.
    expect(saved.connectItem('panel', 'preview').style).toMatchObject({
      '--splitter-panel-flex': '0 0 200px',
    });
    // A controlled layout too.
    const controlled = install({
      panels: panels.slice(0, 2),
      layout: { files: 35, editor: 65 },
    });
    expect(controlled.connectItem('panel', 'files').style).toMatchObject({
      '--splitter-panel-flex': '35 1 0px',
    });
  });

  it('before it starts, lays out a layout saved where the server reads it rather than pixel default sizes', () => {
    const { storage, texts } = memory(true);
    texts.set(
      'ide',
      JSON.stringify({ 'files,editor': { files: 60, editor: 40 } }),
    );
    const instance = install({
      panels: [
        { key: 'files', defaultSize: '240px' },
        { key: 'editor', defaultSize: '480px' },
      ],
      storageKey: 'ide',
      storage,
    });
    expect(instance.connectItem('panel', 'files').style).toMatchObject({
      '--splitter-panel-flex': '60 1 0px',
    });
    expect(instance.connectItem('panel', 'editor').style).toMatchObject({
      '--splitter-panel-flex': '40 1 0px',
    });
  });

  it('a disabled splitter takes its handles out of the tab order', () => {
    const handle = install({ isDisabled: true }).connectItem('handle', 'files');
    expect(handle.attrs.tabindex).toBeUndefined();
    expect(handle.attrs['aria-disabled']).toBe('true');
    expect(handle.attrs['data-disabled']).toBe('');
  });

  it('a disabled handle leaves the tab order, keeping its value; the others stay', () => {
    const instance = install({
      panels: [{ key: 'files' }, { key: 'editor' }, { key: 'preview' }],
      disabledHandleKeys: ['files'],
    });
    const files = instance.connectItem('handle', 'files').attrs;
    expect(files.tabindex).toBeUndefined();
    expect(files['aria-disabled']).toBe('true');
    expect(files['data-disabled']).toBe('');
    expect(files['aria-valuenow']).toBeDefined();
    const editor = instance.connectItem('handle', 'editor').attrs;
    expect(editor.tabindex).toBe('0');
    expect(editor['aria-disabled']).toBeUndefined();
    expect(instance.connect().root.attrs['data-disabled']).toBeUndefined();
  });

  it("a vertical splitter stacks, and its handles don't say they are vertical (#530)", () => {
    const instance = install({ orientation: 'vertical' });
    expect(instance.connect().root.style?.['--splitter-direction']).toBe(
      'column',
    );
    const { attrs } = instance.connectItem('handle', 'files');
    expect(attrs['aria-orientation']).toBeUndefined();
    expect(attrs['data-orientation']).toBe('vertical');
  });
});

describe('collapse and expand', () => {
  it('collapse() and expand() report and commit with action', () => {
    const { log, props } = recorder();
    const instance = install({ panels: COLLAPSIBLE, ...props });
    expect(instance.actions.collapse('files')).toBe(true);
    expect(instance.getState().collapsedKeys).toEqual(['files']);
    expect(instance.connectItem('panel', 'files').attrs).toMatchObject({
      inert: '',
      'data-collapsed': '',
      'data-collapsible': '',
    });
    expect(instance.actions.expand('files')).toBe(true);
    expect(instance.getState().collapsedKeys).toEqual([]);
    expect(log).toEqual([
      'change action 0/100',
      'commit action 0/100',
      'change action 50/50',
      'commit action 50/50',
    ]);
  });

  it('expand() opens at the minimum when it never had another size', () => {
    const instance = install({
      panels: COLLAPSIBLE,
      defaultLayout: { files: 0, editor: 100 },
    });
    expect(instance.getState().collapsedKeys).toEqual(['files']);
    expect(instance.actions.expand('files')).toBe(true);
    expect(instance.getState().layout).toEqual({ files: 20, editor: 80 });
  });

  it('a controlled layout only requests, and commits once it comes back', () => {
    const { log, props } = recorder();
    const instance = install({
      panels: COLLAPSIBLE,
      layout: { files: 50, editor: 50 },
      ...props,
    });
    instance.start();
    expect(instance.actions.collapse('files')).toBe(false);
    expect(instance.getState().layout).toEqual({ files: 50, editor: 50 });
    expect(log).toEqual(['change action 0/100']);
    instance.setProps({
      panels: COLLAPSIBLE,
      layout: { files: 0, editor: 100 },
      ...props,
    } as never);
    instance.sync();
    expect(log).toEqual(['change action 0/100', 'commit action 0/100']);
  });

  it.each([
    ['right after, is committed', 0, ['commit action 40/60']],
    ['later, is not', 150, []],
  ])(
    'another layout that the consumer sets %s',
    async (_, delay, committed) => {
      const { log, props } = recorder();
      const instance = install({
        panels: COLLAPSIBLE,
        layout: { files: 50, editor: 50 },
        ...props,
      });
      instance.start();
      instance.actions.collapse('files');
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      instance.setProps({
        panels: COLLAPSIBLE,
        layout: { files: 40, editor: 60 },
        ...props,
      } as never);
      instance.sync();
      expect(log).toEqual(['change action 0/100', ...committed]);
    },
  );

  it('an app that renders the layout it has, before it answers, still gets the commit', () => {
    const { log, props } = recorder();
    const render = (layout: SplitterLayout) => {
      instance.setProps({ panels: COLLAPSIBLE, layout, ...props } as never);
      instance.sync();
    };
    const instance = install({
      panels: COLLAPSIBLE,
      layout: { files: 50, editor: 50 },
      ...props,
    });
    instance.start();
    instance.actions.collapse('files');
    // For something else, with the same layout in a new object.
    render({ files: 50, editor: 50 });
    expect(log).toEqual(['change action 0/100']);
    render({ files: 0, editor: 100 });
    expect(log).toEqual(['change action 0/100', 'commit action 0/100']);
  });

  it('a cancelled change commits nothing: an action, a key', () => {
    const log: string[] = [];
    const instance = install({
      panels: COLLAPSIBLE,
      defaultLayout: { files: 40, editor: 60 },
      onLayoutChange: (_: SplitterLayout, details: ChangeDetails) =>
        details.cancel(),
      onLayoutCommit: (layout: SplitterLayout) =>
        log.push(Object.values(layout).join('/')),
    });
    instance.start();
    expect(instance.actions.collapse('files')).toBe(false);
    expect(instance.getState().layout).toEqual({ files: 40, editor: 60 });
    const key = (type: string) =>
      instance.batch(() =>
        instance.connectItem('handle', 'files').on?.[type]?.({
          key: 'ArrowRight',
          repeat: false,
          shiftKey: false,
          isComposing: false,
          defaultPrevented: false,
          preventDefault: () => undefined,
        } as never),
      );
    key('keydown');
    key('keyup');
    expect(instance.getState().layout).toEqual({ files: 40, editor: 60 });
    expect(log).toEqual([]);
  });

  it('a cancelled change commits nothing, also once the app makes it', () => {
    const log: string[] = [];
    const given = {
      panels: COLLAPSIBLE,
      onLayoutChange: (_: SplitterLayout, details: ChangeDetails) =>
        details.cancel(),
      onLayoutCommit: (layout: SplitterLayout) =>
        log.push(Object.values(layout).join('/')),
    };
    const instance = install({
      ...given,
      layout: { files: 50, editor: 50 },
    });
    instance.start();
    instance.actions.collapse('files');
    instance.setProps({ ...given, layout: { files: 0, editor: 100 } } as never);
    instance.sync();
    expect(log).toEqual([]);
  });

  it('refuses panels that can’t collapse, unknown keys, and a layout not known yet', () => {
    const { log, props } = recorder();
    const instance = install({ panels: COLLAPSIBLE, ...props });
    expect(instance.actions.collapse('editor')).toBe(false);
    expect(instance.actions.expand('files')).toBe(false);
    expect(instance.actions.collapse('nothing')).toBe(false);
    const unknown = install({
      panels: [
        { key: 'files', minSize: '100px', isCollapsible: true },
        { key: 'editor' },
      ],
    });
    expect(unknown.actions.collapse('files')).toBe(false);
    expect(log).toEqual([]);
  });
});

describe('the keys', () => {
  /** A key event on handle `files`, as the binder passes it. */
  const keyOn = (
    instance: ReturnType<typeof install>,
    type: string,
    key: string,
    modifiers: Record<string, boolean> = {},
  ) => {
    const event = {
      key,
      repeat: false,
      shiftKey: false,
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      isComposing: false,
      defaultPrevented: false,
      preventDefault() {
        event.defaultPrevented = true;
      },
      ...modifiers,
    };
    instance.batch(() =>
      instance.connectItem('handle', 'files').on?.[type]?.(event as never),
    );
    return event;
  };

  it('leave keys with Alt, Control or Meta to the browser', () => {
    const { log, props } = recorder();
    const instance = install({ panels: COLLAPSIBLE, ...props });
    instance.start();
    for (const modifier of ['altKey', 'ctrlKey', 'metaKey']) {
      for (const key of ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter']) {
        const press = keyOn(instance, 'keydown', key, { [modifier]: true });
        keyOn(instance, 'keyup', key, { [modifier]: true });
        expect(press.defaultPrevented, `${modifier} ${key}`).toBe(false);
      }
    }
    expect(instance.getState().layout).toEqual({ files: 50, editor: 50 });
    expect(log).toEqual([]);
    // Shift still takes a page step.
    const page = keyOn(instance, 'keydown', 'ArrowRight', { shiftKey: true });
    keyOn(instance, 'keyup', 'ArrowRight', { shiftKey: true });
    expect(page.defaultPrevented).toBe(true);
    expect(log).toEqual(['change step 60/40', 'commit step 60/40']);
  });

  it('a held key released before a controlled layout catches up commits, and saves, what it reached, then the last layout it asked for', () => {
    const { log, props } = recorder();
    const { storage, texts } = memory();
    const given = { storageKey: 'ide', storage, ...props };
    const instance = install({ layout: { files: 50, editor: 50 }, ...given });
    const render = (layout: SplitterLayout) => {
      instance.setProps({ panels: TWO, layout, ...given } as never);
      instance.sync();
    };
    instance.start();
    keyOn(instance, 'keydown', 'ArrowRight');
    render({ files: 51, editor: 49 });
    keyOn(instance, 'keydown', 'ArrowRight', { repeat: true });
    keyOn(instance, 'keydown', 'ArrowRight', { repeat: true });
    keyOn(instance, 'keyup', 'ArrowRight');
    expect(log).toEqual([
      'change step 51/49',
      'change step 52/48',
      'change step 52/48',
      'commit step 51/49',
    ]);
    render({ files: 52, editor: 48 });
    expect(log.slice(4)).toEqual(['commit step 52/48']);
    expect(JSON.parse(texts.get('ide')!)).toEqual({
      'files,editor': { files: 52, editor: 48 },
    });
  });

  it('an earlier step passed back again after a held key’s release still waits for the last one', () => {
    const { log, props } = recorder();
    const instance = install({ layout: { files: 50, editor: 50 }, ...props });
    const render = (layout: SplitterLayout) => {
      instance.setProps({ panels: TWO, layout, ...props } as never);
      instance.sync();
    };
    instance.start();
    keyOn(instance, 'keydown', 'ArrowRight');
    render({ files: 51, editor: 49 });
    keyOn(instance, 'keydown', 'ArrowRight', { repeat: true });
    keyOn(instance, 'keyup', 'ArrowRight');
    // A render of its own, with the layout it has, in a new object.
    render({ files: 51, editor: 49 });
    expect(log).toEqual([
      'change step 51/49',
      'change step 52/48',
      'commit step 51/49',
    ]);
    render({ files: 52, editor: 48 });
    expect(log.slice(3)).toEqual(['commit step 52/48']);
  });

  it('disabling the handle a held key moves commits what it moved', () => {
    const { log, props } = recorder();
    const instance = install(props);
    instance.start();
    keyOn(instance, 'keydown', 'ArrowRight');
    instance.setProps({
      panels: TWO,
      disabledHandleKeys: ['files'],
      ...props,
    } as never);
    instance.sync();
    expect(log).toEqual(['change step 51/49', 'commit step 51/49']);
    keyOn(instance, 'keyup', 'ArrowRight');
    expect(log).toHaveLength(2);
  });
});

describe('the agent bridge', () => {
  const run = (
    instance: ReturnType<typeof install>,
    action: string,
    ...args: unknown[]
  ) =>
    instance.batch(() =>
      splitter.agent!.actions![action]!.run(instance.api, args),
    );

  it('is a resizable reporting its layout and collapsed panels', () => {
    const instance = install({ panels: COLLAPSIBLE });
    const { agent } = splitter;
    expect(agent?.kind).toBe('resizable');
    run(instance, 'collapse', 'files');
    const state = instance.getState();
    expect(agent?.state?.layout?.(state, instance.api)).toEqual({
      files: 0,
      editor: 100,
    });
    expect(agent?.state?.collapsed?.(state, instance.api)).toEqual(['files']);
    expect(agent?.items?.(instance.api, [])).toEqual([
      { value: 'files', label: 'files' },
      { value: 'editor', label: 'editor' },
    ]);
  });

  it('setLayout commits once with action, fitted to the bounds', () => {
    const { log, props } = recorder();
    const instance = install({ ...props });
    expect(run(instance, 'setLayout', { files: 30, editor: 70 })).toBe(true);
    expect(instance.getState().layout).toEqual({ files: 30, editor: 70 });
    expect(log).toEqual(['change action 30/70', 'commit action 30/70']);
  });

  it('setLayout refuses, changing nothing, a layout fitting would change', () => {
    const { log, props } = recorder();
    const instance = install({
      panels: [{ key: 'files', maxSize: 60 }, { key: 'editor' }],
      ...props,
    });
    expect(() => run(instance, 'setLayout', { files: 80, editor: 20 })).toThrow(
      'it fits to {"files":60,"editor":40}',
    );
    expect(instance.getState().layout).toEqual({ files: 50, editor: 50 });
    expect(log).toEqual([]);
    expect(() => run(instance, 'setLayout', { files: 50, tree: 50 })).toThrow(
      'no panel "tree"',
    );
    expect(() => run(instance, 'setLayout', [50, 50])).toThrow('by key');
    expect(() => run(instance, 'setLayout', { files: '50' })).toThrow(
      'as numbers',
    );
  });

  it('stops at a disabled handle: collapse and expand refuse, setLayout keeps it', () => {
    const { log, props } = recorder();
    const instance = install({
      panels: [
        { key: 'files', minSize: 20, isCollapsible: true },
        { key: 'editor' },
        { key: 'preview' },
      ],
      defaultLayout: { files: 30, editor: 40, preview: 30 },
      disabledHandleKeys: ['files'],
      ...props,
    });
    expect(run(instance, 'collapse', 'files')).toBe(false);
    expect(() =>
      run(instance, 'setLayout', { files: 40, editor: 30, preview: 30 }),
    ).toThrow('can’t move a disabled handle: "files" stays where it is');
    expect(instance.getState().layout).toEqual({
      files: 30,
      editor: 40,
      preview: 30,
    });
    expect(log).toEqual([]);
    expect(
      run(instance, 'setLayout', { files: 30, editor: 20, preview: 50 }),
    ).toBe(true);
    expect(log).toEqual(['change action 30/20/50', 'commit action 30/20/50']);
    // The public actions still move it.
    expect(instance.actions.collapse('files')).toBe(true);
  });

  it('setLayout refuses, changing nothing, a layout that leaves out a panel', () => {
    const { log, props } = recorder();
    const instance = install({
      defaultLayout: { files: 40, editor: 60 },
      ...props,
    });
    expect(() => run(instance, 'setLayout', { files: 30 })).toThrow(
      'editor is missing',
    );
    expect(instance.getState().layout).toEqual({ files: 40, editor: 60 });
    expect(log).toEqual([]);
  });
});
