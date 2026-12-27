/**
 * A submenu whose popup isn't inside its item (#768) looks right until the menu
 * closes, and loses focus then. So Menu warns as it opens.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { useMenu } from './menu';

const FILE = ['share', 'rename'].map((key) => ({ key, textValue: key }));
const SHARE = [{ key: 'mail', textValue: 'Mail' }];

let root: Root | undefined;
let warned: string[];
beforeEach(() => {
  warned = [];
  vi.spyOn(console, 'warn').mockImplementation((...args) => {
    warned.push(args.join(' '));
  });
});
afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

interface Props {
  readonly isInside: boolean;
  readonly isItemRendered?: boolean;
  readonly isShareOpen?: boolean;
}

function App({ isInside, isItemRendered = true, isShareOpen }: Props) {
  const file = useMenu({ items: FILE });
  const share = useMenu({
    items: SHARE,
    menu: file,
    triggerKey: 'share',
    defaultOpen: isShareOpen,
  });
  const popup = (
    <div {...share.parts.root}>
      <div {...share.parts.list}>
        <div {...share.getItemProps('item', 'mail')}>Mail</div>
      </div>
    </div>
  );
  return (
    <>
      <button {...file.parts.trigger}>File</button>
      <div {...file.parts.root}>
        <div {...file.parts.list}>
          {isItemRendered && (
            <div {...file.getItemProps('item', 'share')}>
              Share{isInside && popup}
            </div>
          )}
          <div {...file.getItemProps('item', 'rename')}>Rename</div>
        </div>
      </div>
      {!isInside && popup}
    </>
  );
}

const isOpen = () => document.querySelectorAll(':popover-open').length;
async function show(props: Props) {
  root = createRoot(document.body.appendChild(document.createElement('main')));
  flushSync(() => root!.render(<App {...props} />));
  document.querySelector('button')!.focus();
  await keyboard.press('Enter');
  await vi.waitFor(() => expect(isOpen()).toBe(1));
}
async function openShare() {
  await keyboard.press('ArrowRight');
  await vi.waitFor(() => expect(isOpen()).toBe(2));
}

it('warns once as it opens, and names the item', async () => {
  await show({ isInside: false });
  expect(warned).toEqual([]);
  await openShare();
  expect(warned).toEqual([
    expect.stringMatching(/submenu must be inside its item, 'share'/),
  ]);
  await keyboard.press('Escape');
  await vi.waitFor(() => expect(isOpen()).toBe(1));
  await openShare();
  expect(warned).toHaveLength(1);
});

it('says nothing about one inside its item', async () => {
  await show({ isInside: true });
  await openShare();
  expect(warned).toEqual([]);
});

it('says nothing while the item is not rendered', async () => {
  root = createRoot(document.body.appendChild(document.createElement('main')));
  flushSync(() =>
    root!.render(<App isInside={false} isItemRendered={false} isShareOpen />),
  );
  await vi.waitFor(() => expect(isOpen()).toBe(1));
  expect(warned).toEqual([]);
});
