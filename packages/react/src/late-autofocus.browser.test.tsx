/**
 * `data-autofocus` on content that is rendered only while an overlay is open
 * (#645): React renders it after the overlay has opened and taken focus.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { lazy, StrictMode, Suspense } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useCommandPalette, useCommandPaletteState } from './command-palette';
import { useDialog, useDialogState } from './dialog';
import { useDrawer, useDrawerState } from './drawer';
import { usePopover, usePopoverState } from './popover';

let root: Root;
let container: HTMLElement;
/** Every element that took focus, in order. */
const seen: string[] = [];
const onFocusIn = ({ target }: FocusEvent) =>
  seen.push((target as Element).id || (target as Element).localName);

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  seen.length = 0;
  document.addEventListener('focusin', onFocusIn);
});

afterEach(async () => {
  document.removeEventListener('focusin', onFocusIn);
  await releaseInput();
  root.unmount();
  document.body.replaceChildren();
});

interface Props {
  readonly children: ReactNode;
}
interface Shown {
  readonly isOpen: boolean;
  readonly isExiting: boolean;
}
const isShown = (state: Shown) => state.isOpen || state.isExiting;

function DialogPage({ children }: Props) {
  const ui = useDialog();
  const isRendered = useDialogState(ui, isShown);
  return (
    <>
      <button {...ui.parts.trigger}>Open</button>
      <dialog {...ui.parts.root} aria-label="Over" id="root">
        {isRendered && children}
      </dialog>
    </>
  );
}

function DrawerPage({ children }: Props) {
  const ui = useDrawer();
  const isRendered = useDrawerState(ui, isShown);
  return (
    <>
      <button {...ui.parts.trigger}>Open</button>
      <dialog {...ui.parts.root} aria-label="Over" id="root">
        {isRendered && children}
      </dialog>
    </>
  );
}

function PopoverPage({ children }: Props) {
  const ui = usePopover();
  const isRendered = usePopoverState(ui, isShown);
  return (
    <>
      <button {...ui.parts.trigger}>Open</button>
      <div {...ui.parts.root} aria-label="Over" id="root">
        {isRendered && children}
      </div>
    </>
  );
}

function PalettePage() {
  const ui = useCommandPalette({ items: [{ key: 'a', textValue: 'A' }] });
  const isRendered = useCommandPaletteState(ui, isShown);
  return (
    <>
      <button {...ui.parts.trigger}>Open</button>
      <dialog {...ui.parts.root} aria-label="Over" id="root">
        {isRendered && (
          <>
            <input {...ui.parts.input} id="field" aria-label="Search" />
            <div {...ui.parts.list} aria-label="Commands">
              <div {...ui.getItemProps('item', 'a')}>A</div>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}

const FIELD = (
  <>
    <button>First</button>
    <input id="field" aria-label="Name" data-autofocus="" />
  </>
);
const PAGES: Record<string, ReactElement> = {
  Dialog: <DialogPage>{FIELD}</DialogPage>,
  Drawer: <DrawerPage>{FIELD}</DrawerPage>,
  Popover: <PopoverPage>{FIELD}</PopoverPage>,
  CommandPalette: <PalettePage />,
};

const pause = (ms = 150) => new Promise((resolve) => setTimeout(resolve, ms));
const trigger = () => container.querySelector('button')!;
const isOpened = () => container.querySelector('#root')!.matches('[data-open]');

describe.each(Object.entries(PAGES))('%s', (_name, page) => {
  it.each([false, true])(
    'focuses its marked field, each time it opens (StrictMode: %s)',
    async (isStrict) => {
      root.render(isStrict ? <StrictMode>{page}</StrictMode> : page);
      await expect.poll(trigger).toBeTruthy();
      for (const open of [
        () => pointer.click(trigger()),
        async () => {
          trigger().focus();
          await keyboard.press('Enter');
        },
      ]) {
        await open();
        await expect.poll(() => document.activeElement?.id).toBe('field');
        await keyboard.press('Escape');
        await expect.poll(() => document.activeElement).toBe(trigger());
        await expect.poll(isOpened).toBe(false);
        await pause(50);
      }
    },
  );
});

it('content that loads later leaves focus where it is', async () => {
  let load!: () => void;
  const Late = lazy(
    () =>
      new Promise<{ default: () => ReactElement }>((resolve) => {
        load = () => resolve({ default: () => FIELD });
      }),
  );
  root.render(
    <DialogPage>
      <Suspense fallback={<p>Loading</p>}>
        <Late />
      </Suspense>
    </DialogPage>,
  );
  await expect.poll(trigger).toBeTruthy();
  await pointer.click(trigger());
  await expect.poll(isOpened).toBe(true);
  await pause();
  load();
  await expect.poll(() => container.querySelector('#field')).toBeTruthy();
  await pause();
  expect(document.activeElement?.id).toBe('root');
});

it('content with nothing marked leaves focus on the dialog', async () => {
  root.render(
    <DialogPage>
      <input id="field" aria-label="Name" />
    </DialogPage>,
  );
  await expect.poll(trigger).toBeTruthy();
  await pointer.click(trigger());
  await expect.poll(isOpened).toBe(true);
  await pause();
  expect(document.activeElement?.id).toBe('root');
  expect(seen).not.toContain('field');
});
