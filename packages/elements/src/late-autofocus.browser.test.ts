/**
 * `data-autofocus` on content that a page adds as an overlay opens (#645),
 * and what the person does before it is there, which wins.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';

import './command-palette';
import './dialog';
import './menu';
import './popover';
import './select';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

type Host = HTMLElement & { readonly isOpen: boolean; open(): void };

const OVERLAYS = {
  dialog: `<uni-dialog><button data-uni-part="dialog-trigger">Open</button><dialog data-uni="dialog" aria-label="Over" id="root"><button id="own">Own</button></dialog></uni-dialog>`,
  popover: `<uni-popover><button data-uni-part="popover-trigger">Open</button><div data-uni="popover" aria-label="Over" id="root"><button id="own">Own</button></div></uni-popover>`,
};

const byId = (id: string) => document.getElementById(id)!;
const focused = () => document.activeElement?.id;
const pause = (ms = 150) => new Promise((resolve) => setTimeout(resolve, ms));

function addField(id = 'field') {
  const field = document.createElement('input');
  field.id = id;
  field.setAttribute('data-autofocus', '');
  field.setAttribute('aria-label', id);
  byId('root').append(field);
}

describe.each(Object.entries(OVERLAYS))('%s', (_name, html) => {
  function render(): Host {
    document.body.innerHTML = html;
    return document.body.firstElementChild as Host;
  }

  /** Opened by a script, with focus on the root and no field yet. */
  function open() {
    render().open();
    expect(focused()).toBe('root');
  }

  it('focuses a marked field added on openchange', async () => {
    const host = render();
    host.addEventListener('openchange', () => addField());
    await pointer.click(host.querySelector('button')!);
    await expect.poll(focused).toBe('field');
  });

  it('focuses one added a microtask later, once', async () => {
    open();
    await Promise.resolve();
    addField();
    await Promise.resolve();
    expect(focused()).toBe('field');
    addField('second');
    await pause();
    expect(focused()).toBe('field');
    // It ended: a later one takes nothing from the root either.
    byId('root').focus();
    addField('third');
    await pause();
    expect(focused()).toBe('root');
  });

  it('leaves focus the page has moved on', async () => {
    open();
    byId('own').focus();
    addField();
    await pause();
    expect(focused()).toBe('own');
  });

  it.each(['keydown', 'pointerdown'])('leaves it after a %s', async (type) => {
    open();
    byId('root').dispatchEvent(
      type === 'keydown'
        ? new KeyboardEvent(type, { key: 'ArrowDown', bubbles: true })
        : new PointerEvent(type, { bubbles: true }),
    );
    addField();
    await pause();
    expect(focused()).toBe('root');
  });

  it('leaves it once the opening is over', async () => {
    open();
    // Two frames, or 200 ms on a page that gets them late.
    await pause(300);
    addField();
    await pause();
    expect(focused()).toBe('root');
    await keyboard.press('Escape');
  });
});

const row = (part: string) =>
  `<div data-element="${part}" data-key="a">Alpha</div><div data-element="${part}" data-key="b">Beta</div>`;
/** Name, page, and what the page adds as it opens. */
const LATE_LISTS: [string, string, string][] = [
  [
    'Menu',
    '<uni-menu><button data-uni-part="menu-trigger">Open</button><div data-uni="menu" id="root"></div></uni-menu>',
    `<div data-element="List">${row('Item')}</div>`,
  ],
  [
    'Select',
    '<uni-select><div data-uni="select"><span data-element="Label">L</span><button data-element="Trigger"><span data-element="Value"></span></button><div data-element="Popover" id="root"></div></div></uni-select>',
    `<div data-element="List">${row('Option')}</div>`,
  ],
  [
    'CommandPalette',
    '<uni-command-palette><button data-uni-part="command-palette-trigger">Open</button><dialog data-uni="command-palette" id="root" aria-label="C"></dialog></uni-command-palette>',
    `<input data-element="Input" aria-label="Search" /><div data-element="List">${row('Item')}</div>`,
  ],
];
describe.each(LATE_LISTS)(
  '%s whose content the page adds',
  (_n, html, late) => {
    it.each(['on openchange', 'a microtask later'])(
      'takes the keys (%s)',
      async (when) => {
        document.body.innerHTML = html;
        const host = document.body.firstElementChild as Host;
        const add = () => {
          if (!byId('root').childElementCount) byId('root').innerHTML = late;
        };
        host.addEventListener('openchange', () => {
          if (when === 'on openchange') add();
          else queueMicrotask(add);
        });
        await pointer.click(host.querySelector('button')!);
        await pause();
        const inside = document.activeElement!;
        expect(byId('root').contains(inside)).toBe(true);
        expect(inside).not.toBe(byId('root'));
        await keyboard.press('Escape');
        await expect.poll(() => host.isOpen).toBe(false);
      },
    );
  },
);
