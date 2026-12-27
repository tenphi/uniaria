import { createAgent } from '@uniaria/core/agent';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import type { UniActionEvent } from './define-element';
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

/** The popup of a `<uni-menu>`, and its box against its item's. */
function placement(host: HTMLElement, key: string) {
  const popup = host.querySelector<HTMLElement>('[data-uni="menu"]')!;
  const box = popup.getBoundingClientRect();
  const item = byKey(key).getBoundingClientRect();
  return {
    side: popup.getAttribute('data-placement'),
    left: Math.round(box.left - item.right),
    top: Math.round(box.top - item.top),
  };
}

describe('<uni-menu> open on mount', () => {
  it('places a submenu open from the start beside its item', async () => {
    document.body.innerHTML = TREE.replace(
      'id="actions"',
      'id="actions" default-open',
    ).replace('id="share"', 'id="share" default-open');
    const share = document.querySelector<MenuHost>('#share')!;
    await expect.poll(() => share.isOpen).toBe(true);
    await expect
      .poll(() => placement(share, 'share'))
      .toEqual({ side: 'right', left: 0, top: 0 });
  });

  it("places a context menu open from the start at its target's center", async () => {
    document.body.innerHTML = `
      <uni-menu default-open>
        <div
          data-uni-part="menu-target"
          tabindex="0"
          style="position: fixed; left: 100px; top: 100px; width: 200px; height: 100px"
        >Files</div>
        <div data-uni="menu">
          <div data-element="List">
            <div data-element="Item" data-key="open">Open</div>
          </div>
        </div>
      </uni-menu>`;
    const popup = document.querySelector<HTMLElement>('[data-uni="menu"]')!;
    await expect
      .poll(() => {
        const box = popup.getBoundingClientRect();
        return {
          side: popup.getAttribute('data-placement'),
          left: Math.round(box.left),
          top: Math.round(box.top),
        };
      })
      .toEqual({ side: 'bottom', left: 200, top: 150 });
  });
});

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
    // Named by its text alone, not the submenu's inside it.
    expect(byKey('share').getAttribute('aria-label')).toBe('Share');
    await userEvent.keyboard('{ArrowDown}{ArrowRight}');
    await expect.poll(() => share.isOpen).toBe(true);
    await expect.poll(() => document.activeElement).toBe(byKey('email'));
    expect(byKey('share').getAttribute('aria-controls')).toBe('share-list');
    expect(
      document.querySelector('#share-list')!.getAttribute('aria-labelledby'),
    ).toBe(byKey('share').id);
    await userEvent.keyboard('{ArrowLeft}');
    await expect.poll(() => share.isOpen).toBe(false);
    // Focus is back on its item a task later.
    await expect.poll(() => document.activeElement).toBe(byKey('share'));
    expect(root.isOpen).toBe(true);
  });

  it('takes focus when reopened while it is still closing', async () => {
    document.body.innerHTML = TREE;
    const root = document.querySelector<MenuHost>('#actions')!;
    const share = document.querySelector<MenuHost>('#share')!;
    root.querySelector('button')!.focus();
    await userEvent.keyboard('{Enter}{ArrowDown}{ArrowRight}');
    await expect.poll(() => document.activeElement).toBe(byKey('email'));
    await userEvent.keyboard('{ArrowLeft}');
    // Focus is back on its item a task later, before its popup hides.
    await expect
      .poll(() => document.activeElement, { interval: 1 })
      .toBe(byKey('share'));
    share.open();
    await expect.poll(() => document.activeElement).toBe(byKey('email'));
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

  it('runs the item of a submenu that a press, drag and release from the trigger ends on, closing every level', async () => {
    document.body.innerHTML = `<style>
        [data-uni-part="menu-trigger"] { position: fixed; left: 20px; top: 20px; width: 120px; height: 30px; margin: 0 }
        [data-uni="menu"] { width: 140px; margin: 0; padding: 0; border: 0 }
        [data-element="Item"] { display: block; height: 24px; font: 14px/24px sans-serif }
      </style>${TREE}`;
    const root = document.querySelector<MenuHost>('#actions')!;
    const share = document.querySelector<MenuHost>('#share')!;
    const ran: string[] = [];
    root.addEventListener('action', (event) => {
      ran.push((event as CustomEvent<string>).detail);
    });
    const trigger = root.querySelector('button')!;
    await pointer.down(trigger);
    await expect.poll(() => root.isOpen).toBe(true);
    // Resting on Share with the button held opens its submenu.
    await pointer.move(byKey('share'));
    await expect.poll(() => share.isOpen).toBe(true);
    await pointer.move(byKey('copy-link'));
    await expect.poll(() => document.activeElement).toBe(byKey('copy-link'));
    await pointer.up();
    await expect.poll(() => ran).toEqual(['copy-link']);
    await expect.poll(() => root.isOpen).toBe(false);
    expect(share.isOpen).toBe(false);
    await expect.poll(() => document.activeElement).toBe(trigger);
  });

  it('keeps every level open while a submenu item waits, and closes them all once it resolves', async () => {
    document.body.innerHTML = TREE;
    const root = document.querySelector<MenuHost>('#actions')!;
    const share = document.querySelector<MenuHost>('#share')!;
    let resolve!: () => void;
    const work = new Promise<void>((done) => (resolve = done));
    const ran: string[] = [];
    // The submenu's action bubbles to the root's host, as its own does.
    root.addEventListener('action', (event) => {
      const action = event as UniActionEvent<string>;
      ran.push(action.detail);
      action.waitUntil(work);
    });
    const trigger = root.querySelector('button')!;
    trigger.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(byKey('rename'));
    await userEvent.keyboard('{ArrowDown}{ArrowRight}');
    await expect.poll(() => document.activeElement).toBe(byKey('email'));
    await userEvent.keyboard('{Enter}');
    expect(ran).toEqual(['email']);
    expect(byKey('email').getAttribute('aria-busy')).toBe('true');
    expect(byKey('email').hasAttribute('data-pending')).toBe(true);
    expect(share.isOpen).toBe(true);
    expect(root.isOpen).toBe(true);
    expect(document.activeElement).toBe(byKey('email'));

    resolve();
    await expect.poll(() => root.isOpen).toBe(false);
    expect(share.isOpen).toBe(false);
    expect(byKey('email').hasAttribute('data-pending')).toBe(false);
    await expect.poll(() => document.activeElement).toBe(trigger);
  });

  it('opens a third level, closes one level at a time, and an item there closes them all', async () => {
    document.body.innerHTML = `
      <uni-menu id="actions">
        <button data-uni-part="menu-trigger">Actions</button>
        <div data-uni="menu">
          <div data-element="List">
            <div data-element="Item" data-key="share">
              Share
              <uni-menu id="share">
                <div data-uni="menu">
                  <div data-element="List">
                    <div data-element="Item" data-key="email">Email</div>
                    <div data-element="Item" data-key="more">
                      More
                      <uni-menu id="more">
                        <div data-uni="menu">
                          <div data-element="List">
                            <div data-element="Item" data-key="embed">Embed</div>
                            <div data-element="Item" data-key="print">Print</div>
                          </div>
                        </div>
                      </uni-menu>
                    </div>
                  </div>
                </div>
              </uni-menu>
            </div>
          </div>
        </div>
      </uni-menu>`;
    const [root, share, more] = ['#actions', '#share', '#more'].map(
      (selector) => document.querySelector<MenuHost>(selector)!,
    ) as [MenuHost, MenuHost, MenuHost];
    const ran: string[] = [];
    root.addEventListener('action', (event) => {
      ran.push((event as CustomEvent<string>).detail);
    });
    root.querySelector('button')!.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(byKey('share'));
    await userEvent.keyboard('{ArrowRight}');
    await expect.poll(() => document.activeElement).toBe(byKey('email'));
    await userEvent.keyboard('{ArrowDown}{ArrowRight}');
    await expect.poll(() => more.isOpen).toBe(true);
    await expect.poll(() => document.activeElement).toBe(byKey('embed'));
    expect(byKey('more').getAttribute('aria-expanded')).toBe('true');
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => more.isOpen).toBe(false);
    expect(document.activeElement).toBe(byKey('more'));
    expect(share.isOpen).toBe(true);
    await userEvent.keyboard('{ArrowRight}{ArrowDown}{Enter}');
    await expect.poll(() => root.isOpen).toBe(false);
    expect(share.isOpen).toBe(false);
    expect(more.isOpen).toBe(false);
    expect(ran).toEqual(['print']);
    await expect
      .poll(() => document.activeElement)
      .toBe(root.querySelector('button'));
  });
});

/** The menu of `TREE`, laid out so its Share submenu opens beside it. */
const PLACED = `
  <style>
    #actions > button { position: fixed; left: 40px; top: 30px; width: 120px; height: 30px; margin: 0 }
    #actions [data-uni="menu"] { width: 160px; margin: 0; padding: 0; border: 0 }
    #share [data-uni="menu"] { width: 140px; margin: 0 0 0 4px }
    #actions [data-element="Item"] { display: block; height: 24px; margin: 0; padding: 0; font: 14px/24px sans-serif }
    .mark { position: fixed; width: 2px; height: 2px; pointer-events: none }
  </style>
  ${TREE}`;

/** A spot the pointer can move to, at a point of the page. */
function mark(x: number, y: number): HTMLElement {
  const spot = document.createElement('i');
  spot.className = 'mark';
  spot.style.left = `${x - 1}px`;
  spot.style.top = `${y - 1}px`;
  document.body.append(spot);
  return spot;
}

describe('<uni-menu> with a submenu hover opened', () => {
  it('closes only that submenu on Escape while keyboard focus stays on another item', async () => {
    document.body.innerHTML = PLACED;
    const root = document.querySelector<MenuHost>('#actions')!;
    const share = document.querySelector<MenuHost>('#share')!;
    root.querySelector('button')!.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(byKey('rename'));
    await pointer.move(byKey('share'));
    await expect.poll(() => share.isOpen).toBe(true);
    // Hover opened it: focus stays where the keyboard left it.
    expect(document.activeElement).toBe(byKey('rename'));
    await keyboard.press('Escape');
    await expect.poll(() => share.isOpen).toBe(false);
    expect(root.isOpen).toBe(true);
    expect(document.activeElement).toBe(byKey('rename'));
    // The next Escape closes the menu itself.
    await keyboard.press('Escape');
    await expect.poll(() => root.isOpen).toBe(false);
  });

  it('gives an item the pointer crossed toward the submenu no hover once it rests in the gap beside it', async () => {
    document.body.innerHTML = PLACED;
    const root = document.querySelector<MenuHost>('#actions')!;
    const share = document.querySelector<MenuHost>('#share')!;
    await pointer.click(root.querySelector('button')!);
    await expect.poll(() => root.isOpen).toBe(true);
    await pointer.move(byKey('share'));
    await expect.poll(() => share.isOpen).toBe(true);
    const submenu = share
      .querySelector<HTMLElement>('[data-uni="menu"]')!
      .getBoundingClientRect();
    const below = byKey('delete').getBoundingClientRect();
    // There is a gap between the items' end and the submenu.
    expect(submenu.left - below.right).toBeGreaterThan(2);
    // The two moves below are two round trips to the test runner, which can
    // take longer than the safe area's 300 ms rest on a busy machine: the
    // pointer would then really rest on Delete, which takes the hover and
    // closes the submenu. Fake timers make the moves instant to the rest
    // timer, so only the 600 ms the test waits counts.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      // Toward the submenu across Delete, inside the safe area: no hover.
      await pointer.move(mark(below.right - 6, below.top + 9));
      expect(byKey('delete').hasAttribute('data-hovered')).toBe(false);
      // Then off Delete, into the gap, where it rests.
      await pointer.move(
        mark((below.right + submenu.left) / 2, below.top + 12),
      );
      vi.advanceTimersByTime(600);
    } finally {
      vi.useRealTimers();
    }
    expect(byKey('delete').hasAttribute('data-hovered')).toBe(false);
    expect(share.isOpen).toBe(true);
  });
});
