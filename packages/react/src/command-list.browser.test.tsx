/**
 * CommandList in React: hydrated over what the server wrote, a text its
 * owner stores late, and a router's handler on a link.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';

import { useCommandList } from './command-list';
import type { CommandListHandle } from './command-list';
import { countStarts, hydrated } from './hydration.fixture';

const ITEMS = [
  { key: 'new', textValue: 'New file', shortcut: 'mod+n' },
  { key: 'billing', textValue: 'Billing' },
  { key: 'docs', textValue: 'Docs', href: '#docs' },
];

let root: Root | undefined;

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

type Props = Parameters<typeof useCommandList>[0];

function List(
  props: Partial<Props> & {
    onLink?: (event: React.MouseEvent) => void;
    onRender?: (handle: CommandListHandle) => void;
  },
) {
  const { onLink, onRender, ...rest } = props;
  const list = useCommandList({ items: ITEMS, ...rest });
  onRender?.(list);
  return (
    <div {...list.parts.root}>
      <label {...list.parts.label}>Search commands</label>
      <input {...list.parts.input} type="search" />
      <div {...list.parts.list}>
        {ITEMS.map(({ key, textValue, href }) =>
          href ? (
            <a key={key} {...list.getItemProps('item', key)} onClick={onLink}>
              {textValue}
            </a>
          ) : (
            <div key={key} {...list.getItemProps('item', key)}>
              {textValue}
            </div>
          ),
        )}
      </div>
    </div>
  );
}

const input = () => document.querySelector('input')!;
const item = (text: string) =>
  [...document.querySelectorAll<HTMLElement>('[role=menuitem]')].find(
    (each) => each.textContent === text,
  )!;
const shown = () =>
  [...document.querySelectorAll<HTMLElement>('[role=menuitem]')]
    .filter((each) => !each.hidden)
    .map((each) => each.textContent);
const highlighted = () =>
  document.querySelector('[data-focused]')?.textContent ?? null;

function server(app: React.ReactElement) {
  const container = document.createElement('div');
  container.innerHTML = renderToString(app);
  document.body.append(container);
  return container;
}

function render(app: React.ReactElement) {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  flushSync(() => root!.render(app));
}

it('hydrates over a filtered list with nothing highlighted, without a warning', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const app = countStarts(
    <StrictMode>
      <List defaultInputValue="bil" />
    </StrictMode>,
  );
  const container = server(app);
  expect(shown()).toEqual(['Billing']);
  expect(highlighted()).toBe(null);
  expect(input().hasAttribute('aria-activedescendant')).toBe(false);
  root = hydrateRoot(container, app);
  await hydrated(app);
  expect(shown()).toEqual(['Billing']);
  expect(error).not.toHaveBeenCalled();
  input().focus();
  await expect.poll(highlighted).toBe('Billing');
});

it('highlights the first command of a field that had focus before the page hydrated', async () => {
  const container = server(<List />);
  input().focus();
  root = hydrateRoot(container, <List />);
  await expect.poll(highlighted).toBe('New file');
  await expect
    .poll(() => input().getAttribute('aria-activedescendant'), {
      timeout: 2500,
    })
    .toBe(item('New file').id);
});

it('takes text typed before the page hydrates', async () => {
  const onInputChange = vi.fn();
  const app = <List onInputChange={onInputChange} />;
  const container = server(app);
  input().focus();
  input().value = 'bil';
  root = hydrateRoot(container, app);
  await expect.poll(shown).toEqual(['Billing']);
  expect(input().value).toBe('bil');
  expect(highlighted()).toBe('Billing');
});

it('keeps every letter while its owner stores each text late, and runs the best match meanwhile', async () => {
  const stored: string[] = [];
  const ran: string[] = [];
  function Late() {
    const [text, setText] = useState('');
    return (
      <List
        inputValue={text}
        onInputChange={(next) => {
          setTimeout(() => {
            stored.push(next);
            setText(next);
          }, 300);
        }}
        onAction={(key) => void ran.push(key)}
      />
    );
  }
  render(<Late />);
  input().focus();
  const seen = new Set<string>();
  const timer = setInterval(() => seen.add(input().value));
  for (const letter of 'bil') await keyboard.press(letter);
  await keyboard.press('Enter');
  expect(ran).toEqual(['billing']);
  await expect.poll(() => stored).toEqual(['b', 'bi', 'bil']);
  clearInterval(timer);
  // Never a text from before, even for a moment.
  const order = ['', 'b', 'bi', 'bil'];
  const at = [...seen].map((text) => order.indexOf(text));
  expect(at).toEqual([...at].sort());
  expect(input().value).toBe('bil');
  expect(highlighted()).toBe('Billing');
});

it("lets a router's click handler take a link that Enter opens", async () => {
  const clicked: boolean[] = [];
  render(
    <List
      onLink={(event) => {
        event.preventDefault();
        clicked.push(event.metaKey || event.ctrlKey);
      }}
    />,
  );
  const { hash } = window.location;
  input().focus();
  await keyboard.press('ArrowUp');
  expect(highlighted()).toBe('Docs');
  await keyboard.press('Enter');
  expect(clicked).toEqual([false]);
  expect(window.location.hash).toBe(hash);
});

it('tells nothing after it unmounts', async () => {
  let handle!: CommandListHandle;
  render(<List onRender={(next) => (handle = next)} />);
  input().focus();
  await expect.poll(highlighted).toBe('New file');
  let changes = 0;
  flushSync(() => root!.render(null));
  const stop = handle.instance.subscribe(() => changes++);
  await new Promise((resolve) => setTimeout(resolve, 1200));
  stop();
  expect(changes).toBe(0);
});
