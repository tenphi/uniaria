/**
 * A modal popover that an app's code opens over another one, in the page or in
 * a dialog (#753): it takes focus, and gives it back to the one below.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { useDialog } from './dialog';
import { useDrawer } from './drawer';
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

function Pop({ name }: { readonly name: string }) {
  const { parts } = usePopover();
  return (
    <>
      <button {...parts.trigger} id={`open-${name}`} />
      <div {...parts.root} id={name} aria-label={name}>
        <input id={`first-${name}`} aria-label="First" />
        <input id={`last-${name}`} aria-label="Last" />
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
    <dialog {...parts.root} id="host" aria-label="Host">
      {children}
    </dialog>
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
  await pause();
  expect([isShown('A'), isShown('B')]).toEqual([true, false]);
  expect(hasFocus('A')).toBe(true);
  $('last-A').focus();
  await keyboard.press('Tab');
  expect(document.activeElement).toBe($('first-A'));
});

it.each(HOSTS)('%s: the one below closes first', async (_, Host) => {
  await openBoth(Host);
  await toggle('A');
  expect([isShown('A'), isShown('B')]).toEqual([false, true]);
  expect(hasFocus('B')).toBe(true);
});
