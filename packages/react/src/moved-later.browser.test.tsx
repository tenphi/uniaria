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

import { useDatePicker, useDatePickerState } from './date-picker';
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

const FADE = `
  @keyframes fade { to { opacity: 0; } }
  [data-exiting] { animation: fade 200ms; }`;
const topmostAt = (id: string) => {
  const { x, y, width, height } = $(id).getBoundingClientRect();
  return document
    .elementFromPoint(x + width / 2, y + height / 2)
    ?.closest<HTMLElement>('[popover], dialog')?.id;
};

interface OwnProps extends OverlayProps {
  readonly isNonModal?: boolean;
  readonly isDismissable?: boolean;
  /** Another one is another element. */
  readonly round?: number;
}
/** Opened by a button of the page, with no trigger of its own. */
function Own({ name, children, round, ...props }: OwnProps) {
  const [isOpen, setOpen] = useState(false);
  const { parts } = usePopover({ ...props, isOpen, onOpenChange: setOpen });
  return (
    <>
      <button id={`open-${name}`} onClick={() => setOpen(true)}>
        {name}
      </button>
      <div {...parts.root} key={round} id={name} aria-label={name}>
        {field(name)}
        {children}
      </div>
    </>
  );
}
function OwnDialog({ name, children }: OverlayProps) {
  const [isOpen, setOpen] = useState(false);
  const { parts } = useDialog({ isOpen, onOpenChange: setOpen });
  return (
    <>
      <button id={`open-${name}`} onClick={() => setOpen(true)}>
        {name}
      </button>
      <dialog {...parts.root} id={name} aria-label={name}>
        {field(name)}
        {children}
      </dialog>
    </>
  );
}
/** By a script: a modal one lets no press through. */
async function openOwn(name: string) {
  $(`open-${name}`).focus();
  $(`open-${name}`).click();
  await pause();
}
async function awayAndBack() {
  setShown(false);
  await pause();
  setShown(true);
  await pause(120);
}

describe('what comes back from Activity', () => {
  it('a modal popover leaves focus in the later one, and Escape too', async () => {
    await show(
      <Page>
        <Own name="A" isDismissable={false} />
        <Own name="B" isNonModal />
      </Page>,
    );
    await openOwn('A');
    await openOwn('B');
    $('in-B').focus();
    await awayAndBack();
    expect([isShown('B'), active()]).toEqual([true, 'in-B']);
    await keyboard.press('Escape');
    await expect.poll(() => isShown('B')).toBe(false);
    await expect.poll(() => isShown('A')).toBe(true);
  });

  it('a modal popover has focus also when the one inside it closed meanwhile', async () => {
    let close!: () => void;
    function Inner() {
      const [isOpen, setOpen] = useState(false);
      close = () => flushSync(() => setOpen(false));
      const { parts } = usePopover({ isOpen });
      return (
        <>
          <button id="open-B" onClick={() => setOpen(true)} />
          <div {...parts.root} id="B" aria-label="B">
            {field('B')}
          </div>
        </>
      );
    }
    await show(
      <Page>
        <Own name="A">
          <Inner />
        </Own>
      </Page>,
    );
    await openOwn('A');
    await openOwn('B');
    $('in-B').focus();
    setShown(false);
    await pause();
    close();
    $('tab').focus();
    setShown(true);
    await pause(120);
    expect([isShown('A'), isShown('B')]).toEqual([true, false]);
    expect(document.activeElement?.closest('#A')).not.toBeNull();
  });

  it('a dialog in a dialog is over it', async () => {
    await show(
      <Page>
        <OwnDialog name="A">
          <OwnDialog name="B" />
        </OwnDialog>
      </Page>,
    );
    await openOwn('A');
    await openOwn('B');
    $('in-B').focus();
    await awayAndBack();
    expect([isShown('A'), isShown('B'), active()]).toEqual([
      true,
      true,
      'in-B',
    ]);
    expect(topmostAt('B')).toBe('B');
    await keyboard.press('Escape');
    await expect.poll(() => isShown('B')).toBe(false);
    expect(isShown('A')).toBe(true);
  });

  it.each([
    ['popover', Own],
    ['dialog', OwnDialog],
  ] as const)(
    'a %s without a trigger gives focus back to what opened it',
    async (_name, Overlay) => {
      await show(
        <Page>
          <Overlay name="A" />
        </Page>,
      );
      await openOwn('A');
      await awayAndBack();
      await keyboard.press('Escape');
      await expect.poll(() => isShown('A')).toBe(false);
      await expect.poll(active).toBe('open-A');
    },
  );
});

it('an overlay under a later one that gets another element is over it, and has Escape', async () => {
  let swap!: () => void;
  function App() {
    const [round, setRound] = useState(0);
    swap = () => flushSync(() => setRound(1));
    return (
      <>
        <Own name="A" isNonModal round={round} />
        <Own name="B" isNonModal isDismissable={false} />
      </>
    );
  }
  await show(<App />);
  await openOwn('A');
  // Without focus on its button, which would close A.
  $('open-B').click();
  await pause();
  expect([isShown('A'), isShown('B')]).toEqual([true, true]);
  swap();
  await pause();
  // React shows the new element last.
  expect([isShown('A'), isShown('B')]).toEqual([true, true]);
  $('in-A').focus();
  await keyboard.press('Escape');
  await expect.poll(() => isShown('A')).toBe(false);
  expect(isShown('B')).toBe(true);
});

it('one that closed and opens again over the others has Escape', async () => {
  await show(
    <>
      <Own name="A" isNonModal isDismissable={false} />
      <OwnDialog name="D" />
    </>,
  );
  await openOwn('D');
  await keyboard.press('Escape');
  await expect.poll(() => isShown('D')).toBe(false);
  await openOwn('A');
  // The dialog opened first, and is the last one now.
  await openOwn('D');
  expect([isShown('A'), isShown('D')]).toEqual([true, true]);
  await keyboard.press('Escape');
  await expect.poll(() => isShown('D')).toBe(false);
});

it.each([
  ['popover', Own],
  ['dialog', OwnDialog],
] as const)(
  'a modal %s that waits under a later popover leaves the page usable',
  async (_name, Overlay) => {
    await show(
      <>
        <button id="page">Page</button>
        <List
          rows={{
            a: <Overlay name="A" />,
            b: 'b',
          }}
        />
        <Own name="B" isNonModal isDismissable={false} />
      </>,
    );
    // Later, though the page of a dialog is inert: opened by the app.
    await openOwn('A');
    $('open-B').click();
    await pause();
    sort(['b', 'a']);
    await pause();
    expect([isShown('A'), isShown('B')]).toEqual([false, true]);
    let presses = 0;
    $('page').addEventListener('click', () => presses++);
    expect(isReadable('page')).toBe(true);
    expect(getComputedStyle(document.documentElement).overflow).not.toBe(
      'hidden',
    );
    await pointer.click($('page'));
    await pause();
    expect(presses).toBe(1);
    expect($('A').hasAttribute('data-open')).toBe(true);
  },
);

it('a DatePicker in a dialog gives focus back to its button, not to the dialog', async () => {
  function Due() {
    const picker = useDatePicker({ today: '2026-12-23' });
    const { parts, getItemProps } = picker;
    const isOpen = useDatePickerState(picker, (state) => state.isOpen);
    const days = Array.from({ length: 42 }, (_, place) => String(place));
    return (
      <div {...parts.root}>
        <span {...parts.label}>Due</span>
        <div {...parts.wrapper}>
          <button {...parts.trigger} id="pick">
            Pick
          </button>
        </div>
        <div {...parts.popover} id="days">
          {isOpen && (
            <div {...parts.calendar}>
              <div {...getItemProps('grid', '0')}>
                {days.map((place) => (
                  <div key={place} {...getItemProps('day', place)}>
                    <span {...getItemProps('dayNumber', place)} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }
  await show(
    <>
      <style>{FADE}</style>
      <Dlg name="A">
        <Due />
      </Dlg>
    </>,
  );
  await press('A');
  await pointer.click($('pick'));
  await pause(120);
  expect(document.activeElement?.closest('#days')).not.toBeNull();
  await keyboard.press('Escape');
  await expect.poll(() => isShown('days')).toBe(false);
  await pause(60);
  expect(active()).toBe('pick');
});
