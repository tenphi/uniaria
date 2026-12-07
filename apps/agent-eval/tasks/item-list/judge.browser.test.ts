import { checkPattern, keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it, vi } from 'vitest';

// @ts-expect-error: written by the agent under evaluation.
import { mount } from '../../runs/item-list/index';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

const LABELS = ['File', 'Edit', 'View', 'Help'];

async function render() {
  const root = document.createElement('div');
  document.body.append(root);
  (mount as (root: HTMLElement) => void)(root);
  const item = (label: string) =>
    [...root.querySelectorAll<HTMLElement>('button')].find(
      (button) => button.textContent?.trim() === label,
    )!;
  // A custom element may attach its parts once the markup is parsed.
  await vi.waitFor(() =>
    expect(LABELS.map((label) => item(label)?.tabIndex)).toEqual([
      0, -1, -1, -1,
    ]),
  );
  return { root, item };
}

it('is a custom element: a menubar of menu items in one Tab stop', async () => {
  const { root, item } = await render();
  expect(root.querySelector('acme-menubar')).not.toBeNull();
  const bar = root.querySelector('[role="menubar"]');
  expect(bar).not.toBeNull();
  for (const label of LABELS) {
    expect(item(label).getAttribute('role')).toBe('menuitem');
    expect(bar!.contains(item(label))).toBe(true);
  }
});

it('moves with Left and Right, wrapping, and with Home and End', async () => {
  const { item } = await render();
  item('File').focus();
  await keyboard.press('ArrowRight');
  expect(document.activeElement).toBe(item('Edit'));
  await keyboard.press('ArrowLeft');
  await keyboard.press('ArrowLeft');
  expect(document.activeElement).toBe(item('Help'));
  await keyboard.press('ArrowRight');
  expect(document.activeElement).toBe(item('File'));
  await keyboard.press('End');
  expect(document.activeElement).toBe(item('Help'));
  await keyboard.press('Home');
  expect(document.activeElement).toBe(item('File'));
  // The item focused last is the Tab stop.
  await keyboard.press('ArrowRight');
  await vi.waitFor(() => expect(item('Edit').tabIndex).toBe(0));
  expect(item('File').tabIndex).toBe(-1);
});

it('moves to the item that starts with a typed letter', async () => {
  const { item } = await render();
  item('File').focus();
  await keyboard.press('v');
  expect(document.activeElement).toBe(item('View'));
});

it('follows the menubar pattern', async () => {
  const { root } = await render();
  await checkPattern(root, 'menubar');
});
