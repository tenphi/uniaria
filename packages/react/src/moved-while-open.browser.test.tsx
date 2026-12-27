/**
 * An overlay in a list row that is sorted while it is open (#622), in React:
 * it stays open, and what the person is using isn't disturbed. A move takes
 * focus from nowhere, and nothing that was opened later ends up under it.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useDialog } from './dialog';
import { useMenu, useMenuState } from './menu';
import { usePopover } from './popover';
import { useSelect, useSelectState } from './select';

let root: Root;
let container: HTMLElement;
let told: string[] = [];
let native: string[] = [];

beforeEach(() => {
  told = [];
  native = [];
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await releaseInput();
  root.unmount();
  document.body.replaceChildren();
});

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const $ = <T extends HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const active = () => document.activeElement?.id;
const isShown = (selector: string) =>
  $(selector).matches(':popover-open, :modal');

interface KindProps {
  readonly name: string;
  readonly children?: ReactNode;
  readonly isNonModal?: boolean;
  readonly isDismissable?: boolean;
  readonly onSubmitted?: () => void;
}

function Pop({ name, children, isNonModal, isDismissable }: KindProps) {
  const { parts } = usePopover({
    isNonModal,
    isDismissable,
    onOpenChange: (next, { reason }) => {
      told.push(`${name} ${next} ${reason}`);
    },
  });
  return (
    <>
      <button {...parts.trigger} id={`open-${name}`}>
        {name}
      </button>
      <div
        {...parts.root}
        id={name}
        aria-label={name}
        style={{ padding: 30, inset: 'auto', left: 0, top: 200, margin: 0 }}
      >
        <button id={`in-${name}`}>In</button>
        {children}
      </div>
    </>
  );
}

function Dlg({ name, children, onSubmitted }: KindProps) {
  const { parts } = useDialog({
    onOpenChange: (next, { reason }) => {
      told.push(`${name} ${next} ${reason}`);
    },
    onDismiss: onSubmitted,
  });
  return (
    <>
      <button {...parts.trigger} id={`open-${name}`}>
        {name}
      </button>
      <dialog
        {...parts.root}
        id={name}
        aria-label={name}
        style={{ left: 0, top: 200, margin: 0 }}
        onClose={({ currentTarget }) =>
          native.push(`close "${currentTarget.returnValue}"`)
        }
      >
        <button id={`in-${name}`}>In</button>
        {children}
      </dialog>
    </>
  );
}

let sort!: () => void;
/** A list whose first row holds `row`, and goes last as it is sorted. */
function Page({
  row,
  beside,
}: {
  readonly row: ReactNode;
  readonly beside?: ReactNode;
}) {
  const [order, setOrder] = useState(['a', 'b']);
  sort = () => setOrder(([first, last]) => [last!, first!]);
  // React moves the row that comes first last, so the other one stays.
  return (
    <>
      {beside}
      <ul>
        {order.map((key) => (
          <li key={key}>{key === 'a' ? row : key}</li>
        ))}
      </ul>
    </>
  );
}

async function mount(node: ReactNode) {
  root.render(node);
  await expect.poll(() => container.querySelector('ul')).not.toBeNull();
  await pause(50);
}
async function open(name: string) {
  await pointer.click($(`#open-${name}`));
  await expect.poll(() => isShown(`#${name}`)).toBe(true);
  await pause(60);
}
/** Sorts until the row of the overlay was the one React moved. */
async function move(selector: string) {
  const row = $(selector).closest('li')!;
  let isMoved = false;
  const observer = new MutationObserver((records) => {
    isMoved ||= records.some(({ addedNodes }) => [...addedNodes].includes(row));
  });
  observer.observe(row.parentElement!, { childList: true });
  for (let time = 0; time < 2 && !isMoved; time++) {
    sort();
    await pause(50);
  }
  observer.disconnect();
  expect(isMoved).toBe(true);
}

describe('focus stays where it is', () => {
  it('in the field a person types in', async () => {
    await mount(
      <Page
        beside={<input id="filter" />}
        row={<Pop name="P" isNonModal isDismissable={false} />}
      />,
    );
    await open('P');
    await pointer.click($('#filter'));
    await keyboard.press('a');
    await move('#P');
    await keyboard.press('b');
    expect([active(), $<HTMLInputElement>('#filter').value]).toEqual([
      'filter',
      'ab',
    ]);
    expect(isShown('#P')).toBe(true);
  });

  it('beside a popover with an autofocus field, which the browser would focus', async () => {
    await mount(
      <Page
        beside={<input id="filter" />}
        row={<Pop name="P" isNonModal isDismissable={false} />}
      />,
    );
    // Before it opens: WebKit focuses the first such element that is put in the
    // page, at its next frame, whatever has focus. Opening uses that up.
    $('#in-P').setAttribute('autofocus', '');
    await open('P');
    await pointer.click($('#filter'));
    const seen: string[] = [];
    $('#filter').addEventListener('blur', () => seen.push('blur'));
    await move('#P');
    expect([active(), seen, $('#P').inert]).toEqual(['filter', [], false]);
  });

  it('on its own trigger', async () => {
    await mount(<Page row={<Pop name="P" isNonModal />} />);
    await open('P');
    $('#open-P').focus();
    await pause(30);
    await move('#P');
    // The trigger is in the row: React gives it its focus back.
    expect(active()).toBe('open-P');
    expect(isShown('#P')).toBe(true);
  });

  it('in another open popover, which stays open', async () => {
    await mount(
      <Page
        beside={<Pop name="Q" isNonModal />}
        row={<Pop name="P" isNonModal isDismissable={false} />}
      />,
    );
    await open('P');
    await open('Q');
    told = [];
    await move('#P');
    expect([active(), told]).toEqual(['Q', []]);
  });

  it.each([
    ['dialog', Dlg],
    ['popover', Pop],
  ] as const)(
    'typing goes on in the same field of a moved %s',
    async (_name, Kind) => {
      await mount(
        <Page
          row={
            <Kind name="P">
              <input id="one" data-autofocus="" />
              <input id="two" />
            </Kind>
          }
        />,
      );
      await open('P');
      await pointer.click($('#two'));
      await keyboard.press('a');
      await move('#P');
      await keyboard.press('b');
      expect([
        $<HTMLInputElement>('#one').value,
        $<HTMLInputElement>('#two').value,
      ]).toEqual(['', 'ab']);
    },
  );
});

describe('what was opened later stays over it', () => {
  it('a dialog opened from a moved one: Escape closes it, then the other', async () => {
    await mount(
      <Page
        beside={<Dlg name="D" />}
        row={
          <Dlg name="P">
            <button id="more" onClick={() => $('#open-D').click()}>
              More
            </button>
          </Dlg>
        }
      />,
    );
    await open('P');
    await pointer.click($('#more'));
    await expect.poll(active).toBe('D');
    await move('#P');
    expect(active()).toBe('D');
    await pointer.click($('#in-D'));
    expect(active()).toBe('in-D');
    expect(isShown('#D')).toBe(true);
    await keyboard.press('Escape');
    await expect.poll(() => isShown('#D')).toBe(false);
    // The moved one is modal again, and has its focus back.
    expect(isShown('#P')).toBe(true);
    await expect
      .poll(() => $('#P').contains(document.activeElement))
      .toBe(true);
    await keyboard.press('Escape');
    await expect.poll(() => isShown('#P')).toBe(false);
  });

  it.each([
    ['dialog', Dlg],
    ['popover', Pop],
  ] as const)('a %s over a moved popover', async (_name, Kind) => {
    await mount(
      <Page
        beside={<Kind name="Q" />}
        row={<Pop name="P" isNonModal isDismissable={false} />}
      />,
    );
    // Both in one place, whatever placed them.
    const style = document.createElement('style');
    style.textContent =
      '#P, #Q { inset: 200px auto auto 0 !important; margin: 0 !important; translate: none !important; }';
    document.body.append(style);
    await open('P');
    await open('Q');
    await move('#P');
    const { x, y } = $('#in-Q').getBoundingClientRect();
    expect($('#Q').contains(document.elementFromPoint(x + 2, y + 2))).toBe(
      true,
    );
    await keyboard.press('Escape');
    await expect.poll(() => isShown('#Q')).toBe(false);
    expect(isShown('#P')).toBe(true);
  });
});

describe('a dialog that is moved', () => {
  it('fires no native close event', async () => {
    await mount(<Page row={<Dlg name="P" />} />);
    await open('P');
    const seen: (string | undefined)[] = [];
    document.addEventListener('focusin', () => seen.push(active()));
    await move('#P');
    await pause(50);
    expect(native).toEqual([]);
    expect(seen).not.toContain('open-P');
    expect(isShown('#P')).toBe(true);
  });

  it.each([0, 150])(
    'as its form closes it keeps the return value (exit: %i ms)',
    async (exit) => {
      await mount(
        <Page
          row={
            <Dlg name="P" onSubmitted={() => sort()}>
              <style>{`#P { transition: opacity ${exit}ms } #P[data-exiting] { opacity: 0 }`}</style>
              <form method="dialog">
                <button id="yes" value="yes">
                  Yes
                </button>
              </form>
            </Dlg>
          }
        />,
      );
      for (let time = 0; time < 2; time++) {
        await open('P');
        await pointer.click($('#yes'));
        await expect.poll(() => isShown('#P')).toBe(false);
        await pause(exit + 100);
      }
      expect(native).toEqual(['close "yes"', 'close "yes"']);
    },
  );
});

function Shared({ exit }: { readonly exit: number }) {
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
      <style>{`#popup { transition: opacity ${exit}ms } #popup[data-exiting] { opacity: 0 }`}</style>
      {['A', 'B'].map((name) => (
        <p key={name} style={{ display: 'inline-block', marginInlineEnd: 150 }}>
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
      <ul />
    </>
  );
}

it.each([0, 120])(
  'one popover for two rows goes from one to the other while its exit plays (%i ms, #621)',
  async (exit) => {
    await mount(<Shared exit={exit} />);
    await pointer.click($('#A'));
    await expect.poll(active).toBe('popup');
    await pause(300);
    told = [];
    await pointer.down($('#B'));
    await pause(60);
    await pointer.up();
    await pause(400);
    expect(told.filter((each) => each.startsWith('false'))).toHaveLength(1);
    expect(isShown('#popup')).toBe(true);
    expect(active()).toBe('popup');
  },
);

const ITEMS = [
  { key: 'a', textValue: 'A' },
  { key: 'b', textValue: 'B' },
];

function LateMenu() {
  const ui = useMenu({ items: ITEMS });
  const isRendered = useMenuState(ui, (state) => state.isOpen);
  return (
    <>
      <button {...ui.parts.trigger} id="trigger">
        Menu
      </button>
      <div {...ui.parts.root} id="popup">
        {isRendered && (
          <div {...ui.parts.list} aria-label="Menu">
            {ITEMS.map(({ key }) => (
              <div key={key} {...ui.getItemProps('item', key)}>
                {key}
              </div>
            ))}
          </div>
        )}
      </div>
      <ul />
    </>
  );
}

function LateSelect() {
  const ui = useSelect({ items: ITEMS });
  const isRendered = useSelectState(ui, (state) => state.isOpen);
  return (
    <div {...ui.parts.root}>
      <span {...ui.parts.label}>Letter</span>
      <button {...ui.parts.trigger} id="trigger">
        <span {...ui.parts.value} />
      </button>
      <div {...ui.parts.popover} id="popup">
        {isRendered && (
          <div {...ui.parts.list}>
            {ITEMS.map(({ key }) => (
              <div key={key} {...ui.getItemProps('option', key)}>
                {key}
              </div>
            ))}
          </div>
        )}
      </div>
      <ul />
    </div>
  );
}

it.each([
  ['menu', LateMenu],
  ['select', LateSelect],
] as const)(
  'a %s whose list is rendered only while it is open takes the keys',
  async (_name, Late) => {
    await mount(<Late />);
    for (const press of [
      () => pointer.click($('#trigger')),
      async () => {
        $('#trigger').focus();
        await keyboard.press('ArrowDown');
      },
    ]) {
      await press();
      await expect
        .poll(() => $('#popup').contains(document.activeElement))
        .toBe(true);
      await pause(80);
      expect($('#popup').contains(document.activeElement)).toBe(true);
      await keyboard.press('Escape');
      await expect.poll(active).toBe('trigger');
      await expect.poll(() => isShown('#popup')).toBe(false);
      await pause(60);
    }
  },
);

it('a popover moved into a shadow root is shown there, and moved again', async () => {
  await mount(
    <>
      <Pop name="P" isNonModal />
      <ul />
    </>,
  );
  await open('P');
  const popup = $('#P');
  const { parentNode, nextSibling } = popup;
  const host = document.createElement('div');
  document.body.append(host);
  const shadow = host.attachShadow({ mode: 'open' });
  $('#in-P').focus();
  for (let time = 0; time < 2; time++) {
    shadow.append(popup);
    await pause(50);
    expect(popup.matches(':popover-open')).toBe(true);
    expect(shadow.activeElement?.id).toBe('in-P');
  }
  // Back to where React has it.
  parentNode!.insertBefore(popup, nextSibling);
  await pause(50);
  expect(isShown('#P')).toBe(true);
  expect(active()).toBe('in-P');
});
