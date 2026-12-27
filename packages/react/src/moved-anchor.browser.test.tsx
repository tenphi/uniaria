/**
 * One overlay for several rows, whose anchor or trigger moves to the row that
 * opens it, in the same render (#621). After a commit React gives focus back
 * to the element that had it before, and so takes it out of what opened
 * during the commit.
 */

import { pointer, keyboard, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useState } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useMenu } from './menu';
import { usePopover } from './popover';

let root: Root;
let container: HTMLElement;
const told: string[] = [];

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  told.length = 0;
});

afterEach(async () => {
  await releaseInput();
  root.unmount();
  document.body.replaceChildren();
});

const NAMES = ['A', 'B'];
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function Shared({ isNonModal }: { readonly isNonModal: boolean }) {
  const [row, setRow] = useState('A');
  const [isOpen, setOpen] = useState(false);
  const { parts } = usePopover({
    isOpen,
    isNonModal,
    onOpenChange: (next, { reason }) => {
      told.push(`${next} ${reason}`);
      setOpen(next);
    },
  });
  return (
    <>
      {NAMES.map((name) => (
        <p key={name}>
          <span {...(row === name ? parts.anchor : {})}>{name}</span>
          <button
            id={name}
            onClick={() => {
              setRow(name);
              setOpen(true);
            }}
          >
            Edit {name}
          </button>
        </p>
      ))}
      <div {...parts.root} id="popup" aria-label="Edit">
        <input aria-label="Name" />
      </div>
    </>
  );
}

/** The trigger part moves too. */
function Triggers() {
  const [row, setRow] = useState('A');
  const [isOpen, setOpen] = useState(false);
  const { parts } = usePopover({
    isOpen,
    isNonModal: true,
    onOpenChange: (next, { reason }) => {
      told.push(`${next} ${reason}`);
      setOpen(next);
    },
  });
  return (
    <>
      {NAMES.map((name) => (
        <button
          key={name}
          {...(row === name ? parts.trigger : {})}
          id={name}
          onClick={() => {
            setRow(name);
            setOpen(true);
          }}
        >
          Edit {name}
        </button>
      ))}
      <div {...parts.root} id="popup" aria-label="Edit">
        <input aria-label="Name" />
      </div>
    </>
  );
}

function Context({ isNonModal: _ }: { readonly isNonModal: boolean }) {
  const [row, setRow] = useState('A');
  const [isOpen, setOpen] = useState(false);
  const { parts, getItemProps } = useMenu({
    items: [{ key: 'x', textValue: 'x' }],
    isOpen,
    onOpenChange: (next, { reason }) => {
      told.push(`${next} ${reason}`);
      setOpen(next);
    },
  });
  return (
    <>
      {NAMES.map((name) => (
        <p key={name} {...(row === name ? parts.target : {})}>
          <button
            id={name}
            onClick={() => {
              setRow(name);
              setOpen(true);
            }}
          >
            Actions {name}
          </button>
        </p>
      ))}
      <div {...parts.root} id="popup">
        <div {...parts.list} aria-label="Actions">
          <div {...getItemProps('item', 'x')}>x</div>
        </div>
      </div>
    </>
  );
}

describe.each([
  ['', (node: ReactNode) => node],
  [' in StrictMode', (node: ReactNode) => <StrictMode>{node}</StrictMode>],
] as const)('opened as its place moves in the same render%s', (_mode, wrap) => {
  it.each([
    ['a non-modal popover', Shared, true],
    ['a modal popover', Shared, false],
    ['a non-modal popover whose trigger moves', Triggers, true],
    ['a menu', Context, false],
  ] as const)(
    '%s stays open and has focus',
    async (_name, Page, isNonModal) => {
      root.render(wrap(<Page isNonModal={isNonModal} />));
      await expect.poll(() => container.querySelector('#B')).not.toBeNull();
      const isInside = () =>
        container.querySelector('#popup')!.contains(document.activeElement);
      for (const name of ['B', 'A', 'A', 'B']) {
        told.length = 0;
        await pointer.click(container.querySelector(`#${name}`)!);
        await expect.poll(isInside).toBe(true);
        await pause(100);
        expect(told).toEqual([]);
        expect(isInside()).toBe(true);
        await keyboard.press('Escape');
        await expect.poll(isInside).toBe(false);
        await pause(50);
      }
    },
  );
});
