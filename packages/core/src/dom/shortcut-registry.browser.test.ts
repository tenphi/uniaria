import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { createInstance, defineBehavior, prop } from '../runtime';
import { createLayer } from './layers';
import {
  isShortcutScopeActive,
  listShortcuts,
  registerShortcut,
  setShortcutScope,
} from './shortcut-registry';
import type {
  RegisterShortcutOptions,
  ShortcutKeys,
} from './shortcut-registry';

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  for (const scope of ['editor', 'other']) setShortcutScope(scope, false);
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

/** Registers a shortcut that logs `name` with the event type it ran on. */
function register(
  log: string[],
  name: string,
  keys: ShortcutKeys,
  options: RegisterShortcutOptions = {},
) {
  const unregister = registerShortcut(
    keys,
    (event) => log.push(`${name} ${event.type}`),
    options,
  );
  cleanups.push(unregister);
  return unregister;
}

function render(html: string) {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.append(host);
  return (id: string) => document.getElementById(id)!;
}

/** A key press dispatched on `target`, as its `keydown` event. */
function press(target: Element, key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', {
    key,
    code: /^[a-z]$/.test(key) ? `Key${key.toUpperCase()}` : key,
    bubbles: true,
    cancelable: true,
    composed: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

describe('registerShortcut', () => {
  it('runs the handler, prevents the default, and stops once removed', async () => {
    const log: string[] = [];
    const byId = render('<button id="page">Page</button>');
    const unregister = register(log, 'search', 'ctrl+k');
    byId('page').focus();
    const event = press(byId('page'), 'k', { ctrlKey: true });
    expect(log).toEqual(['search keydown']);
    expect(event.defaultPrevented).toBe(true);
    // Another key, or the same key without its modifier, runs nothing.
    press(byId('page'), 'k');
    press(byId('page'), 'j', { ctrlKey: true });
    expect(log).toEqual(['search keydown']);
    unregister();
    expect(press(byId('page'), 'k', { ctrlKey: true }).defaultPrevented).toBe(
      false,
    );
    expect(log).toEqual(['search keydown']);
  });

  it('runs on real key presses', async () => {
    const log: string[] = [];
    const byId = render('<button id="page">Page</button>');
    register(log, 'help', '?');
    register(log, 'save', 'ctrl+s');
    byId('page').focus();
    await userEvent.keyboard('?');
    await userEvent.keyboard('{Control>}s{/Control}');
    expect(log).toEqual(['help keydown', 'save keydown']);
  });

  it('keeps shouldPreventDefault: false from preventing the default', () => {
    const log: string[] = [];
    const byId = render('<button id="page">Page</button>');
    register(log, 'peek', 'p', { shouldPreventDefault: false });
    expect(press(byId('page'), 'p').defaultPrevented).toBe(false);
    expect(log).toEqual(['peek keydown']);
  });

  it('leaves keys another listener handled alone', () => {
    const log: string[] = [];
    const byId = render('<div id="widget" tabindex="0"></div>');
    byId('widget').addEventListener('keydown', (event) =>
      event.preventDefault(),
    );
    register(log, 'next', 'j');
    press(byId('widget'), 'j');
    expect(log).toEqual([]);
  });

  it('runs a held key once unless allowsRepeat', () => {
    const log: string[] = [];
    const byId = render('<button id="page">Page</button>');
    register(log, 'once', 'j');
    register(log, 'held', 'k', { allowsRepeat: true });
    press(byId('page'), 'j', { repeat: true });
    press(byId('page'), 'k', { repeat: true });
    expect(log).toEqual(['held keydown']);
  });

  it('keeps preventing a held key’s repeats, so the browser’s Save stays shut', () => {
    const log: string[] = [];
    const byId = render('<button id="page">Page</button>');
    register(log, 'save', 'ctrl+s');
    register(log, 'talk', 't', { event: 'keyup' });
    const held = [
      press(byId('page'), 's', { ctrlKey: true }),
      press(byId('page'), 's', { ctrlKey: true, repeat: true }),
      press(byId('page'), 's', { ctrlKey: true, repeat: true }),
    ];
    expect(held.map((event) => event.defaultPrevented)).toEqual([
      true,
      true,
      true,
    ]);
    expect(log).toEqual(['save keydown']);
    // On release too: every repeat is prevented, and it runs once.
    const talk = [
      press(byId('page'), 't'),
      press(byId('page'), 't', { repeat: true }),
    ];
    expect(talk.map((event) => event.defaultPrevented)).toEqual([true, true]);
    byId('page').dispatchEvent(
      new KeyboardEvent('keyup', {
        key: 't',
        code: 'KeyT',
        bubbles: true,
        composed: true,
      }),
    );
    expect(log).toEqual(['save keydown', 'talk keyup']);
  });
});

describe('registerShortcut in text fields', () => {
  it('runs only keys with a modifier while typing, by default', async () => {
    const log: string[] = [];
    const byId = render('<input id="field" />');
    register(log, 'next', 'j');
    register(log, 'search', 'ctrl+k');
    byId('field').focus();
    await userEvent.keyboard('j');
    await userEvent.keyboard('{Control>}k{/Control}');
    expect(log).toEqual(['search keydown']);
    expect((byId('field') as HTMLInputElement).value).toBe('j');
  });

  it('runs every key with allowsInTextField: true, and none with false', () => {
    const log: string[] = [];
    const byId = render('<textarea id="field"></textarea>');
    register(log, 'always', 'j', { allowsInTextField: true });
    register(log, 'never', 'ctrl+k', { allowsInTextField: false });
    press(byId('field'), 'j');
    press(byId('field'), 'k', { ctrlKey: true });
    expect(log).toEqual(['always keydown']);
  });

  it('counts focus inside a closed shadow root as typing, since the field can’t be seen', async () => {
    const log: string[] = [];
    const byId = render('<div id="plain" tabindex="0"></div>');
    const host = document.createElement('x-field');
    const input = document.createElement('input');
    host.attachShadow({ mode: 'closed' }).append(input);
    document.body.append(host);
    register(log, 'next', 'j');
    register(log, 'search', 'ctrl+k');
    input.focus();
    await userEvent.keyboard('j');
    await userEvent.keyboard('{Control>}k{/Control}');
    expect(log).toEqual(['search keydown']);
    expect(input.value).toBe('j');
    // A focused element that hosts no shadow root isn't typing.
    byId('plain').focus();
    await userEvent.keyboard('j');
    expect(log).toEqual(['search keydown', 'next keydown']);
  });
});

describe('registerShortcut scopes and conditions', () => {
  it('runs a scoped shortcut only while its scope is on', () => {
    const log: string[] = [];
    const byId = render('<button id="page">Page</button>');
    register(log, 'bold', 'ctrl+b', { scope: 'editor' });
    expect(isShortcutScopeActive('editor')).toBe(false);
    press(byId('page'), 'b', { ctrlKey: true });
    setShortcutScope('editor', true);
    expect(isShortcutScopeActive('editor')).toBe(true);
    press(byId('page'), 'b', { ctrlKey: true });
    setShortcutScope('editor', false);
    press(byId('page'), 'b', { ctrlKey: true });
    expect(log).toEqual(['bold keydown']);
  });

  it('reads isEnabled() on every press, and lets another match run', () => {
    const log: string[] = [];
    const byId = render('<button id="page">Page</button>');
    let isEnabled = false;
    register(log, 'older', 'n');
    register(log, 'newer', 'n', { isEnabled: () => isEnabled });
    press(byId('page'), 'n');
    isEnabled = true;
    press(byId('page'), 'n');
    expect(log).toEqual(['older keydown', 'newer keydown']);
  });

  it('runs a shortcut within an element only for keys pressed inside it', () => {
    const log: string[] = [];
    const byId = render(
      '<div id="panel"><button id="inside">In</button></div><button id="outside">Out</button>',
    );
    register(log, 'panel', 'x', { within: byId('panel') });
    register(log, 'lazy', 'y', { within: () => byId('panel') });
    press(byId('outside'), 'x');
    press(byId('outside'), 'y');
    press(byId('inside'), 'x');
    press(byId('inside'), 'y');
    expect(log).toEqual(['panel keydown', 'lazy keydown']);
  });
});

describe('registerShortcut order', () => {
  it('runs one: the innermost element’s, then the newest', () => {
    const log: string[] = [];
    const byId = render(
      '<div id="outer"><div id="inner"><button id="target">T</button></div></div>',
    );
    register(log, 'page', 'd');
    register(log, 'outer', 'd', { within: byId('outer') });
    register(log, 'inner', 'd', { within: byId('inner') });
    register(log, 'page again', 'd');
    press(byId('target'), 'd');
    press(byId('outer'), 'd');
    press(document.body, 'd');
    expect(log).toEqual([
      'inner keydown',
      'outer keydown',
      'page again keydown',
    ]);
  });

  it('warns in development when the same keys are registered twice in one place', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    register([], 'one', 'mod+z ctrl+y');
    register([], 'other scope', 'ctrl+y', { scope: 'editor' });
    expect(warn).not.toHaveBeenCalled();
    register([], 'two', 'ctrl+y');
    expect(warn).toHaveBeenCalledOnce();
  });
});

const dialogLayer = defineBehavior({
  name: 'test-layer',
  parts: ['root'],
  props: { isOpen: prop(true) },
  setup(ctx) {
    return createLayer(ctx, {
      part: 'root',
      isOpen: ctx.props.isOpen,
      isDismissable: () => true,
      onDismiss: () => {
        dismissals.push('layer');
      },
    });
  },
  expose: () => ({}),
  connect: () => ({ root: { attrs: {} } }),
});
const dismissals: string[] = [];

describe('registerShortcut with layers', () => {
  it('pauses the page under a modal dialog and runs the dialog’s own', () => {
    const log: string[] = [];
    const byId = render(
      '<button id="page">Page</button><dialog id="dialog"><button id="inside">In</button></dialog>',
    );
    register(log, 'page', 'ctrl+k');
    register(log, 'dialog', 'ctrl+enter', { within: byId('dialog') });
    const dialog = byId('dialog') as HTMLDialogElement;
    dialog.showModal();
    byId('inside').focus();
    press(byId('inside'), 'k', { ctrlKey: true });
    press(byId('inside'), 'Enter', { ctrlKey: true });
    expect(log).toEqual(['dialog keydown']);
    dialog.close();
    press(byId('page'), 'k', { ctrlKey: true });
    expect(log).toEqual(['dialog keydown', 'page keydown']);
  });

  it('is no longer paused by a dialog UniAria is closing, while it fades', () => {
    const log: string[] = [];
    const byId = render(
      '<button id="page">Page</button><dialog id="dialog"><button id="inside">In</button></dialog>',
    );
    register(log, 'page', 'ctrl+enter');
    const dialog = byId('dialog') as HTMLDialogElement;
    dialog.showModal();
    // Another's own attribute says nothing: it is open until it closes.
    dialog.setAttribute('data-exiting', '');
    press(byId('inside'), 'Enter', { ctrlKey: true });
    expect(log).toEqual([]);
    dialog.setAttribute('data-uni', 'dialog');
    press(byId('inside'), 'Enter', { ctrlKey: true });
    expect(log).toEqual(['page keydown']);
    dialog.close();
  });

  it('pauses the page under a modal dialog in a closed shadow root, as a layer', () => {
    const log: string[] = [];
    const byId = render('<button id="page">Page</button>');
    const host = document.createElement('x-dialog');
    const dialog = document.createElement('dialog');
    const inside = document.createElement('button');
    dialog.append(inside);
    host.attachShadow({ mode: 'closed' }).append(dialog);
    document.body.append(host);
    register(log, 'page', 'ctrl+k');
    const instance = createInstance(dialogLayer, { props: {} });
    instance.attach('root', dialog);
    instance.start();
    cleanups.push(() => instance.stop());
    dialog.showModal();
    inside.focus();
    press(inside, 'k', { ctrlKey: true });
    expect(log).toEqual([]);
    dialog.close();
    press(byId('page'), 'k', { ctrlKey: true });
    expect(log).toEqual(['page keydown']);
  });

  it('lets an open layer take Escape first', () => {
    dismissals.length = 0;
    const log: string[] = [];
    const byId = render('<div id="layer"><button id="in">In</button></div>');
    register(log, 'escape', 'esc');
    const instance = createInstance(dialogLayer, { props: {} });
    instance.attach('root', byId('layer'));
    instance.start();
    cleanups.push(() => instance.stop());
    press(byId('in'), 'Escape');
    expect(dismissals).toEqual(['layer']);
    expect(log).toEqual([]);
  });
});

describe('registerShortcut sequences', () => {
  it('runs after each key in turn', () => {
    const log: string[] = [];
    const byId = render('<button id="page">Page</button>');
    register(log, 'inbox', ['g', 'i']);
    press(byId('page'), 'g');
    expect(log).toEqual([]);
    press(byId('page'), 'i');
    expect(log).toEqual(['inbox keydown']);
    // Another key between them breaks it; the first key starts it again.
    press(byId('page'), 'g');
    press(byId('page'), 'x');
    press(byId('page'), 'i');
    press(byId('page'), 'g');
    press(byId('page'), 'g');
    press(byId('page'), 'i');
    expect(log).toEqual(['inbox keydown', 'inbox keydown']);
  });

  it('ignores modifier keys between the steps, and Shift typing a symbol', () => {
    const log: string[] = [];
    const byId = render('<button id="page">Page</button>');
    register(log, 'help', ['g', '?']);
    press(byId('page'), 'g');
    press(byId('page'), 'Shift', { code: 'ShiftLeft', shiftKey: true });
    press(byId('page'), '?', { code: 'Slash', shiftKey: true });
    expect(log).toEqual(['help keydown']);
  });

  it('waits a second for the next key', async () => {
    const log: string[] = [];
    const byId = render('<button id="page">Page</button>');
    register(log, 'inbox', ['g', 'i']);
    press(byId('page'), 'g');
    await new Promise((resolve) => setTimeout(resolve, 1100));
    press(byId('page'), 'i');
    expect(log).toEqual([]);
  });

  it('runs the longer sequence over a shorter one ending on the same key', () => {
    const log: string[] = [];
    const byId = render('<button id="page">Page</button>');
    register(log, 'i', 'i');
    register(log, 'g i', ['g', 'i']);
    press(byId('page'), 'g');
    press(byId('page'), 'i');
    press(byId('page'), 'i');
    expect(log).toEqual(['g i keydown', 'i keydown']);
  });
});

describe('registerShortcut on release', () => {
  it('runs when the key is released, with its default prevented on the press', async () => {
    const log: string[] = [];
    const byId = render('<button id="page">Page</button>');
    register(log, 'talk', 't', { event: 'keyup' });
    byId('page').focus();
    await userEvent.keyboard('{t>}');
    expect(log).toEqual([]);
    await userEvent.keyboard('{/t}');
    expect(log).toEqual(['talk keyup']);
  });

  it('runs when a modifier is released first, as macOS sends no keyup for the key', async () => {
    const log: string[] = [];
    const byId = render('<button id="page">Page</button>');
    register(log, 'save', 'ctrl+s', { event: 'keyup' });
    byId('page').focus();
    await userEvent.keyboard('{Control>}{s>}');
    await userEvent.keyboard('{/Control}');
    expect(log).toEqual(['save keyup']);
    await userEvent.keyboard('{/s}');
    expect(log).toEqual(['save keyup']);
  });
});

describe('listShortcuts', () => {
  it('lists every shortcut with its hint, and which could run now', () => {
    const byId = render('<dialog id="dialog"><button>In</button></dialog>');
    register([], 'search', 'ctrl+k', { description: 'Search' });
    register([], 'bold', 'ctrl+b', { scope: 'editor' });
    register([], 'inbox', ['g', 'i'], { description: 'Go to the inbox' });
    register([], 'off', 'x', { isEnabled: () => false });
    register([], 'dialog', 'ctrl+enter', { within: byId('dialog') });
    const list = () => listShortcuts({ isApple: false });
    expect(list().map(({ hint }) => hint)).toEqual([
      '⁦Ctrl+K⁩',
      '⁦Ctrl+B⁩',
      '⁦G⁩ ⁦I⁩',
      '⁦X⁩',
      '⁦Ctrl+Enter⁩',
    ]);
    expect(list()[0]).toEqual({
      keys: 'ctrl+k',
      hint: '⁦Ctrl+K⁩',
      ariaKeyshortcuts: 'Control+K',
      description: 'Search',
      scope: undefined,
      isAvailable: true,
    });
    expect(list()[2]!.ariaKeyshortcuts).toBe('');
    expect(list().map(({ isAvailable }) => isAvailable)).toEqual([
      true,
      false,
      true,
      false,
      true,
    ]);
    (byId('dialog') as HTMLDialogElement).showModal();
    expect(list().map(({ isAvailable }) => isAvailable)).toEqual([
      false,
      false,
      false,
      false,
      true,
    ]);
    (byId('dialog') as HTMLDialogElement).close();
  });
});
