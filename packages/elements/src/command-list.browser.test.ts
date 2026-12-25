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

const command = (key: string, text: string) =>
  `<div data-element="Item" data-key="${key}">${text}</div>`;
const page = (key: string, content: string) =>
  `<div data-element="Page" data-key="${key}">${content}</div>`;

/** A command list with `content` as its list, and which of it shows. */
async function paged(content: string) {
  document.body.innerHTML = `
    <uni-command-list>
      <div data-uni="command-list">
        <button data-element="Back">Back</button>
        <input data-element="Input" aria-label="Search" />
        <div data-element="List" aria-label="Commands">${content}</div>
      </div>
    </uni-command-list>`;
  await settle();
  const host = document.querySelector('uni-command-list')!;
  return {
    host,
    list: host.querySelector('[data-element="List"]')!,
    input: host.querySelector('input')!,
    shown: () =>
      [...host.querySelectorAll<HTMLElement>('[data-element="Item"]')]
        .filter((each) => each.checkVisibility())
        .map((each) => each.dataset.key),
  };
}

it('reads pages from the markup, side by side or inside each other', async () => {
  const contrast = page('contrast', command('high', 'High'));
  for (const content of [
    // Side by side, the nested one before the page its command is on.
    contrast +
      command('theme', 'Theme') +
      page('theme', command('dark', 'Dark') + command('contrast', 'Contrast')),
    // Inside each other, as the pages nest.
    command('theme', 'Theme') +
      page(
        'theme',
        command('dark', 'Dark') + command('contrast', 'Contrast') + contrast,
      ),
  ]) {
    const { host, input, shown } = await paged(content);
    expect(shown()).toEqual(['theme']);
    input.focus();
    await keyboard.press('Enter');
    expect(shown()).toEqual(['dark', 'contrast']);
    host.openPage('contrast');
    expect(shown()).toEqual(['high']);
    expect(host.page).toBe('contrast');
    await keyboard.press('Backspace');
    expect(shown()).toEqual(['dark', 'contrast']);
    host.back();
    expect(shown()).toEqual(['theme']);
  }
});

it('takes a page added to the markup later, and starts on the page its attribute names', async () => {
  const { host, list, input, shown } = await paged(
    command('theme', 'Theme') + command('new', 'New file'),
  );
  const theme = host.querySelector('[data-key="theme"]')!;
  expect(theme.hasAttribute('data-page')).toBe(false);
  list.insertAdjacentHTML('beforeend', page('theme', command('dark', 'Dark')));
  await expect.poll(() => theme.hasAttribute('data-page')).toBe(true);
  expect(shown()).toEqual(['theme', 'new']);
  input.focus();
  await keyboard.press('Enter');
  expect(shown()).toEqual(['dark']);
  host.querySelector('[data-element="Page"]')!.remove();
  await expect.poll(shown).toEqual(['theme', 'new']);
  expect(theme.hasAttribute('data-page')).toBe(false);

  document.body.innerHTML = document.body.innerHTML.replace(
    '<uni-command-list>',
    '<uni-command-list default-page="theme">',
  );
  const started = document.querySelector('uni-command-list')!;
  started
    .querySelector('[data-element="List"]')!
    .insertAdjacentHTML('beforeend', page('theme', command('dark', 'Dark')));
  await expect
    .poll(() => started.instance.getState())
    .toMatchObject({ page: 'theme', pageName: 'Theme' });
});

it('shows the page that opened while it was out of the page', async () => {
  const { host, input, shown } = await paged(
    command('theme', 'Theme') + page('theme', command('dark', 'Dark')),
  );
  input.focus();
  await keyboard.press('t');
  expect(input.value).toBe('t');
  const parent = host.parentElement!;
  host.remove();
  host.openPage('theme');
  parent.append(host);
  await settle();
  expect(shown()).toEqual(['dark']);
  expect(input.value).toBe('');

  // What was typed on the page above waits there.
  host.remove();
  host.back();
  parent.append(host);
  await settle();
  expect(shown()).toEqual(['theme']);
  expect(input.value).toBe('t');

  // And with nothing opened meanwhile, the text stays.
  host.remove();
  parent.append(host);
  await settle();
  expect(shown()).toEqual(['theme']);
  expect(input.value).toBe('t');
});

it('gives a screen reader its full second from when a page shows, however long writing it takes', async () => {
  const { host, input } = await paged(
    command('theme', 'Theme') + page('theme', command('dark', 'Dark')),
  );
  input.focus();
  const told = () => input.getAttribute('aria-activedescendant');
  await expect.poll(told, { timeout: 3000 }).toMatch(/theme/);
  let shownAt = 0;
  let toldAt = 0;
  const dark = host.querySelector('[data-key="dark"]')!;
  const watcher = new MutationObserver(() => {
    if (dark.hasAttribute('data-focused')) shownAt ||= performance.now();
    if (told()?.includes('dark')) toldAt ||= performance.now();
  });
  watcher.observe(host, { attributes: true, subtree: true });
  // A slow machine: the first attribute of the new page takes 100 ms.
  const write = vi
    .spyOn(Element.prototype, 'setAttribute')
    .mockImplementationOnce(function (this: Element, name, value) {
      const until = performance.now() + 100;
      while (performance.now() < until);
      write.mockRestore();
      this.setAttribute(name, value);
    });
  await keyboard.press('Enter');
  await expect.poll(() => toldAt, { timeout: 3000 }).toBeGreaterThan(0);
  watcher.disconnect();
  expect(toldAt - shownAt).toBeGreaterThanOrEqual(990);
});
