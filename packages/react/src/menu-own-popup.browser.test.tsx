/**
 * A menu whose popup the app renders by its own `isOpen`: React has taken it
 * out, and focus with it, before the menu hears that it closed. Focus goes
 * where it goes for a popup that is always there.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useState } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { useDialog } from './dialog';
import { useMenu } from './menu';

let root: Root | undefined;
afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});

const $ = (id: string) =>
  document.querySelector<HTMLElement>(`[data-t="${id}"]`)!;
const focused = () => (document.activeElement as HTMLElement).dataset.t;
/** The task in which a menu returns focus, and one more. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
const items = (...keys: string[]) =>
  keys.map((key) => ({ key, textValue: key }));

function Dialog(props: {
  readonly isOpen: boolean;
  onOpenChange(isOpen: boolean): void;
}) {
  const { parts } = useDialog(props);
  return (
    <dialog {...parts.root} aria-label="Dialog">
      <button {...parts.close} data-t="close">
        Close
      </button>
    </dialog>
  );
}

/** Each popup is in the page only while its menu is open. */
function Menus({ isContext }: { readonly isContext: boolean }) {
  const [isOpen, setOpen] = useState(false);
  const [isSubOpen, setSubOpen] = useState(false);
  const [isAsking, setAsking] = useState(false);
  const onAction = (key: string) => {
    if (key === 'ask') setAsking(true);
    if (key === 'find') $('field').focus();
  };
  const menu = useMenu({
    items: items('plain', 'ask', 'find', 'more'),
    isOpen,
    onOpenChange: setOpen,
    onAction,
  });
  const sub = useMenu({
    items: items('sub'),
    menu,
    triggerKey: 'more',
    isOpen: isSubOpen,
    onOpenChange: setSubOpen,
  });
  return (
    <>
      <button
        {...(isContext ? menu.parts.target : menu.parts.trigger)}
        data-t="at"
      >
        Letters
      </button>
      <input data-t="field" aria-label="Field" />
      {isOpen && (
        <div {...menu.parts.root}>
          <div {...menu.parts.list}>
            {['plain', 'ask', 'find', 'more'].map((key) => (
              <div key={key} {...menu.getItemProps('item', key)} data-t={key}>
                {key}
              </div>
            ))}
          </div>
        </div>
      )}
      {isSubOpen &&
        createPortal(
          <div {...sub.parts.root}>
            <div {...sub.parts.list}>
              <div {...sub.getItemProps('item', 'sub')} data-t="sub">
                Sub
              </div>
            </div>
          </div>,
          document.body,
        )}
      <Dialog isOpen={isAsking} onOpenChange={setAsking} />
    </>
  );
}

async function openMenu(isStrict: boolean, isContext = false): Promise<void> {
  root = createRoot(document.body.appendChild(document.createElement('main')));
  const menus = <Menus isContext={isContext} />;
  root.render(isStrict ? <StrictMode>{menus}</StrictMode> : menus);
  await expect.poll(() => $('at')).not.toBeNull();
  $('at').focus();
  if (isContext) {
    $('at').dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
    );
  } else await keyboard.press('Enter');
  await expect.poll(focused).toBe('plain');
}

async function goTo(id: string): Promise<void> {
  while (focused() !== id) await keyboard.press('ArrowDown');
}

describe.each([false, true])('a menu’s own popup (Strict Mode: %s)', (is) => {
  it.each(['Escape', 'Enter'])(
    'closed with %s, focus is on its trigger',
    async (key) => {
      await openMenu(is);
      await keyboard.press(key);
      await expect.poll(() => $('plain')).toBeNull();
      await expect.poll(focused).toBe('at');
    },
  );

  it('a context menu’s, focus is where it was', async () => {
    await openMenu(is, true);
    await keyboard.press('Escape');
    await expect.poll(focused).toBe('at');
  });

  it('a submenu’s, focus is on its item, and the keys go on from there', async () => {
    await openMenu(is);
    for (const key of ['Escape', 'ArrowLeft']) {
      await goTo('more');
      await keyboard.press('ArrowRight');
      await expect.poll(focused).toBe('sub');
      await keyboard.press(key);
      await expect.poll(() => $('sub')).toBeNull();
      await expect.poll(focused).toBe('more');
      await keyboard.press('ArrowUp');
      expect(focused()).toBe('find');
    }
    await keyboard.press('Escape');
    await expect.poll(focused).toBe('at');
  });

  it('a dialog an item opened gives focus back to the menu’s trigger', async () => {
    await openMenu(is);
    await goTo('ask');
    await keyboard.press('Enter');
    await expect
      .poll(() => document.querySelector('dialog:modal'))
      .toBeTruthy();
    await settle();
    expect($('close').closest('dialog')!.contains(document.activeElement)).toBe(
      true,
    );
    await keyboard.press('Escape');
    await expect.poll(focused).toBe('at');
  });

  it('leaves focus where an action or a press put it', async () => {
    await openMenu(is);
    await goTo('find');
    await keyboard.press('Enter');
    await expect.poll(() => $('plain')).toBeNull();
    await settle();
    expect(focused()).toBe('field');
  });
});

it('opened anew before its focus went back, it keeps it', async () => {
  await openMenu(false);
  await keyboard.press('Escape');
  await expect.poll(focused).toBe('at');
  await pointer.click($('at'));
  await expect.poll(() => $('plain')).not.toBeNull();
  await settle();
  expect($('plain').parentElement!.contains(document.activeElement)).toBe(true);
});
