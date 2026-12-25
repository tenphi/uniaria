/**
 * Overlays in a shadow root close, stay open and give focus back as they do
 * in the page (#620). From outside, an event in a root is its host's, and
 * `contains()` stops at the root. Each test runs in the page first, which is
 * the reference.
 */

import { createToastQueue } from '@uniaria/core/toast-region';
import type { Toast } from '@uniaria/core/toast-region';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';

import './dialog';
import './drawer';
import './popover';
import './toast-region';
import type { UniToastRegionElement } from './toast-region';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

type Overlay = HTMLElement & {
  readonly isOpen: boolean;
  open(): void;
  close(): void;
};
type Place = 'the page' | 'an open root';
const PLACES: readonly Place[] = ['the page', 'an open root'];

const pause = (ms = 100) => new Promise((resolve) => setTimeout(resolve, ms));

/** Puts `html` in the page, in a box of its own, or in a root of its own. */
function put(place: Place, html: string, parent: ParentNode = document.body) {
  const host = document.createElement('div');
  parent.append(host);
  const tree =
    place === 'the page' ? host : host.attachShadow({ mode: 'open' });
  tree.innerHTML = html;
  const find = <T extends HTMLElement = HTMLElement>(id: string) =>
    tree.querySelector<T>(`#${id}`)!;
  return { host, tree, find };
}

/** The focused element's id, inside open roots too. */
function focused(): string | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active?.id ?? null;
}

const dialog = (id: string, content: string, kind = 'dialog') => `
  <uni-${kind} id="${id}"><button data-uni-part="${kind}-trigger" id="${id}-trigger">Open</button>
    <dialog data-uni="${kind}" id="${id}-root" aria-label="${id}">${content}</dialog></uni-${kind}>`;
const popover = (id: string, content: string, attributes = 'non-modal') => `
  <uni-popover id="${id}" ${attributes}><button data-uni-part="popover-trigger" id="${id}-trigger">Open</button>
    <div data-uni="popover" id="${id}-root" aria-label="${id}">${content}</div></uni-popover>`;

async function open(overlay: Overlay): Promise<void> {
  overlay.open();
  await expect.poll(() => overlay.isOpen).toBe(true);
  await pause();
}

/** A box to press, at the page's corner, that takes no press itself. */
function corner(): Element {
  const spot = document.createElement('div');
  spot.style.cssText =
    'position: fixed; inset: 0 auto auto 0; width: 4px; height: 4px; pointer-events: none';
  document.body.append(spot);
  return spot;
}

/** A toast region with one toast; gives that toast's close button. */
async function toasts(place: Place) {
  const { tree, find } = put(
    place,
    '<uni-toast-region id="region"><div data-uni="toast-region" style="inset: auto 0 0 auto; margin: 0"></div></uni-toast-region>',
  );
  const region = find('region') as UniToastRegionElement;
  const root = region.firstElementChild!;
  region.addEventListener('toastschange', (event) => {
    const list = (event as CustomEvent<readonly Toast[]>).detail;
    root.innerHTML = list
      .map(
        ({ id, title }) =>
          `<div data-element="Toast" data-key="${id}"><strong data-element="ToastTitle" data-key="${id}">${title}</strong><button data-element="ToastClose" data-key="${id}">×</button></div>`,
      )
      .join('');
  });
  const queue = createToastQueue();
  region.queue = queue;
  queue.add({ title: 'Saved', duration: null });
  const button = () =>
    tree.querySelector<HTMLElement>('[data-element="ToastClose"]')!;
  await expect.poll(button).toBeTruthy();
  await pause();
  return button;
}

/** Whether something around `element` hides it from assistive technology. */
function isHidden(element: Element): boolean {
  for (let node: Node | null = element; node;) {
    if (
      node.nodeType === 1 &&
      ((node as Element).hasAttribute('inert') ||
        (node as Element).getAttribute('aria-hidden') === 'true')
    ) {
      return true;
    }
    node = node.parentNode ?? (node as Partial<ShadowRoot>).host ?? null;
  }
  return false;
}

describe.each(PLACES)('in %s', (place) => {
  it('a modal popover is shown to a screen reader, and nothing else', async () => {
    document.body.innerHTML = '<p id="page">Page</p>';
    const { tree, find } = put(
      place,
      `<p id="beside">Beside</p>${popover('over', '<p id="content">In</p>', '')}`,
    );
    const page = document.querySelector('#page')!;
    await open(find<Overlay>('over'));
    expect([find('content'), find('beside'), page].map(isHidden)).toEqual([
      false,
      true,
      true,
    ]);
    // What comes later is hidden too, outside of it.
    find('over-root').insertAdjacentHTML('beforeend', '<p id="more">More</p>');
    const late = document.createElement('p');
    tree.append(late);
    await pause(20);
    expect([find('more'), late].map(isHidden)).toEqual([false, true]);
    find<Overlay>('over').close();
    await pause();
    expect([find('content'), find('beside'), page, late].map(isHidden)).toEqual(
      [false, false, false, false],
    );
  });

  it('a modal popover shows what it slots to a screen reader', async () => {
    const { host, find } = put(
      place,
      popover('over', '<slot></slot><p id="content">In</p>', ''),
    );
    host.insertAdjacentHTML('beforeend', '<p>Slotted</p>');
    const slotted = host.lastElementChild!;
    await open(find<Overlay>('over'));
    expect([find('content'), slotted].map(isHidden)).toEqual([
      false,
      // In the page there is no slot for it.
      place === 'the page',
    ]);
  });

  it.each(['dialog', 'drawer'])(
    'a press on the backdrop closes a %s',
    async (kind) => {
      const { find } = put(place, dialog('over', '<p>In</p>', kind));
      find('over-root').style.cssText = 'position: fixed; inset: 100px';
      await open(find<Overlay>('over'));
      // A drawer slides in: a press before its end could miss it.
      const top = () => find('over-root').getBoundingClientRect().top;
      for (let before = NaN; before !== top(); await pause()) before = top();
      await pointer.click(find('over-root'));
      expect(find<Overlay>('over').isOpen).toBe(true);
      await pointer.click(corner());
      await expect.poll(() => find<Overlay>('over').isOpen).toBe(false);
    },
  );

  it('a non-modal popover closes as its trigger is pressed again', async () => {
    const { find } = put(place, popover('over', '<button>In</button>'));
    find('over-root').style.cssText =
      'margin: 200px 0 0 0; inset: 0 auto auto 0';
    await pointer.click(find('over-trigger'));
    await expect.poll(() => find<Overlay>('over').isOpen).toBe(true);
    await pause();
    await pointer.click(find('over-trigger'));
    await pause();
    expect(find<Overlay>('over').isOpen).toBe(false);
  });

  it.each(['dialog', 'popover', 'modal popover'])(
    'a dialog that closes takes a %s inside it with it',
    async (kind) => {
      const { find } = put(place, dialog('over', '<div id="box"></div>'));
      find('over-trigger').focus();
      await keyboard.press('Enter');
      await expect.poll(() => find<Overlay>('over').isOpen).toBe(true);
      const inner = put(
        place,
        kind === 'dialog'
          ? dialog('inner', '<button>In</button>')
          : popover(
              'inner',
              '<button>In</button>',
              kind === 'popover' ? 'non-modal' : '',
            ),
        find('box'),
      );
      inner.find('inner-trigger').focus();
      await open(inner.find<Overlay>('inner'));
      find<Overlay>('over').close();
      await pause();
      expect(inner.find<Overlay>('inner').isOpen).toBe(false);
      expect(focused()).toBe('over-trigger');
    },
  );

  it('shouldCloseOnInteractOutside is told of a press as the popover’s tree sees it', async () => {
    const { find } = put(
      place,
      `<div id="tools"></div><button id="else">Else</button>${popover('over', 'In')}`,
    );
    find('over-root').style.cssText =
      'margin: 200px 0 0 0; inset: 0 auto auto 0';
    const over = find<Overlay & { shouldCloseOnInteractOutside: unknown }>(
      'over',
    );
    over.shouldCloseOnInteractOutside = (target: Element) =>
      !find('tools').contains(target);
    // A component beside it, with a root of its own.
    const tool = put(
      'an open root',
      '<span id="tool">Tool</span>',
      find('tools'),
    );
    await open(over);
    await pointer.click(tool.find('tool'));
    await pause();
    expect(over.isOpen).toBe(true);
    await pointer.click(find('else'));
    await expect.poll(() => over.isOpen).toBe(false);
  });

  it('a non-modal popover stays open as one beside it opens', async () => {
    const first = put(place, popover('first', '<button id="in">In</button>'));
    const second = put(place, popover('second', '<button>In</button>'));
    await open(first.find<Overlay>('first'));
    first.find('in').focus();
    await open(second.find<Overlay>('second'));
    expect(first.find<Overlay>('first').isOpen).toBe(true);
    expect(second.find<Overlay>('second').isOpen).toBe(true);
  });

  it('a non-modal popover closes as focus goes elsewhere', async () => {
    const first = put(place, popover('first', '<button id="in">In</button>'));
    const second = put(place, '<button id="other">Other</button>');
    await open(first.find<Overlay>('first'));
    first.find('in').focus();
    second.find('other').focus();
    await expect.poll(() => first.find<Overlay>('first').isOpen).toBe(false);
    expect(focused()).toBe('other');
  });

  it('a non-modal popover of the page stays open as a toast takes focus', async () => {
    const { find } = put(
      'the page',
      popover('over', '<button id="in">In</button>'),
    );
    const toast = await toasts(place);
    await open(find<Overlay>('over'));
    find('in').focus();
    toast().focus();
    await pause();
    expect(find<Overlay>('over').isOpen).toBe(true);
  });

  it('Escape in a toast gives focus back into the popover', async () => {
    const { find } = put(place, popover('over', '<button id="in">In</button>'));
    const toast = await toasts('the page');
    await open(find<Overlay>('over'));
    find('in').focus();
    toast().focus();
    expect(focused()).not.toBe('in');
    await keyboard.press('Escape');
    await expect.poll(focused).toBe('in');
    expect(find<Overlay>('over').isOpen).toBe(true);
  });
});
