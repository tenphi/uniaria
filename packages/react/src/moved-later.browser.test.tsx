/**
 * Overlays moved while something is open over or beside them, and ones that
 * come back from React's `Activity` (#622): who is shown, readable and focused.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { Activity, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useDialog } from './dialog';
import { useMenu } from './menu';
import { usePopover } from './popover';
import { useSelect } from './select';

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
const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.querySelector<T>(`#${id}`)!;
const active = () => document.activeElement?.id;
const isShown = (id: string) => $(id).matches(':popover-open, :modal');
const isReadable = (id: string) => !$(id).closest('[aria-hidden="true"]');

interface OverlayProps {
  readonly name: string;
  readonly children?: ReactNode;
}
const field = (name: string) => <input id={`in-${name}`} aria-label={name} />;

function Pop({ name, children }: OverlayProps) {
  const { parts } = usePopover();
  return (
    <>
      <button {...parts.trigger} id={`open-${name}`}>
        {name}
      </button>
      <div {...parts.root} id={name} aria-label={name}>
        {field(name)}
        {children}
      </div>
    </>
  );
}
function Dlg({ name, children }: OverlayProps) {
  const { parts } = useDialog();
  return (
    <>
      <button {...parts.trigger} id={`open-${name}`}>
        {name}
      </button>
      <dialog {...parts.root} id={name} aria-label={name}>
        {field(name)}
        {children}
      </dialog>
    </>
  );
}
function Menu({ name }: OverlayProps) {
  const ui = useMenu({ items: [{ key: 'a', textValue: 'a' }] });
  return (
    <>
      <button {...ui.parts.trigger} id={`open-${name}`}>
        {name}
      </button>
      <div {...ui.parts.root} id={name}>
        <div {...ui.parts.list}>
          <div {...ui.getItemProps('item', 'a')} id={`in-${name}`}>
            a
          </div>
        </div>
      </div>
    </>
  );
}
function Select({ name }: OverlayProps) {
  const ui = useSelect({ items: [{ key: 'a', textValue: 'a' }] });
  return (
    <div {...ui.parts.root}>
      <span {...ui.parts.label}>{name}</span>
      <button {...ui.parts.trigger} id={`open-${name}`}>
        {name}
      </button>
      <div {...ui.parts.popover} id={name}>
        <div {...ui.parts.list}>
          <div {...ui.getItemProps('option', 'a')} id={`in-${name}`}>
            a
          </div>
        </div>
      </div>
    </div>
  );
}

let sort!: (keys: readonly string[]) => void;
function List({
  rows,
}: {
  readonly rows: Readonly<Record<string, ReactNode>>;
}) {
  const [order, setOrder] = useState<readonly string[]>(Object.keys(rows));
  sort = (keys) => flushSync(() => setOrder(keys));
  return (
    <ul>
      {order.map((key) => (
        <li key={key} id={`row-${key}`}>
          {rows[key]}
        </li>
      ))}
    </ul>
  );
}

async function show(node: ReactNode) {
  flushSync(() => root.render(node));
  await pause();
}
async function press(name: string) {
  await pointer.click($(`open-${name}`));
  await pause();
}

describe('a modal popover under a later one that it opened', () => {
  it.each(['sorted', 'moveBefore()'])(
    'leaves that one readable (%s)',
    async (how) => {
      function Opener() {
        // Opened from A, and placed in the page: without its anchor it closes.
        const { parts } = usePopover();
        return (
          <>
            <button {...parts.trigger} id="open-B">
              B
            </button>
            {createPortal(
              <div {...parts.anchor}>
                Anchor
                <div {...parts.root} id="B" aria-label="B">
                  {field('B')}
                </div>
              </div>,
              document.body,
            )}
          </>
        );
      }
      await show(
        <List
          rows={{
            a: (
              <Pop name="A">
                <Opener />
              </Pop>
            ),
            b: 'b',
          }}
        />,
      );
      await press('A');
      await press('B');
      expect([isShown('A'), isShown('B'), isReadable('B')]).toEqual([
        true,
        true,
        true,
      ]);
      if (how === 'sorted') sort(['b', 'a']);
      else {
        const row = $('row-a');
        if (!('moveBefore' in row)) return;
        (
          row.parentElement as unknown as {
            moveBefore(node: Node, child: null): void;
          }
        ).moveBefore(row, null);
      }
      await pause();
      expect([isShown('B'), isReadable('B')]).toEqual([true, true]);
      await keyboard.press('Escape');
      await expect.poll(() => isShown('B')).toBe(false);
      await expect.poll(() => isShown('A')).toBe(true);
      expect(isReadable('A')).toBe(true);
      expect($('row-b').getAttribute('aria-hidden')).toBe('true');
      await keyboard.press('Escape');
      await expect.poll(() => isShown('A')).toBe(false);
      await expect
        .poll(() => document.querySelector('[aria-hidden="true"]'))
        .toBeNull();
    },
  );
});

describe('dialogs beside each other, all moved by a sort', () => {
  it.each(
    ['React', 'the page'].flatMap((by) =>
      ['cab', 'cba', 'bca', 'acb'].map((order) => [by, order] as const),
    ),
  )('the later one keeps the keys (%s, %s)', async (by, order) => {
    function Opened({ name }: OverlayProps) {
      const [isOpen, setOpen] = useState(false);
      const { parts } = useDialog({ isOpen, onOpenChange: setOpen });
      return (
        <>
          <button id={`set-${name}`} onClick={() => setOpen(true)} />
          <dialog {...parts.root} id={name} aria-label={name}>
            {/* What the browser focuses by itself. */}
            <button>First</button>
            {field(name)}
          </dialog>
        </>
      );
    }
    await show(
      <List
        rows={{ a: <Opened name="A" />, b: <Opened name="B" />, c: 'c' }}
      />,
    );
    $('set-A').click();
    await pause();
    $('set-B').click();
    await pause();
    $('in-B').focus();
    await keyboard.press('x');
    const list = $('row-a').parentElement!;
    const before = [...list.children];
    if (by === 'React') sort([...order]);
    else for (const key of order) list.append($(`row-${key}`));
    await pause();
    expect([isShown('B'), active()]).toEqual([true, 'in-B']);
    await keyboard.press('y');
    expect($<HTMLInputElement>('in-B').value).toBe('xy');
    await keyboard.press('Escape');
    await expect.poll(() => isShown('B')).toBe(false);
    await expect.poll(() => isShown('A')).toBe(true);
    // As React left it.
    if (by !== 'React') list.append(...before);
  });
});

let setShown!: (isShown: boolean) => void;
function Page({ children }: { readonly children: ReactNode }) {
  const [isHere, setHere] = useState(true);
  setShown = (next) => flushSync(() => setHere(next));
  return (
    <>
      <button id="tab" onClick={() => setHere(true)}>
        Tab
      </button>
      <Activity mode={isHere ? 'visible' : 'hidden'}>{children}</Activity>
    </>
  );
}

describe('one that comes back from Activity', () => {
  it.each([
    ['popover', Pop],
    ['dialog', Dlg],
    ['menu', Menu],
    ['select', Select],
  ] as const)('a modal %s has focus', async (_name, Overlay) => {
    await show(
      <Page>
        <Overlay name="P" />
      </Page>,
    );
    await press('P');
    expect(isShown('P')).toBe(true);
    setShown(false);
    await pause();
    $('tab').focus();
    await keyboard.press('Enter');
    await pause(150);
    expect(isShown('P')).toBe(true);
    expect(document.activeElement?.closest('#P')).not.toBeNull();
    await keyboard.press('Escape');
    await expect.poll(() => isShown('P')).toBe(false);
  });

  it('a popover that closed meanwhile takes focus as it opens next', async () => {
    let setOpen!: (isOpen: boolean) => void;
    function Late({ isOpen }: { readonly isOpen: boolean }) {
      const { parts } = usePopover({ isOpen });
      return isOpen ? (
        <div {...parts.root} id="P" aria-label="P">
          {field('P')}
        </div>
      ) : null;
    }
    function App() {
      const [isOpen, set] = useState(true);
      setOpen = (next) => flushSync(() => set(next));
      return (
        <Page>
          <Late isOpen={isOpen} />
        </Page>
      );
    }
    await show(<App />);
    $('in-P').focus();
    setShown(false);
    await pause();
    setOpen(false);
    await pause();
    setShown(true);
    await pause();
    $('tab').focus();
    setOpen(true);
    await pause();
    expect(isShown('P')).toBe(true);
    expect(document.activeElement?.closest('#P')).not.toBeNull();
  });
});

it('a popover whose anchor moves leaves focus the page gave a field meanwhile', async () => {
  function App() {
    const [row, setRow] = useState('A');
    const [isOpen, setOpen] = useState(false);
    const own = useRef<HTMLInputElement>(null);
    const { parts } = usePopover({ isOpen, isNonModal: true });
    useLayoutEffect(() => {
      if (isOpen) own.current!.focus();
    }, [isOpen]);
    return (
      <>
        {['A', 'B'].map((name) => (
          <p key={name} {...(row === name ? parts.anchor : {})}>
            <button
              id={`edit-${name}`}
              onClick={() => {
                setRow(name);
                setOpen(true);
              }}
            >
              Edit {name}
            </button>
          </p>
        ))}
        <div {...parts.root} id="P" aria-label="P">
          {field('P')}
        </div>
        <input ref={own} id="own" aria-label="Own" />
      </>
    );
  }
  await show(<App />);
  await pointer.click($('edit-B'));
  await pause();
  expect(active()).toBe('own');
});

it.each([
  ['popover', Pop],
  ['dialog', Dlg],
] as const)(
  'a %s out of the page for exactly one microtask keeps its focus',
  async (_name, Overlay) => {
    await show(<List rows={{ a: <Overlay name="P" />, b: 'b' }} />);
    await press('P');
    $('in-P').focus();
    const row = $('row-a');
    const list = row.parentElement!;
    row.remove();
    await Promise.resolve();
    list.append(row);
    await pause();
    expect([isShown('P'), active()]).toEqual([true, 'in-P']);
    // As React left it.
    list.prepend(row);
    await pause();
  },
);
