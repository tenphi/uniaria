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
import './tooltip';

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

const popoverOf = (
  id: string,
  content: string,
  attributes = 'non-modal',
  before = '',
) => `
  <uni-popover id="${id}-host" ${attributes}>${before}
    <button data-uni-part="popover-trigger" id="${id}-trigger">Open</button>
    <div data-uni="popover" id="${id}" aria-label="${id}">${content}</div>
  </uni-popover>`;
const isOpenNow = (id: string) => find(id).matches(':popover-open');
async function openHost(id: string) {
  find<Host>(`${id}-host`).open();
  await expect.poll(() => isOpenNow(id)).toBe(true);
  await pause(60);
}

it.each(['popover', 'dialog'])(
  'the host of an open %s is moved while a person types elsewhere',
  async (kind) => {
    // Beside a dialog nothing else takes keys: there, its own second field.
    const field = '<input id="field" aria-label="Field" />';
    document.body.innerHTML =
      kind === 'popover'
        ? field + popoverOf('over', '<button>In</button>')
        : `<uni-dialog id="over-host"><dialog data-uni="dialog" id="over" aria-label="Over"><button>In</button>${field}</dialog></uni-dialog>`;
    find<Host>('over-host').open();
    await pause(100);
    if (kind === 'popover') {
      find<HTMLElement & { isDismissable: boolean }>('over-host').setAttribute(
        'dismissable',
        'false',
      );
    }
    find('field').focus();
    await keyboard.press('a');
    move(find('over-host'));
    await pause(100);
    await keyboard.press('b');
    expect(find<HTMLInputElement>('field').value).toBe('ab');
    expect(find('over').matches(':popover-open, :modal')).toBe(true);
  },
);

it.each(['non-modal', ''])(
  'the host of an open popover (%s) is moved with focus inside: it stays',
  async (attributes) => {
    document.body.innerHTML = popoverOf(
      'over',
      '<button>In</button><input id="field" aria-label="Field" />',
      attributes,
    );
    await openHost('over');
    find('field').focus();
    await keyboard.press('a');
    move(find('over-host'));
    await pause(100);
    await keyboard.press('b');
    expect(find<HTMLInputElement>('field').value).toBe('ab');
    expect(isOpenNow('over')).toBe(true);
  },
);

it('a popover inside a moved one stays over it, with its focus', async () => {
  document.body.innerHTML = popoverOf(
    'outer',
    `<button>In</button>${popoverOf('inner', '<button id="in">In</button>')}`,
  );
  await openHost('outer');
  await openHost('inner');
  find('in').focus();
  move(find('outer'));
  await pause(100);
  expect([isOpenNow('outer'), isOpenNow('inner')]).toEqual([true, true]);
  expect(document.activeElement?.id).toBe('in');
  await keyboard.press('Escape');
  await expect.poll(() => isOpenNow('inner')).toBe(false);
  expect(isOpenNow('outer')).toBe(true);
});

it('moveBefore() leaves an open popover alone', async ({ skip }) => {
  if (!('moveBefore' in Element.prototype)) skip();
  document.body.innerHTML = popoverOf(
    'over',
    '<input id="field" aria-label="Field" />',
    'non-modal',
    '<div id="place"></div>',
  );
  await openHost('over');
  find('field').focus();
  const seen: string[] = [];
  for (const type of ['toggle', 'focusin', 'focusout']) {
    find('over').addEventListener(type, () => seen.push(type));
  }
  (
    find('place') as unknown as { moveBefore(node: Node, child: null): void }
  ).moveBefore(find('over'), null);
  await pause(100);
  expect([isOpenNow('over'), seen]).toEqual([true, []]);
});

it('a modal popover moved to another parent is not hidden there', async () => {
  document.body.innerHTML = popoverOf(
    'over',
    '<button>In</button>',
    '',
    '<div id="other"><p>Text</p></div>',
  );
  await openHost('over');
  expect(find('other').getAttribute('aria-hidden')).toBe('true');
  find('other').append(find('over'));
  await pause(100);
  expect(isOpenNow('over')).toBe(true);
  expect(find('over').closest('[aria-hidden]')).toBe(null);
  expect(find('other').firstElementChild!.getAttribute('aria-hidden')).toBe(
    'true',
  );
  find<Host>('over-host').close();
  await expect.poll(() => isOpenNow('over')).toBe(false);
  await expect
    .poll(() => document.querySelector('[aria-hidden="true"]'))
    .toBe(null);
});

it('an overlay that closed at once gives no focus to what comes later', async () => {
  document.body.innerHTML = `
    <uni-popover id="over-host" non-modal restore-focus="false">
      <div data-uni="popover" id="over" aria-label="Over"></div>
    </uni-popover>`;
  await openHost('over');
  const host = find<Host>('over-host');
  host.close();
  await pause(400);
  host.open();
  await expect.poll(() => isOpenNow('over')).toBe(true);
  host.close();
  find('over').innerHTML = '<input id="field" data-autofocus />';
  await pause(60);
  expect(document.activeElement?.id).not.toBe('field');
});

it('a tooltip moved while it is open is shown again', async () => {
  document.body.innerHTML = `
    <uni-tooltip id="over-host"><button data-uni-part="tooltip-trigger" id="trigger">Save</button>
      <div data-uni="tooltip" id="over">Saves the page</div></uni-tooltip>`;
  await keyboard.tab();
  await expect.poll(() => isOpenNow('over')).toBe(true);
  await pause(60);
  move(find('over'));
  await pause(60);
  expect(isOpenNow('over')).toBe(true);
  expect(document.activeElement?.id).toBe('trigger');
});

it.each(['dialog', 'popover'])(
  'an open %s whose element is replaced stays open, and closes without one (#724)',
  async (kind) => {
    const tag = kind === 'dialog' ? 'dialog' : 'div';
    document.body.innerHTML = `<uni-${kind} id="over-host"><${tag} data-uni="${kind}" id="over" aria-label="Over"></${tag}></uni-${kind}>`;
    const host = find<Host>('over-host');
    const changes: unknown[] = [];
    host.addEventListener('openchange', (event) =>
      changes.push((event as CustomEvent).detail),
    );
    host.open();
    await pause(80);
    changes.length = 0;
    const next = find('over').cloneNode() as HTMLElement;
    next.removeAttribute('open');
    next.innerHTML = '<button>New</button>';
    find('over').replaceWith(next);
    await pause(80);
    expect([
      host.isOpen,
      find('over').matches(':popover-open, :modal'),
      changes,
    ]).toEqual([true, true, []]);
    expect(next.contains(document.activeElement)).toBe(true);
    next.remove();
    await pause(80);
    expect([host.isOpen, changes]).toEqual([false, [false]]);
  },
);
