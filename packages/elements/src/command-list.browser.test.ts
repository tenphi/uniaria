/**
 * `<uni-command-list>`: what only an element has: its commands read from the
 * markup, its attributes, and text typed before it upgrades.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it, vi } from 'vitest';

import './command-list';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const settle = () => new Promise((resolve) => setTimeout(resolve));

const markup = (attributes = '') => `
  <uni-command-list ${attributes}>
    <div data-uni="command-list">
      <label data-element="Label">Search commands</label>
      <input data-element="Input" type="search" />
      <div data-element="List">
        <div data-element="Item" data-key="new-file" data-shortcut="shift+n">
          New file
          <span data-element="ItemDescription" data-key="new-file">Starts empty</span>
          <kbd data-element="ItemShortcut" data-key="new-file">⇧N</kbd>
        </div>
        <div data-element="Group" data-key="go">
          <span data-element="GroupLabel" data-key="go">Go to</span>
          <a data-element="Item" data-key="docs" data-href="#docs">Docs</a>
          <div data-element="Item" data-key="team" data-text-value="People">Team</div>
        </div>
      </div>
      <p data-element="Empty">No commands match</p>
    </div>
  </uni-command-list>`;

function parts(root: ParentNode = document) {
  const host = root.querySelector('uni-command-list')!;
  const item = (key: string) =>
    host.querySelector<HTMLElement>(
      `[data-element="Item"][data-key="${key}"]`,
    )!;
  return {
    host,
    item,
    input: host.querySelector('input')!,
    shown: () =>
      ['new-file', 'docs', 'team'].filter((key) => !item(key).hidden),
  };
}

it('reads its commands, groups, links and shortcuts from the markup', async () => {
  document.body.innerHTML = markup();
  const { host, item, input, shown } = parts();
  await settle();
  expect(item('new-file').getAttribute('role')).toBe('menuitem');
  expect(item('new-file').getAttribute('aria-keyshortcuts')).toBe('Shift+N');
  expect(item('docs').getAttribute('href')).toBe('#docs');
  input.focus();
  // Neither the description nor the shown shortcut is what a person types.
  await keyboard.press('e');
  expect(shown()).toEqual(['new-file', 'team']);
  await keyboard.press('m');
  expect(shown()).toEqual([]);
  expect(host.instance.getState()).toMatchObject({ isEmpty: true });
  await keyboard.press('Escape');
  for (const letter of 'peop') await keyboard.press(letter);
  expect(shown()).toEqual(['team']);
});

it('reports action with the key, and an Event a listener can make wait', async () => {
  document.body.innerHTML = markup();
  const { host, item, input } = parts();
  let done!: () => void;
  const keys: string[] = [];
  host.addEventListener('action', (event) => {
    const action = event as CustomEvent<string> & {
      waitUntil(promise: Promise<void>): void;
    };
    keys.push(action.detail);
    action.waitUntil(new Promise((resolve) => (done = resolve)));
  });
  input.focus();
  await keyboard.press('Enter');
  expect(keys).toEqual(['new-file']);
  expect(item('new-file').hasAttribute('data-pending')).toBe(true);
  done();
  await expect
    .poll(() => item('new-file').hasAttribute('data-pending'))
    .toBe(false);
});

it('takes its props as attributes', async () => {
  document.body.innerHTML = markup(
    `filter="startsWith" disabled-keys='["new-file"]' focus-wrap="false" loading loading-delay="0" pending-announcement="Working"`,
  );
  const { host, item, input } = parts();
  await settle();
  expect(host).toMatchObject({
    filter: 'startsWith',
    shouldFocusWrap: false,
    isLoading: true,
    loadingDelay: 0,
    pendingAnnouncement: 'Working',
  });
  expect(item('new-file').getAttribute('aria-disabled')).toBe('true');
  input.focus();
  expect(host.instance.getState()).toMatchObject({ focusedKey: 'docs' });
});

it('takes text typed before it upgrades', async () => {
  // Parsed outside the document, so nothing upgrades yet.
  const page = new DOMParser().parseFromString(markup(), 'text/html');
  const host = page.querySelector('uni-command-list')!;
  host.querySelector('input')!.value = 'docs';
  document.body.append(document.adoptNode(host));
  const { input, shown } = parts();
  await settle();
  expect(input.value).toBe('docs');
  expect(shown()).toEqual(['docs']);
});
