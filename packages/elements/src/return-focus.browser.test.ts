/**
 * Focus after an action in an overlay, with the custom elements, whose
 * events run a handler while the overlay is open: it opens a dialog, or
 * moves focus, at once (React's `return-focus.browser.test.tsx` covers more
 * cases).
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it, onTestFinished } from 'vitest';

import './dialog';
import './menu';
import './popover';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

type Host = HTMLElement & { isOpen: boolean; open(): void; close(): void };

const PAGE = `
  <uni-menu id="file">
    <button data-uni-part="menu-trigger">File</button>
    <div data-uni="menu">
      <div data-element="List">
        <div data-element="Item" data-key="rename">Rename</div>
      </div>
    </div>
  </uni-menu>
  <input id="name" aria-label="Name">
  <uni-dialog id="first">
    <button id="start" data-uni-part="dialog-trigger">Start</button>
    <dialog data-uni="dialog" aria-label="First">
      <button id="next">Next</button>
    </dialog>
  </uni-dialog>
  <uni-dialog id="second">
    <dialog data-uni="dialog" aria-label="Second">
      <button data-element="Close">Close</button>
    </dialog>
  </uni-dialog>`;

const byId = (id: string) => document.getElementById(id) as Host;
const focused = () => document.activeElement?.textContent;
/** The task in which a menu returns focus, and one more. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

async function chooseRename(onAction: () => void): Promise<void> {
  document.body.innerHTML = PAGE;
  byId('file').addEventListener('action', onAction);
  byId('file').querySelector('button')!.focus();
  await keyboard.press('Enter');
  await expect.poll(focused).toBe('Rename');
  await keyboard.press('Enter');
}

/** Closes the second dialog, once every other overlay has. */
async function closeSecond(): Promise<void> {
  await expect.poll(() => byId('second').isOpen).toBe(true);
  await settle();
  await keyboard.press('Escape');
  await expect.poll(() => byId('second').isOpen).toBe(false);
}

describe('focus after a menu item’s action', () => {
  it('goes back to the menu’s trigger from a dialog it opened (#523)', async () => {
    await chooseRename(() => byId('second').open());
    await closeSecond();
    await expect.poll(focused).toBe('File');
  });

  it('stays in a field the action focused (#524)', async () => {
    await chooseRename(() => byId('name').focus());
    // A popover closes frames after its action, late on a busy machine.
    await expect.poll(() => document.querySelector(':popover-open')).toBe(null);
    await settle();
    expect(document.activeElement?.id).toBe('name');
  });
});

describe('focus after a dialog another one opened (#523)', () => {
  it.each(['before', 'after'])(
    'goes back to the first one’s trigger, with the first closed %s',
    async (order) => {
      document.body.innerHTML = PAGE;
      byId('next').addEventListener('click', () => {
        if (order === 'before') byId('first').close();
        byId('second').open();
        if (order === 'after') byId('first').close();
      });
      byId('start').focus();
      await keyboard.press('Enter');
      await expect.poll(() => byId('first').isOpen).toBe(true);
      byId('next').focus();
      await keyboard.press('Enter');
      await closeSecond();
      await expect.poll(focused).toBe('Start');
    },
  );
});

describe('focus after what had it left the page', () => {
  const OVERLAYS = {
    'a dialog': `<uni-dialog id="overlay"><dialog data-uni="dialog" aria-label="Over"><button>In</button></dialog></uni-dialog>`,
    'a non-modal popover': `<uni-popover id="overlay" non-modal><div data-uni="popover" aria-label="Over"><button>In</button></div></uni-popover>`,
    'a popover': `<uni-popover id="overlay"><div data-uni="popover" aria-label="Over"><button>In</button></div></uni-popover>`,
  };
  // A link has a `host` of its own, which is no shadow root's.
  const ROWS = {
    link: `<a id="row" href="https://example.com/">Row</a>`,
    button: `<button id="row">Row</button>`,
  };

  /** Opens the overlay from the row, removes that, and closes. */
  async function closeWithoutRow(): Promise<string[]> {
    const errors: string[] = [];
    const onError = (event: ErrorEvent) => {
      event.preventDefault();
      errors.push(event.message);
    };
    window.addEventListener('error', onError);
    onTestFinished(() => window.removeEventListener('error', onError));
    byId('row').focus();
    byId('overlay').open();
    await expect.poll(() => byId('overlay').isOpen).toBe(true);
    await settle();
    byId('row').remove();
    try {
      byId('overlay').close();
    } catch (error) {
      errors.push(String(error));
    }
    await settle();
    return errors;
  }

  describe.each(Object.entries(OVERLAYS))('%s', (_name, overlay) => {
    it.each(Object.entries(ROWS))('closes without its %s', async (_, row) => {
      document.body.innerHTML = row + overlay;
      expect(await closeWithoutRow()).toEqual([]);
      const part = byId('overlay').querySelector('[data-uni]')!;
      await expect.poll(() => part.checkVisibility()).toBe(false);
    });
  });

  it.each(Object.entries(ROWS))(
    'goes to the dialog below without its %s',
    async (_, row) => {
      document.body.innerHTML = `
        <uni-dialog id="below"><dialog data-uni="dialog" aria-label="Below">${row}<button>More</button></dialog></uni-dialog>
        ${OVERLAYS['a dialog']}`;
      byId('below').open();
      await expect.poll(() => byId('below').isOpen).toBe(true);
      await settle();
      expect(await closeWithoutRow()).toEqual([]);
      const below = byId('below').querySelector('dialog')!;
      await expect
        .poll(() => below.contains(document.activeElement))
        .toBe(true);
    },
  );
});
