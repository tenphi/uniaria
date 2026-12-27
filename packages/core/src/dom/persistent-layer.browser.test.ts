import { afterEach, describe, expect, it, vi } from 'vitest';
import { commands, userEvent } from 'vitest/browser';

import { createInstance, defineBehavior, event, prop } from '../runtime';
import { createFocusScope } from './focus-scope';
import { hideOutside } from './hide-outside';
import { interactOutside } from './interact-outside';
import { bindPersistentLayer, createLayer } from './layers';
import type { DismissReason } from './layers';
import { isInPersistentLayer } from './persistent-layer';

const layer = defineBehavior({
  name: 'layer',
  parts: ['root'],
  props: {
    isOpen: prop(true),
    shouldCloseOnBlur: prop(false),
    isModal: prop(false),
    shouldBlock: prop(false),
    source: prop<string | undefined>(undefined, { type: 'string' }),
  },
  events: { dismiss: event<DismissReason>() },
  setup(ctx) {
    const { props } = ctx;
    createFocusScope(ctx, {
      part: 'root',
      isActive: props.isOpen,
      shouldContain: props.isModal,
    });
    return createLayer(ctx, {
      part: 'root',
      isOpen: props.isOpen,
      isDismissable: () => true,
      shouldCloseOnBlur: props.shouldCloseOnBlur,
      isModal: props.isModal,
      shouldBlockOutsidePress: props.shouldBlock,
      ...(props.source() === undefined
        ? {}
        : { source: () => document.getElementById(props.source()!) }),
      onDismiss: (reason) => ctx.emit('dismiss', reason),
    });
  },
  expose: () => ({}),
  connect: () => ({ root: { attrs: {} } }),
});

interface LayerProps {
  shouldCloseOnBlur?: boolean;
  isModal?: boolean;
  shouldBlock?: boolean;
  source?: string;
}

type Button = 'left' | 'right' | 'middle';

/** Real input, from the commands `@uniaria/testing` registers. */
const input = commands as unknown as {
  uniPointerDown(selector: string, button: Button): Promise<void>;
  uniPointerUp(button: Button): Promise<void>;
};

async function press(selector: string) {
  await input.uniPointerDown(selector, 'left');
  await input.uniPointerUp('left');
}

const byId = (id: string) => document.getElementById(id)!;
const running: { stop(): void }[] = [];
const cleanups: (() => void)[] = [];

function render(html: string): void {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.append(host);
}

/** Opens a layer on the element with this id; it closes when dismissed. */
function open(id: string, props: LayerProps = {}) {
  const reasons: DismissReason[] = [];
  const instance = createInstance(layer, {
    props: {
      ...props,
      onDismiss: (reason: DismissReason) => {
        reasons.push(reason);
        instance.setProps({ ...instance.getProps(), isOpen: false });
        instance.sync();
      },
    },
  });
  running.push(instance);
  instance.attach('root', byId(id));
  instance.start();
  return { reasons };
}

/** Binds the element with this id as a persistent layer until the test ends. */
function bind(id: string): () => void {
  const unbind = bindPersistentLayer(byId(id));
  cleanups.push(unbind);
  return unbind;
}

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  for (const instance of running.splice(0)) instance.stop();
  for (const shown of document.querySelectorAll(':popover-open')) {
    (shown as HTMLElement).hidePopover();
  }
  for (const dialog of document.querySelectorAll('dialog')) dialog.close();
  document.body.replaceChildren();
});

describe('bindPersistentLayer and presses', () => {
  it('closes no layer for a press inside it, and the press reaches its target', async () => {
    render(`<div id="layer"><button id="in">In</button></div>
      <div id="region"><button id="undo">Undo</button></div>
      <button id="out">Out</button>`);
    bind('region');
    const { reasons } = open('layer');
    const onClick = vi.fn();
    byId('undo').addEventListener('click', onClick);

    await userEvent.click(byId('undo'));
    expect(reasons).toEqual([]);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(isInPersistentLayer(byId('undo'))).toBe(true);

    await userEvent.click(byId('out'));
    expect(reasons).toEqual(['outside']);
  });

  it('blocks no press inside it, and a modal layer stays open', async () => {
    render(`<div id="layer"><button id="in">In</button></div>
      <div id="region"><input id="reply" aria-label="Reply" /></div>`);
    bind('region');
    const { reasons } = open('layer', { isModal: true, shouldBlock: true });
    byId('in').focus();
    const onClick = vi.fn();
    byId('reply').addEventListener('click', onClick);

    await press('#reply');
    expect(reasons).toEqual([]);
    expect(onClick).toHaveBeenCalledTimes(1);
    // A containing focus scope lets the press move focus there.
    await frame();
    await frame();
    expect(document.activeElement).toBe(byId('reply'));
  });

  it('still closes a layer inside it, or opened from inside it, for a press elsewhere in it', async () => {
    render(`<div id="page">Page</div>
      <div id="region">
        <button id="trigger">More</button>
        <button id="undo">Undo</button>
        <div id="inner">Inner</div>
      </div>
      <div id="menu">Menu</div>`);
    bind('region');
    const page = open('page');
    const inner = open('inner');
    const menu = open('menu', { source: 'trigger' });

    await press('#undo');
    expect(menu.reasons).toEqual(['outside']);
    expect(inner.reasons).toEqual(['outside']);
    expect(page.reasons).toEqual([]);
  });

  it('still closes a submenu of a menu opened from inside it, for a press elsewhere in it', async () => {
    render(`<div id="page">Page</div>
      <div id="region">
        <button id="trigger">More</button>
        <button id="undo">Undo</button>
      </div>
      <div id="menu"><button id="item">Share</button></div>
      <div id="submenu">Submenu</div>`);
    bind('region');
    const page = open('page');
    const menu = open('menu', { source: 'trigger' });
    const submenu = open('submenu', { source: 'item' });

    await press('#undo');
    expect(submenu.reasons).toEqual(['outside']);
    expect(menu.reasons).toEqual(['outside']);
    expect(page.reasons).toEqual([]);
  });

  it('counts a press in a shadow root inside it', async () => {
    render(
      `<div id="layer">In</div><div id="region"><div id="host"></div></div>`,
    );
    byId('host')
      .attachShadow({ mode: 'open' })
      .append(
        Object.assign(document.createElement('button'), {
          id: 'shadow-undo',
          textContent: 'Undo',
        }),
      );
    bind('region');
    const { reasons } = open('layer');

    await press('#shadow-undo');
    expect(reasons).toEqual([]);
  });

  it('acts as anywhere else once unbound, and holds while any binding does', async () => {
    render(
      `<div id="layer">In</div><div id="region"><button id="undo">Undo</button></div>`,
    );
    const unbindFirst = bind('region');
    const unbindSecond = bind('region');
    const { reasons } = open('layer');

    unbindFirst();
    unbindFirst();
    await userEvent.click(byId('undo'));
    expect(reasons).toEqual([]);

    unbindSecond();
    expect(isInPersistentLayer(byId('undo'))).toBe(false);
    await userEvent.click(byId('undo'));
    expect(reasons).toEqual(['outside']);
  });

  it('is not outside for interactOutside', () => {
    render(`<div id="inside">In</div>
      <div id="region"><button id="undo">Undo</button></div>
      <button id="out">Out</button>`);
    bind('region');
    const onInteract = vi.fn();
    cleanups.push(interactOutside(byId('inside'), { onInteract }));
    const pointer = (target: Element, type: string) =>
      target.dispatchEvent(
        new PointerEvent(type, { button: 0, bubbles: true, composed: true }),
      );

    pointer(byId('undo'), 'pointerdown');
    pointer(byId('undo'), 'click');
    expect(onInteract).not.toHaveBeenCalled();

    pointer(byId('out'), 'pointerdown');
    pointer(byId('out'), 'click');
    expect(onInteract).toHaveBeenCalledTimes(1);
  });
});

describe('bindPersistentLayer and focus', () => {
  it('closes no layer when focus moves into it', () => {
    render(`<div id="layer"><button id="in">In</button></div>
      <div id="region"><button id="undo">Undo</button></div>
      <button id="out">Out</button>`);
    bind('region');
    const { reasons } = open('layer', { shouldCloseOnBlur: true });

    byId('in').focus();
    byId('undo').focus();
    expect(reasons).toEqual([]);

    byId('in').focus();
    byId('out').focus();
    expect(reasons).toEqual(['blur']);
  });

  it('lets focus into it from a scope that contains, and out of it back to the scope', async () => {
    render(`<div id="layer"><button id="in">In</button><button id="in2">In 2</button></div>
      <div id="region"><button id="undo">Undo</button></div>
      <button id="out">Out</button>`);
    bind('region');
    open('layer', { isModal: true });
    byId('in2').focus();

    byId('undo').focus();
    await frame();
    await frame();
    expect(document.activeElement).toBe(byId('undo'));

    // Focus that leaves for the page still comes back to the scope.
    byId('out').focus();
    await frame();
    await frame();
    expect(document.activeElement).toBe(byId('in2'));
  });
});

describe('bindPersistentLayer and hiding outside a modal', () => {
  const hidden = (...ids: string[]) =>
    ids.filter((id) => byId(id).getAttribute('aria-hidden') === 'true');

  it('keeps it exposed and not inert', () => {
    render(`<div id="app"><div id="modal">Modal</div><div id="page">Page</div></div>
      <div id="region">Saved</div>`);
    bind('region');
    const revert = hideOutside([byId('modal')]);
    expect(hidden('page', 'region')).toEqual(['page']);
    revert();

    const revertInert = hideOutside([byId('modal')], { shouldUseInert: true });
    expect(byId('page').inert).toBe(true);
    expect(byId('region').inert).toBe(false);
    revertInert();
  });

  it('exposes it when bound while hidden, and hides it again once unbound', () => {
    render(`<div id="app"><div id="modal">Modal</div></div>
      <div id="shell"><div id="region">Saved</div><div id="side">Side</div></div>`);
    const revert = hideOutside([byId('modal')]);
    expect(hidden('shell')).toEqual(['shell']);

    const unbind = bind('region');
    expect(hidden('shell', 'region', 'side')).toEqual(['side']);

    unbind();
    // With what is around it, as before it was bound (#745).
    expect(hidden('shell', 'region', 'side')).toEqual(['shell', 'side']);

    revert();
    expect(hidden('shell', 'region', 'side')).toEqual([]);
  });

  it('exposes it and its content when bound while hidden, again after a rebind', () => {
    render(`<div id="app"><div id="modal">Modal</div></div>`);
    const region = document.createElement('div');
    region.id = 'region';
    region.innerHTML =
      '<p id="message">Saved</p><button id="undo">Undo</button>';
    document.body.append(region);
    const isHidden = (id: string) =>
      byId(id).getAttribute('aria-hidden') === 'true' || byId(id).inert;

    for (const shouldUseInert of [false, true]) {
      cleanups.push(hideOutside([byId('modal')], { shouldUseInert }));
      expect(isHidden('region')).toBe(true);

      const unbind = bind('region');
      expect(['region', 'message', 'undo'].filter(isHidden)).toEqual([]);

      // Unbound and bound again, as a React StrictMode effect does.
      unbind();
      expect(isHidden('region')).toBe(true);
      bind('region');
      expect(['region', 'message', 'undo'].filter(isHidden)).toEqual([]);

      // Reverts the call, then lets go of the bindings.
      for (const cleanup of cleanups.splice(0)) cleanup();
      expect(['region', 'message', 'undo'].filter(isHidden)).toEqual([]);
    }
  });

  it('exposes it to every call, older ones too, and leaves what newer ones expose', () => {
    render(`<div id="app"><div id="first">First</div></div>
      <div id="shell"><div id="region">Saved</div><div id="second">Second</div></div>`);
    const revertFirst = hideOutside([byId('first')]);
    const revertSecond = hideOutside([byId('second')]);

    bind('region');
    expect(hidden('app', 'shell', 'region', 'second')).toEqual(['app']);

    revertSecond();
    expect(hidden('app', 'shell', 'region', 'second')).toEqual(['second']);
    revertFirst();
    expect(hidden('app', 'shell', 'region', 'second')).toEqual([]);
  });

  it('keeps it exposed when it is added and bound later', async () => {
    render(`<div id="modal">Modal</div>`);
    const revert = hideOutside([byId('modal')]);
    render(`<div id="region">Saved</div>`);
    bind('region');
    await Promise.resolve();
    await frame();
    expect(hidden('region')).toEqual([]);
    revert();
  });
});

describe('bindPersistentLayer and the top layer', () => {
  const box =
    'position: fixed; inset: 0 auto auto 0; margin: 0; padding: 0; border: 0; width: 100px; height: 100px';
  const atBox = () => document.elementFromPoint(50, 50);
  const settle = async () => {
    await Promise.resolve();
    await frame();
  };

  /** How many times the element is shown from now on. */
  function shows(element: HTMLElement): { count: number } {
    const counter = { count: 0 };
    element.addEventListener('beforetoggle', (event) => {
      if ((event as ToggleEvent).newState === 'open') counter.count += 1;
    });
    return counter;
  }

  it("goes back above a layer's popover that opens later, keeping focus", async () => {
    render(`<div id="region" popover="manual" style="${box}"><button id="undo">Undo</button></div>
      <div id="menu" popover="manual" style="${box}">Menu</div>`);
    byId('region').showPopover();
    bind('region');
    byId('undo').focus();

    open('menu');
    byId('menu').showPopover();
    await settle();
    expect(byId('region').contains(atBox())).toBe(true);
    expect(byId('menu').matches(':popover-open')).toBe(true);
    expect(document.activeElement).toBe(byId('undo'));
  });

  it("goes above a layer's popover already open when it is bound", async () => {
    render(`<div id="menu" popover="manual" style="${box}">Menu</div>
      <div id="region" popover="manual" style="${box}">Saved</div>`);
    open('menu');
    byId('menu').showPopover();
    byId('region').showPopover();
    byId('menu').hidePopover();
    byId('menu').showPopover();
    expect(byId('menu').contains(atBox())).toBe(true);

    bind('region');
    await settle();
    expect(byId('region').contains(atBox())).toBe(true);
  });

  it('stays below popovers no layer owns, and below a menu opened from inside it', async () => {
    render(`<div id="region" popover="manual" style="${box}"><button id="trigger">More</button></div>
      <div id="tip" popover="manual" style="${box}">Tip</div>
      <div id="menu" popover="manual" style="${box}">Menu</div>`);
    byId('region').showPopover();
    bind('region');
    const regionShows = shows(byId('region'));

    byId('tip').showPopover();
    await settle();
    expect(byId('tip').contains(atBox())).toBe(true);

    open('menu', { source: 'trigger' });
    byId('menu').showPopover();
    await settle();
    expect(byId('menu').contains(atBox())).toBe(true);
    expect(regionShows.count).toBe(0);
  });

  it('stays below a submenu of a menu opened from inside it', async () => {
    render(`<div id="region" popover="manual" style="${box}"><button id="trigger">More</button></div>
      <div id="menu" popover="manual" style="${box}"><button id="item">Share</button></div>
      <div id="submenu" popover="manual" style="${box}">Submenu</div>`);
    byId('region').showPopover();
    bind('region');
    const regionShows = shows(byId('region'));

    open('menu', { source: 'trigger' });
    byId('menu').showPopover();
    open('submenu', { source: 'item' });
    byId('submenu').showPopover();
    await settle();
    expect(regionShows.count).toBe(0);
    expect(byId('submenu').contains(atBox())).toBe(true);
  });

  it('is shown again once per popover, however many bindings hold it', async () => {
    render(`<div id="region" popover="manual" style="${box}">Saved</div>
      <div id="menu" popover="manual" style="${box}">Menu</div>`);
    byId('region').showPopover();
    bind('region');
    bind('region');
    const regionShows = shows(byId('region'));

    open('menu');
    byId('menu').showPopover();
    await settle();
    expect(regionShows.count).toBe(1);
    expect(byId('region').contains(atBox())).toBe(true);
  });

  it('is never shown again while a modal dialog is open', async () => {
    render(`<div id="region" popover="manual" style="${box}">Saved</div>
      <dialog id="dialog"><div id="menu" popover="manual" style="${box}">Menu</div></dialog>`);
    byId('region').showPopover();
    bind('region');
    const regionShows = shows(byId('region'));

    (byId('dialog') as HTMLDialogElement).showModal();
    open('menu');
    byId('menu').showPopover();
    await settle();
    expect(regionShows.count).toBe(0);
    expect(byId('menu').contains(atBox())).toBe(true);
  });

  it('leaves an auto popover alone, since showing it would close the others', async () => {
    render(`<div id="region" popover="auto" style="${box}">Saved</div>
      <div id="menu" popover="manual" style="${box}">Menu</div>`);
    byId('region').showPopover();
    bind('region');
    const regionShows = shows(byId('region'));

    open('menu');
    byId('menu').showPopover();
    await settle();
    expect(regionShows.count).toBe(0);
  });

  it('stops going above once unbound', async () => {
    render(`<div id="region" popover="manual" style="${box}">Saved</div>
      <div id="menu" popover="manual" style="${box}">Menu</div>`);
    byId('region').showPopover();
    bind('region')();

    open('menu');
    byId('menu').showPopover();
    await settle();
    expect(byId('menu').contains(atBox())).toBe(true);
  });
});
