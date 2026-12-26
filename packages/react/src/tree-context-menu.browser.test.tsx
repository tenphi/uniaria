/**
 * A context menu on a tree's rows in React, as the Tree page shows it
 * (Context menus on rows): the menu's target around the tree, and the row
 * read from `details.event` in `onOpenChange`. Neither opening the menu nor
 * asking it on another row renders the component again.
 */

import { pointer, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useRef } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { useMenu } from './menu';
import { useTree } from './tree';

interface File {
  key: string;
  textValue: string;
  items?: File[];
}

const files: File[] = [
  {
    key: 'src',
    textValue: 'src',
    items: [{ key: 'index', textValue: 'index.ts' }],
  },
  { key: 'readme', textValue: 'README.md' },
];

const flatten = (list: readonly File[]): File[] =>
  list.flatMap((file) => [file, ...flatten(file.items ?? [])]);
const rows = flatten(files);

const fileActions = [
  { key: 'rename', textValue: 'Rename' },
  { key: 'delete', textValue: 'Delete' },
];

let root: Root | undefined;
let container: HTMLElement | undefined;
let renders = 0;

function render(node: ReactNode): void {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  flushSync(() => root!.render(<StrictMode>{node}</StrictMode>));
}

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  container?.remove();
  container = undefined;
  renders = 0;
});

function Files(props: { onFileAction(action: string, file: string): void }) {
  renders += 1;
  const tree = useTree({ items: files, defaultExpandedKeys: ['src'] });
  // The row the menu was asked on, for its action.
  const asked = useRef<string | null>(null);
  const menu = useMenu({
    items: fileActions,
    onOpenChange: (isOpen, details) => {
      if (!isOpen) return;
      const target = details.event?.target as Element | undefined;
      const row = target?.closest<HTMLElement>('[role="treeitem"]');
      asked.current = row?.dataset.key ?? null;
      // Outside every row, no menu.
      if (!asked.current) details.cancel();
    },
    onAction: (action) => props.onFileAction(action, asked.current!),
  });
  return (
    <>
      <div {...menu.parts.target}>
        <h3 id="title">Files</h3>
        <div {...tree.parts.root} aria-label="Files">
          {rows.map((file) => (
            <div
              key={file.key}
              data-key={file.key}
              {...tree.getItemProps('item', file.key)}
            >
              <span {...tree.getItemProps('itemLabel', file.key)}>
                {file.textValue}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div {...menu.parts.root}>
        <div {...menu.parts.list} aria-label="File actions">
          {fileActions.map((item) => (
            <div key={item.key} {...menu.getItemProps('item', item.key)}>
              {item.textValue}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

const row = (key: string) =>
  document.querySelector<HTMLElement>(`[role="treeitem"][data-key="${key}"]`)!;

const menuItem = (key: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
    (item) => item.textContent === key,
  )!;

const isMenuOpen = () =>
  document
    .querySelector('[role="menu"]')
    ?.closest('[data-uni="menu"]')
    ?.hasAttribute('data-open') ?? false;

describe('a context menu on the rows of a React tree', () => {
  it('runs an action on the row it was asked on, without rendering again', async () => {
    const actions: string[] = [];
    render(
      <Files
        onFileAction={(action, file) => actions.push(`${action} ${file}`)}
      />,
    );
    const before = renders;
    await pointer.click(row('index'), { button: 'right' });
    await expect.poll(isMenuOpen).toBe(true);
    await expect.poll(() => document.activeElement).toBe(menuItem('Rename'));
    await pointer.click(menuItem('Delete'));
    // Hidden too, so it doesn't lie over the next row.
    await expect.poll(() => document.querySelector(':popover-open')).toBe(null);
    expect(isMenuOpen()).toBe(false);
    await pointer.click(row('readme'), { button: 'right' });
    await expect.poll(isMenuOpen).toBe(true);
    await pointer.click(menuItem('Rename'));
    await expect.poll(isMenuOpen).toBe(false);
    expect(actions).toEqual(['delete index', 'rename readme']);
    expect(renders).toBe(before);
  });

  it('stays shut where no row is', async () => {
    const actions: string[] = [];
    render(<Files onFileAction={(action) => actions.push(action)} />);
    await pointer.click(document.querySelector('#title')!, { button: 'right' });
    expect(isMenuOpen()).toBe(false);
    expect(actions).toEqual([]);
  });
});
