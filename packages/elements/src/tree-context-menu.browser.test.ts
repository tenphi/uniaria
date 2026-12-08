/**
 * A context menu on a tree's rows (the Tree page, Context menus on rows):
 * one `<uni-menu>` whose target holds the tree, and the row read from the
 * DOM event its `openchange` carries, from a right click or a key.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';

import type { UniChangeEvent } from './define-element';
import './menu';
import './tree';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

const FILES = `
  <uni-menu id="file-actions">
    <div data-uni-part="menu-target">
      <h3 id="title">Files</h3>
      <uni-tree>
        <div data-uni="tree" aria-label="Files">
          <div data-element="Item" data-key="src">src</div>
          <div data-element="Item" data-key="index" data-level="2">index.ts</div>
          <div data-element="Item" data-key="readme">README.md</div>
        </div>
      </uni-tree>
    </div>
    <div data-uni="menu">
      <div data-element="List" aria-label="File actions">
        <div data-element="Item" data-key="rename">Rename</div>
        <div data-element="Item" data-key="delete">Delete</div>
      </div>
    </div>
  </uni-menu>`;

type MenuHost = HTMLElement & { isOpen: boolean };

/** A tree row by its key. */
const row = (key: string) =>
  document.querySelector<HTMLElement>(`[role="treeitem"][data-key="${key}"]`)!;

/** A menu item by its key. */
const menuItem = (key: string) =>
  document.querySelector<HTMLElement>(`[role="menuitem"][data-key="${key}"]`)!;

/**
 * Mounts the files and their menu, and records the row each opening was
 * asked on, as the docs read it, and each action with that row.
 */
function mount() {
  document.body.innerHTML = FILES;
  const menu = document.querySelector<MenuHost>('#file-actions')!;
  const asked: (string | undefined)[] = [];
  const actions: string[] = [];
  let current: string | undefined;
  menu.addEventListener('openchange', (event) => {
    const change = event as UniChangeEvent<boolean>;
    if (!change.detail) return;
    const target = change.event?.target as Element | undefined;
    current =
      target
        ?.closest<HTMLElement>('[role="treeitem"]')
        ?.getAttribute('data-key') ?? undefined;
    asked.push(current);
    // Outside every row, no menu.
    if (!current) change.preventDefault();
  });
  menu.addEventListener('action', (event) => {
    actions.push(`${(event as CustomEvent<string>).detail} ${current}`);
  });
  return { menu, asked, actions };
}

/**
 * Shift+F10 on the focused element. Where the browser sends no
 * `contextmenu` for it (Firefox and WebKit under Playwright), sends the one
 * the browser would: on the focused element, at its center.
 */
async function askByKey(): Promise<void> {
  let hasEvent = false;
  const listening = new AbortController();
  window.addEventListener(
    'contextmenu',
    () => {
      hasEvent = true;
    },
    { capture: true, signal: listening.signal },
  );
  await keyboard.down('Shift');
  await keyboard.press('F10');
  await keyboard.up('Shift');
  listening.abort();
  if (hasEvent) return;
  const element = document.activeElement as HTMLElement;
  const box = element.getBoundingClientRect();
  element.dispatchEvent(
    new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: box.left + box.width / 2,
      clientY: box.top + box.height / 2,
    }),
  );
}

describe('a context menu on the rows of a <uni-tree>', () => {
  it('opens on the row a right click is on, and its action knows the row', async () => {
    const { menu, asked, actions } = mount();
    await pointer.click(row('readme'), { button: 'right' });
    await expect.poll(() => menu.isOpen).toBe(true);
    await expect.poll(() => document.activeElement).toBe(menuItem('rename'));
    expect(asked).toEqual(['readme']);
    // The press focused the row, and Escape gives focus back to it.
    await keyboard.press('Escape');
    await expect.poll(() => menu.isOpen).toBe(false);
    await expect.poll(() => document.activeElement).toBe(row('readme'));
    await pointer.click(row('src'), { button: 'right' });
    await expect.poll(() => menu.isOpen).toBe(true);
    expect(asked).toEqual(['readme', 'src']);
    await pointer.click(menuItem('delete'));
    await expect.poll(() => menu.isOpen).toBe(false);
    expect(actions).toEqual(['delete src']);
  });

  it('stays shut where no row is, once its opening is cancelled', async () => {
    const { menu, asked } = mount();
    const title = document.querySelector<HTMLElement>('#title')!;
    // Whether the browser's menu would open: nothing prevented it.
    let isPrevented: boolean | undefined;
    window.addEventListener(
      'contextmenu',
      (event) => {
        isPrevented = event.defaultPrevented;
        event.preventDefault();
      },
      { once: true },
    );
    await pointer.click(title, { button: 'right' });
    expect(asked).toEqual([undefined]);
    expect(menu.isOpen).toBe(false);
    // The target still takes the context menu, so the browser's stays shut.
    expect(isPrevented).toBe(true);
  });

  it('opens from a key on the focused row, at its center, and gives focus back to it', async () => {
    const { menu, asked } = mount();
    // Open src, so its child is a row to reach.
    row('src').focus();
    await keyboard.press('ArrowRight');
    await keyboard.press('ArrowDown');
    const index = row('index');
    await expect.poll(() => document.activeElement).toBe(index);
    await askByKey();
    await expect.poll(() => menu.isOpen).toBe(true);
    expect(asked).toEqual(['index']);
    // Below the point, from the row's center.
    const box = index.getBoundingClientRect();
    const popup = document
      .querySelector('[data-uni="menu"]')!
      .getBoundingClientRect();
    expect(popup.top).toBeCloseTo(box.top + box.height / 2, 0);
    expect(popup.left).toBeCloseTo(box.left + box.width / 2, 0);
    await keyboard.press('Escape');
    await expect.poll(() => menu.isOpen).toBe(false);
    await expect.poll(() => document.activeElement).toBe(index);
  });

  it('leaves the tree’s keys and presses to the tree', async () => {
    const { menu } = mount();
    await pointer.click(row('readme'));
    expect(document.activeElement).toBe(row('readme'));
    await keyboard.press('Home');
    expect(document.activeElement).toBe(row('src'));
    expect(menu.isOpen).toBe(false);
  });
});
