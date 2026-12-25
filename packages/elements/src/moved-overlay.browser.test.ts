/**
 * An overlay that leaves the page and comes back in the same task, as code
 * that sorts or moves rows does (#622). The browser hides a popover or a
 * dialog that leaves, and tells nobody in time.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import './dialog';
import './menu';
import './popover';
import './select';

const EXIT = `
  @keyframes leave { to { opacity: 0; } }
  [data-exiting] { animation: leave 300ms; }`;

beforeEach(() => {
  const style = document.createElement('style');
  style.textContent = EXIT;
  document.head.append(style);
  return () => style.remove();
});

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

type Host = HTMLElement & { open(): void; close(): void; isOpen: boolean };

const PAGES = {
  select: `
    <uni-select id="host"><div data-uni="select">
      <span data-element="Label">Region</span>
      <button data-element="Trigger" id="trigger"><span data-element="Value"></span></button>
      <div data-element="Popover" id="popup"><div data-element="List">
        <div data-element="Option" data-key="a">Frankfurt</div>
        <div data-element="Option" data-key="b">Virginia</div>
      </div></div>
    </div></uni-select>`,
  menu: `
    <uni-menu id="host">
      <button data-uni-part="menu-trigger" id="trigger">Actions</button>
      <div data-uni="menu" id="popup"><div data-element="List">
        <div data-element="Item" data-key="a">Rename</div>
        <div data-element="Item" data-key="b">Delete</div>
      </div></div>
    </uni-menu>`,
  popover: `
    <uni-popover id="host">
      <button data-uni-part="popover-trigger" id="trigger">Open</button>
      <div data-uni="popover" id="popup" aria-label="More"><button>In</button></div>
    </uni-popover>`,
  dialog: `
    <uni-dialog id="host">
      <button data-uni-part="dialog-trigger" id="trigger">Open</button>
      <dialog data-uni="dialog" id="popup" aria-label="More"><button>In</button></dialog>
    </uni-dialog>`,
} as const;

const find = <T extends HTMLElement>(id: string) =>
  document.querySelector<T>(`#${id}`)!;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const isShown = () =>
  find('popup').matches(':popover-open') || find('popup').matches(':modal');
const isInside = () => find('popup').contains(document.activeElement);

/** Takes the element out of the page and puts it back where it was. */
function move(element: HTMLElement) {
  const { parentNode, nextSibling } = element;
  element.remove();
  parentNode!.insertBefore(element, nextSibling);
}

describe.each(Object.entries(PAGES))('%s', (_name, html) => {
  async function open() {
    document.body.innerHTML = html;
    find('trigger').focus();
    const host = find<Host>('host');
    host.open();
    await expect.poll(isInside).toBe(true);
    await pause(60);
    return host;
  }

  it.each(['popup', 'host'])(
    'its %s moved while it closes: it stays closed, and opens again',
    async (id) => {
      const host = await open();
      host.close();
      await pause(50);
      expect(find('popup').hasAttribute('data-exiting')).toBe(true);
      move(find(id));
      await pause(50);
      // At once: nobody sees what left the page close.
      expect(host.isOpen).toBe(false);
      expect(isShown()).toBe(false);
      expect(isInside()).toBe(false);
      await pause(350);
      expect(isShown()).toBe(false);
      expect(find('popup').hasAttribute('data-exiting')).toBe(false);
      host.open();
      await expect.poll(isShown).toBe(true);
      await expect.poll(isInside).toBe(true);
    },
  );

  it.each(['popup', 'host'])(
    'its %s moved while it closes, and opened at once: it is shown',
    async (id) => {
      const host = await open();
      host.close();
      await pause(50);
      move(find(id));
      host.open();
      await pause(100);
      expect(host.isOpen).toBe(true);
      expect(isShown()).toBe(true);
      expect(isInside()).toBe(true);
      await keyboard.press('Escape');
      await expect.poll(isShown).toBe(false);
    },
  );

  it.each(['popup', 'host'])(
    'its %s moved while it is open: what it says is what is shown',
    async (id) => {
      const host = await open();
      move(find(id));
      await pause(150);
      expect(isShown()).toBe(host.isOpen);
      if (host.isOpen) host.close();
      await expect.poll(isShown).toBe(false);
      host.open();
      await expect.poll(isShown).toBe(true);
      await expect.poll(isInside).toBe(true);
    },
  );
});
