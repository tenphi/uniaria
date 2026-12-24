/**
 * CommandPalette in React: two owners that answer late at once, what a closed
 * palette costs, and the server's HTML.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';

import { useCommandPalette } from './command-palette';
import type { CommandPaletteHandle } from './command-palette';
import { useDialog } from './dialog';

const ITEMS = [
  { key: 'new', textValue: 'New file' },
  { key: 'billing', textValue: 'Billing' },
];

let root: Root | undefined;

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

type Props = Parameters<typeof useCommandPalette>[0];

function Palette(
  props: Partial<Props> & {
    items?: typeof ITEMS;
    onRender?: (handle: CommandPaletteHandle) => void;
  },
) {
  const { onRender, items = ITEMS, ...rest } = props;
  const palette = useCommandPalette({ items, shortcut: 'ctrl+k', ...rest });
  onRender?.(palette);
  return (
    <>
      <button {...palette.parts.trigger}>Search</button>
      <dialog {...palette.parts.root} aria-label="Commands">
        <input {...palette.parts.input} type="search" aria-label="Search" />
        <div {...palette.parts.list} aria-label="Commands">
          {items.map(({ key, textValue }) => (
            <div key={key} {...palette.getItemProps('item', key)}>
              {textValue}
            </div>
          ))}
        </div>
      </dialog>
    </>
  );
}

const input = () => document.querySelector('input')!;
const dialog = () => document.querySelector('dialog')!;

async function toggle() {
  await keyboard.down('Control');
  await keyboard.press('k');
  await keyboard.up('Control');
}

function render(app: React.ReactElement) {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  flushSync(() => root!.render(app));
  // The page needs focus somewhere for keys to reach it.
  container.querySelector('button')!.focus();
}

/** A palette whose owner opens it from a button of its own too, `Tools`. */
function Owned({ isRefusing = false }: { isRefusing?: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <input aria-label="Notes" id="notes" />
      <button id="tools" onClick={() => setIsOpen(true)}>
        Tools
      </button>
      <Palette
        isOpen={isOpen}
        onOpenChange={(next) => {
          if (!next || !isRefusing) setIsOpen(next);
        }}
      />
    </>
  );
}
const byId = (id: string) => document.getElementById(id)!;
const trigger = () => dialog().previousElementSibling as HTMLElement;
const field = () => dialog().querySelector('input')!;

it('forgets its shortcut once closed: opened by its owner, focus goes to the trigger', async () => {
  render(<Owned />);
  byId('notes').focus();
  await toggle();
  await expect.poll(() => document.activeElement).toBe(field());
  await keyboard.press('Escape');
  await expect.poll(() => document.activeElement).toBe(byId('notes'));

  byId('tools').focus();
  await keyboard.press('Enter');
  await expect.poll(() => document.activeElement).toBe(field());
  await keyboard.press('Escape');
  await expect.poll(() => document.activeElement).toBe(trigger());
});

it('forgets a shortcut its owner refused, once focus moved on', async () => {
  render(<Owned isRefusing />);
  byId('notes').focus();
  await toggle();
  expect(dialog().open).toBe(false);

  byId('tools').focus();
  await keyboard.press('Enter');
  await expect.poll(() => document.activeElement).toBe(field());
  await keyboard.press('Escape');
  await expect.poll(() => document.activeElement).toBe(trigger());
});

/** A dialog that fades for a minute as it closes, unless a test ends it. */
function Fading() {
  const other = useDialog();
  return (
    <>
      <style>{`@keyframes fade { to { opacity: 0 } }
        #fading[data-exiting] { animation: fade 60s forwards }`}</style>
      <button {...other.parts.trigger} id="open">
        Rename
      </button>
      <dialog {...other.parts.root} id="fading" aria-label="Rename">
        <input aria-label="Name" id="name" data-autofocus="" />
      </dialog>
    </>
  );
}

it('opens while another dialog still fades, and keeps focus as that one goes', async () => {
  render(
    <>
      <Fading />
      <Palette />
    </>,
  );
  const fading = byId('fading') as HTMLDialogElement;
  const palette = () =>
    document.querySelector<HTMLDialogElement>('[data-uni="command-palette"]')!;
  const search = () => palette().querySelector('input')!;
  byId('open').focus();
  await keyboard.press('Enter');
  await expect.poll(() => document.activeElement).toBe(byId('name'));
  await toggle();
  expect(palette().open).toBe(false);

  await keyboard.press('Escape');
  await toggle();
  await expect.poll(() => document.activeElement).toBe(search());
  expect(fading.open).toBe(true);
  await expect.poll(() => fading.getAnimations().length).toBe(1);
  fading.getAnimations()[0]!.finish();
  await expect.poll(() => fading.open).toBe(false);
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(document.activeElement).toBe(search());
  await keyboard.press('b');
  expect(search().value).toBe('b');

  // Where it came from has closed, so focus goes where that one returns it.
  await keyboard.press('Escape');
  await keyboard.press('Escape');
  await expect.poll(() => palette().open).toBe(false);
  await expect.poll(() => document.activeElement).toBe(byId('open'));
});

const PAGED = [
  {
    key: 'theme',
    textValue: 'Theme',
    pageItems: [{ key: 'dark', textValue: 'Dark' }],
  },
  { key: 'dark', textValue: 'Dark' },
];

it('changes the text only when the page does, with owners of both that answer 300 ms late', async () => {
  const asked: unknown[] = [];
  function Late() {
    const [text, setText] = useState('');
    const [page, setPage] = useState<string | null>(null);
    return (
      <Palette
        items={PAGED.slice(0, 1)}
        defaultOpen
        inputValue={text}
        onInputChange={(next) => {
          asked.push(next);
          setTimeout(() => setText(next), 300);
        }}
        page={page}
        onPageChange={(next) => {
          asked.push(next);
          setTimeout(() => setPage(next), 300);
        }}
      />
    );
  }
  render(<Late />);
  const isOnPage = () => dialog().hasAttribute('data-page');
  await expect.poll(() => document.activeElement).toBe(input());
  await keyboard.press('t');
  await keyboard.press('Enter');
  expect([isOnPage(), input().value]).toEqual([false, 't']);
  await expect.poll(isOnPage).toBe(true);
  expect(input().value).toBe('');
  await keyboard.press('d');
  // Late answers for texts from before change nothing the person typed.
  await new Promise((resolve) => setTimeout(resolve, 700));
  expect([isOnPage(), input().value]).toEqual([true, 'd']);
  await keyboard.press('Escape');
  await expect.poll(() => input().value).toBe('');
  await keyboard.press('Backspace');
  await expect.poll(isOnPage).toBe(false);
  expect(input().value).toBe('t');
  await new Promise((resolve) => setTimeout(resolve, 700));
  expect(input().value).toBe('t');
  expect(asked).toEqual(['t', 'theme', '', 'd', '', null, 't']);
});

it('warns once of a key that two pages share', async () => {
  const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  render(<Palette items={PAGED} defaultOpen />);
  await expect.poll(() => document.activeElement).toBe(input());
  expect(warned).toHaveBeenCalledTimes(1);
  expect(warned.mock.calls[0]![0]).toContain('"dark"');
});

it('starts over with a text and an open state whose owners answer 300 ms late', async () => {
  const asked: unknown[] = [];
  function Late() {
    const [text, setText] = useState('');
    const [isOpen, setIsOpen] = useState(false);
    return (
      <Palette
        inputValue={text}
        onInputChange={(next) => {
          asked.push(next);
          setTimeout(() => setText(next), 300);
        }}
        isOpen={isOpen}
        onOpenChange={(next) => {
          asked.push(next);
          setTimeout(() => setIsOpen(next), 300);
        }}
      />
    );
  }
  render(<Late />);
  await toggle();
  await expect.poll(() => document.activeElement).toBe(input());
  await keyboard.press('b');
  await keyboard.press('Enter');
  await expect.poll(() => dialog().open).toBe(false);
  expect(asked).toEqual([true, 'b', false, '']);
  await toggle();
  await expect.poll(() => document.activeElement).toBe(input());
  await keyboard.press('n');
  await new Promise((resolve) => setTimeout(resolve, 700));
  expect(input().value).toBe('n');
  expect(asked).toEqual([true, 'b', false, '', true, 'n']);
});

it('changes nothing while it is closed and the page is used', async () => {
  let handle!: CommandPaletteHandle;
  const items = Array.from({ length: 500 }, (_, index) => ({
    key: `command-${index}`,
    textValue: `Command ${index}`,
  }));
  render(
    <>
      <Palette items={items} onRender={(next) => (handle = next)} />
      <input id="page" aria-label="Page" />
    </>,
  );
  const page = document.querySelector<HTMLInputElement>('#page')!;
  page.focus();
  // The mouse rests where the trigger appears, and the browser may report
  // that hover late: a change, but not one of a page in use.
  await pointer.move(page);
  await new Promise((resolve) => setTimeout(resolve, 50));
  let changes = 0;
  const stop = handle.instance.subscribe(() => changes++);
  for (const key of ['a', 'ArrowDown', 'Enter', 'Escape']) {
    await keyboard.press(key);
  }
  await new Promise((resolve) => setTimeout(resolve, 1200));
  stop();
  expect(changes).toBe(0);
  expect(page.value).toBe('a');
});

it('hydrates closed, and opens once it is hydrated with defaultOpen', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const app = (
    <StrictMode>
      <Palette defaultOpen />
    </StrictMode>
  );
  const container = document.createElement('div');
  container.innerHTML = renderToString(app);
  document.body.append(container);
  expect(dialog().open).toBe(false);
  root = hydrateRoot(container, app);
  await expect.poll(() => document.activeElement).toBe(input());
  expect(error).not.toHaveBeenCalled();
});

it('lets go of its shortcut as it unmounts', async () => {
  const onOpenChange = vi.fn();
  render(<Palette onOpenChange={onOpenChange} />);
  await toggle();
  expect(onOpenChange).toHaveBeenCalledTimes(1);
  flushSync(() => root!.render(null));
  await toggle();
  expect(onOpenChange).toHaveBeenCalledTimes(1);
});
