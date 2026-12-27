/**
 * A modal popover that an app's code opens over another one, in the page or in
 * a dialog (#753): it takes focus, and gives it back to the one below.
 */

import type { PopoverProps } from '@uniaria/core/popover';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useDialog } from './dialog';
import { useDrawer } from './drawer';
import { useMenu } from './menu';
import { usePopover } from './popover';

let root: Root;
beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement('main')));
});
afterEach(async () => {
  await releaseInput();
  root.unmount();
  document.body.replaceChildren();
});

const pause = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));
const $ = (id: string) => document.querySelector<HTMLElement>(`#${id}`)!;
const isShown = (id: string) => $(id).matches(':popover-open, :modal');
const hasFocus = (id: string) => $(id).contains(document.activeElement);

interface PopProps extends Pick<
  PopoverProps,
  'isNonModal' | 'isDismissable' | 'shouldFocusOnOpen'
> {
  readonly name: string;
  readonly children?: ReactNode;
}
function Pop({ name, children, ...props }: PopProps) {
  const { parts } = usePopover(props);
  return (
    <>
      <button {...parts.trigger} id={`open-${name}`}>
        {name}
      </button>
      <div {...parts.root} id={name} aria-label={name}>
        <input id={`first-${name}`} aria-label="First" />
        <input id={`last-${name}`} aria-label="Last" />
        {children}
      </div>
    </>
  );
}
interface HostProps {
  readonly children: ReactNode;
}
function Dialog({ children }: HostProps) {
  const { parts } = useDialog({ defaultOpen: true });
  return (
    <>
      <button {...parts.trigger} id="open-host" />
      <dialog {...parts.root} id="host" aria-label="Host">
        {children}
      </dialog>
    </>
  );
}
function Drawer({ children }: HostProps) {
  const { parts } = useDrawer({ defaultOpen: true });
  return (
    <dialog {...parts.root} id="host" aria-label="Host">
      {children}
    </dialog>
  );
}
const Page = ({ children }: HostProps) => <div>{children}</div>;

/** Opens or closes it as an app's own code does. */
async function toggle(name: string) {
  $(`open-${name}`).click();
  await pause();
}

/** It hides in the next frame, which can be late on a busy machine. */
async function closed(name: string) {
  await expect.poll(() => isShown(name)).toBe(false);
  await pause();
}

const HOSTS = Object.entries({ Page, Dialog, Drawer });

async function openBoth(Host: (props: HostProps) => ReactNode) {
  flushSync(() =>
    root.render(
      <Host>
        <Pop name="A" />
        <Pop name="B" />
      </Host>,
    ),
  );
  await pause();
  await toggle('A');
  $('last-A').focus();
  await toggle('B');
  expect([isShown('A'), isShown('B')]).toEqual([true, true]);
  expect(hasFocus('B')).toBe(true);
}

it.each(HOSTS)('%s: Tab stays in it, Escape goes back', async (_, Host) => {
  await openBoth(Host);
  $('last-B').focus();
  await keyboard.press('Tab');
  expect(document.activeElement).toBe($('first-B'));
  await keyboard.press('Escape');
  await closed('B');
  expect([isShown('A'), isShown('B')]).toEqual([true, false]);
  expect(hasFocus('A')).toBe(true);
  $('last-A').focus();
  await keyboard.press('Tab');
  expect(document.activeElement).toBe($('first-A'));
});

it.each(HOSTS)('%s: the one below closes first', async (_, Host) => {
  await openBoth(Host);
  await toggle('A');
  await closed('A');
  expect([isShown('A'), isShown('B')]).toEqual([false, true]);
  expect(hasFocus('B')).toBe(true);
});

/** A menu with a submenu. */
function Actions() {
  const file = useMenu({ items: [{ key: 'share', textValue: 'share' }] });
  const share = useMenu({
    items: [{ key: 'mail', textValue: 'mail' }],
    menu: file,
    triggerKey: 'share',
  });
  return (
    <>
      <button {...file.parts.trigger} id="open-A" />
      <div {...file.parts.root} id="A">
        <div {...file.parts.list}>
          <div {...file.getItemProps('item', 'share')}>
            share
            <div {...share.parts.root} id="N">
              <div {...share.parts.list}>
                <div {...share.getItemProps('item', 'mail')}>mail</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

const render = async (node: ReactNode) => {
  flushSync(() => root.render(node));
  await pause();
};

describe('what is on top of the first one holds no focus itself', () => {
  const popover = <Pop name="N" isNonModal isDismissable={false} />;

  it.each(
    HOSTS.flatMap(([host, Host]) =>
      [
        ['a submenu', <Actions key="1" />],
        [
          'a non-modal popover inside',
          <Pop key="2" name="A">
            {popover}
          </Pop>,
        ],
        [
          'a non-modal popover beside',
          <div key="3">
            <Pop name="A" />
            {popover}
          </div>,
        ],
      ].map(([name, node]) => [host, name as string, Host, node] as const),
    ),
  )('%s, %s: the next one takes focus', async (_, name, Host, node) => {
    await render(
      <Host>
        {node}
        <Pop name="B" />
      </Host>,
    );
    await toggle('A');
    if (name === 'a submenu') {
      $('A').querySelector<HTMLElement>('[role=menuitem]')!.focus();
      await keyboard.press('ArrowRight');
      await pause();
    } else await toggle('N');
    expect([isShown('A'), isShown('N'), hasFocus('N')]).toEqual([
      true,
      true,
      true,
    ]);
    const before = document.activeElement;

    await toggle('B');
    expect([isShown('B'), hasFocus('B')]).toEqual([true, true]);
    $('last-B').focus();
    await keyboard.press('Tab');
    expect(document.activeElement).toBe($('first-B'));
    await keyboard.press('Escape');
    await closed('B');
    expect([isShown('A'), isShown('N'), isShown('B')]).toEqual([
      true,
      true,
      false,
    ]);
    expect(document.activeElement).toBe(before);
  });
});

it('one inside a popover takes focus from a popover that is not', async () => {
  await render(
    <>
      <Pop name="N" isNonModal isDismissable={false} />
      <Pop name="A" shouldFocusOnOpen={false}>
        <Pop name="B" />
      </Pop>
    </>,
  );
  await toggle('N');
  await toggle('A');
  expect(hasFocus('N')).toBe(true);
  await toggle('B');
  expect(hasFocus('B')).toBe(true);
  // Its parent is the popover around it, which gets focus back.
  await keyboard.press('Escape');
  await closed('B');
  expect([isShown('A'), isShown('B')]).toEqual([true, false]);
  expect(hasFocus('A')).toBe(true);
});

it('gives focus back in a dialog over a popover that never had it', async () => {
  await render(
    <>
      <Pop name="A" shouldFocusOnOpen={false} />
      <Dialog>
        <Pop name="B" />
      </Dialog>
    </>,
  );
  const host = $('host') as HTMLDialogElement;
  host.close();
  await pause();
  await expect.poll(() => host.hasAttribute('data-exiting')).toBe(false);
  await toggle('A');
  expect(isShown('A')).toBe(true);
  $('open-host').click();
  await pause();
  await pointer.click($('open-B'));
  await pause();
  expect(hasFocus('B')).toBe(true);
  await keyboard.press('Escape');
  await closed('B');
  expect(document.activeElement).toBe($('open-B'));
});
