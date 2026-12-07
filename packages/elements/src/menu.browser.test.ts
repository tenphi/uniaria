import { createAgent } from '@uniaria/core/agent';
import { releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import './menu';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

/** A menu whose Share item holds a `<uni-menu>` that names no item. */
const TREE = `
  <uni-menu id="actions">
    <button data-uni-part="menu-trigger">Actions</button>
    <div data-uni="menu">
      <div data-element="List">
        <div data-element="Item" data-key="rename">Rename</div>
        <div data-element="Item" data-key="share">
          Share
          <uni-menu id="share">
            <div data-uni="menu">
              <div data-element="List" id="share-list">
                <div data-element="Item" data-key="email">Email</div>
                <div data-element="Item" data-key="copy-link">Copy link</div>
              </div>
            </div>
          </uni-menu>
        </div>
        <div data-element="Item" data-key="delete">Delete</div>
      </div>
    </div>
  </uni-menu>`;

type MenuHost = HTMLElement & { isOpen: boolean; open(): void };

const byKey = (key: string) =>
  document.querySelector<HTMLElement>(
    `[data-element="Item"][data-key="${key}"]`,
  )!;

describe('<uni-menu> inside an item', () => {
  it('is the submenu of the item it sits in, without trigger-key', async () => {
    document.body.innerHTML = TREE;
    const root = document.querySelector<MenuHost>('#actions')!;
    const share = document.querySelector<MenuHost>('#share')!;
    root.querySelector('button')!.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => root.isOpen).toBe(true);
    await expect.poll(() => document.activeElement).toBe(byKey('rename'));
    expect(byKey('share').getAttribute('aria-haspopup')).toBe('menu');
    await userEvent.keyboard('{ArrowDown}{ArrowRight}');
    await expect.poll(() => share.isOpen).toBe(true);
    await expect.poll(() => document.activeElement).toBe(byKey('email'));
    expect(byKey('share').getAttribute('aria-controls')).toBe('share-list');
    expect(
      document.querySelector('#share-list')!.getAttribute('aria-labelledby'),
    ).toBe(byKey('share').id);
    await userEvent.keyboard('{ArrowLeft}');
    await expect.poll(() => share.isOpen).toBe(false);
    expect(document.activeElement).toBe(byKey('share'));
    expect(root.isOpen).toBe(true);
  });

  it("reads the item's text without its submenu's", async () => {
    document.body.innerHTML = TREE;
    const root = document.querySelector<MenuHost>('#actions')!;
    root.open();
    await expect.poll(() => root.isOpen).toBe(true);
    const entry = createAgent()
      .snapshot()
      .find((each) => each.component === 'menu' && each.label === 'Actions');
    expect(entry?.items).toEqual([
      { value: 'rename', label: 'Rename' },
      { value: 'share', label: 'Share' },
      { value: 'delete', label: 'Delete' },
    ]);
  });
});
