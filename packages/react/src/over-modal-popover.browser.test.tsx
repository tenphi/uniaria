/**
 * What an app opens by code over a modal popover, from elsewhere in the page:
 * it is on top and has focus, so a screen reader must find it (#745).
 */

import type { PopoverProps } from '@uniaria/core/popover';
import { keyboard, releaseInput } from '@uniaria/testing/browser';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useCombobox } from './combobox';
import { useCommandPalette } from './command-palette';
import { useDatePicker } from './date-picker';
import { useDialog } from './dialog';
import { useDrawer } from './drawer';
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
const isShown = (id: string) => $(id).matches(':popover-open, :modal');
const isReadable = (id: string) => !$(id).closest('[aria-hidden="true"]');
const hasFocus = (id: string) => $(id).contains(document.activeElement);

interface OverlayProps {
  readonly name: string;
  readonly children?: ReactNode;
}
const ITEMS = [{ key: 'a', textValue: 'a' }];

function Pop({
  name,
  children,
  ...props
}: OverlayProps & Pick<PopoverProps, 'isNonModal' | 'isDismissable'>) {
  const { parts } = usePopover(props);
  return (
    <>
      <button {...parts.trigger} id={`open-${name}`} />
      <div {...parts.root} id={name} aria-label={name}>
        <input aria-label={name} />
        {children}
      </div>
    </>
  );
}
const Tip = ({ name }: OverlayProps) => <Pop name={name} isNonModal />;
function Dlg({ name }: OverlayProps) {
  const { parts } = useDialog();
  return (
    <>
      <button {...parts.trigger} id={`open-${name}`} />
      <dialog {...parts.root} id={name} aria-label={name}>
        <input aria-label={name} />
      </dialog>
    </>
  );
}
function Sheet({ name }: OverlayProps) {
  const { parts } = useDrawer();
  return (
    <>
      <button {...parts.trigger} id={`open-${name}`} />
      <dialog {...parts.root} id={name} aria-label={name}>
        <input aria-label={name} />
      </dialog>
    </>
  );
}
function Palette({ name }: OverlayProps) {
  const { parts, getItemProps } = useCommandPalette({ items: ITEMS });
  return (
    <>
      <button {...parts.trigger} id={`open-${name}`} />
      <dialog {...parts.root} id={name} aria-label={name}>
        <input {...parts.input} type="search" aria-label={name} />
        <div {...parts.list} aria-label={name}>
          <div {...getItemProps('item', 'a')}>a</div>
        </div>
      </dialog>
    </>
  );
}
function Menu({ name }: OverlayProps) {
  const { parts, getItemProps } = useMenu({ items: ITEMS });
  return (
    <>
      <button {...parts.trigger} id={`open-${name}`} />
      <div {...parts.root} id={name}>
        <div {...parts.list}>
          <div {...getItemProps('item', 'a')}>a</div>
        </div>
      </div>
    </>
  );
}
function Select({ name }: OverlayProps) {
  const { parts, getItemProps } = useSelect({ items: ITEMS });
  return (
    <div {...parts.root}>
      <span {...parts.label}>{name}</span>
      <button {...parts.trigger} id={`open-${name}`} />
      <div {...parts.popover} id={name}>
        <div {...parts.list}>
          <div {...getItemProps('option', 'a')}>a</div>
        </div>
      </div>
    </div>
  );
}
function Picker({ name }: OverlayProps) {
  const { parts, getItemProps } = useDatePicker({ today: '2026-12-23' });
  return (
    <div {...parts.root}>
      <span {...parts.label}>{name}</span>
      <div {...parts.wrapper}>
        <button {...parts.trigger} id={`open-${name}`} />
      </div>
      <div {...parts.popover} id={name}>
        <div {...parts.calendar}>
          <div {...getItemProps('grid', '0')}>
            {Array.from({ length: 42 }, (_, place) => (
              <div key={place} {...getItemProps('day', String(place))}>
                <span {...getItemProps('dayNumber', String(place))} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const BELOW = { Popover: Pop, Menu, Select, DatePicker: Picker };
const OVER = {
  Dialog: Dlg,
  Drawer: Sheet,
  CommandPalette: Palette,
  'non-modal popover': Tip,
};

async function show(node: ReactNode) {
  flushSync(() =>
    root.render(
      <>
        <p id="page">Page</p>
        {node}
      </>,
    ),
  );
  await pause();
}
/** Opens it as an app's own code does. */
async function open(name: string) {
  $(`open-${name}`).click();
  await pause();
  expect(isShown(name)).toBe(true);
}
/**
 * It hides in the next frame, and a dialog ends its exit there, once the browser
 * has told that it closed: that can be late on a busy machine.
 */
async function closed(name: string) {
  await pause();
  await expect
    .poll(() => [isShown(name), $(name).hasAttribute('data-exiting')])
    .toEqual([false, false]);
}
async function close(name: string) {
  const overlay = $(name);
  if (overlay instanceof HTMLDialogElement) overlay.close();
  else $(`open-${name}`).click();
  await closed(name);
}
const readable = (...ids: string[]) => ids.filter(isReadable);

describe.each(Object.entries(BELOW))('over a modal %s', (_, Below) => {
  it.each(Object.entries(OVER))('a %s is readable', async (_name, Over) => {
    await show(
      <>
        <Below name="A" />
        <section>
          <p id="beside">Beside</p>
          <Over name="B" />
        </section>
      </>,
    );
    await open('A');
    expect(readable('A', 'B', 'page', 'beside')).toEqual(['A']);
    await open('B');
    expect([isShown('A'), hasFocus('B')]).toEqual([true, true]);
    expect(readable('A', 'B', 'page', 'beside')).toEqual(['A', 'B']);

    await close('B');
    expect(isShown('A')).toBe(true);
    // A drawer plays its exit first.
    await expect
      .poll(() => readable('A', 'B', 'page', 'beside'))
      .toEqual(['A']);
    await close('A');
    expect(readable('A', 'B', 'page', 'beside')).toEqual([
      'A',
      'B',
      'page',
      'beside',
    ]);
  });
});

describe('two over a modal popover', () => {
  it.each([
    ['C', 'B'],
    ['B', 'C'],
  ])('%s closes first, then %s', async (first, second) => {
    await show(
      <>
        <Pop name="A" />
        <Dlg name="B" />
        <Dlg name="C" />
      </>,
    );
    await open('A');
    await open('B');
    await open('C');
    expect(readable('A', 'B', 'C', 'page')).toEqual(['A', 'B', 'C']);
    await close(first);
    expect(readable('A', 'B', 'C', 'page')).toEqual(['A', second]);
    await close(second);
    expect(readable('A', 'B', 'C', 'page')).toEqual(['A']);
    await close('A');
    expect(readable('A', 'B', 'C', 'page')).toEqual(['A', 'B', 'C', 'page']);
  });

  it('a modal popover that opens last hides both until it closes', async () => {
    await show(
      <>
        <Pop name="A" />
        <Pop name="B" isNonModal isDismissable={false} />
        <Pop name="C" />
      </>,
    );
    await open('A');
    await open('B');
    await open('C');
    expect(readable('A', 'B', 'C', 'page')).toEqual(['C']);
    await close('C');
    expect(isShown('B')).toBe(true);
    expect(readable('A', 'B', 'C', 'page')).toEqual(['A', 'B']);
    await close('B');
    await close('A');
    expect(readable('A', 'B', 'C', 'page')).toEqual(['A', 'B', 'C', 'page']);
  });
});

it('the modal popover closes first: nothing stays hidden', async () => {
  await show(
    <>
      <Pop name="A" />
      <Dlg name="B" />
    </>,
  );
  await open('A');
  await open('B');
  await close('A');
  expect(isShown('B')).toBe(true);
  expect(readable('A', 'B', 'page')).toEqual(['A', 'B', 'page']);
  await close('B');
  expect(document.querySelectorAll('[aria-hidden="true"]')).toHaveLength(0);
});

describe('moved in the page', () => {
  type Move = (node: Element, before: null) => void;
  const append: Move = (node) => $('to').append(node);
  // It stays in the top layer then, where the browser has it.
  const moveBefore: Move = (node, before) => {
    const to = $('to') as HTMLElement & { moveBefore?: Move };
    if (to.moveBefore) to.moveBefore(node, before);
    else append(node, before);
  };

  it.each([
    ['dialog', Dlg, append],
    ['non-modal popover', Tip, append],
    ['dialog, with moveBefore(),', Dlg, moveBefore],
    ['non-modal popover, with moveBefore(),', Tip, moveBefore],
  ])(
    'into something hidden, a %s stays readable',
    async (_name, Over, move) => {
      await show(
        <>
          <Pop name="A" />
          <section id="from">
            <Over name="B" />
          </section>
          <section id="to">
            <p id="beside">Beside</p>
          </section>
        </>,
      );
      await open('A');
      await open('B');
      move($('B'), null);
      await pause();
      expect(isShown('B')).toBe(true);
      expect(readable('A', 'B', 'page', 'beside')).toEqual(['A', 'B']);
      await close('B');
      expect(readable('A', 'B', 'page', 'beside')).toEqual(['A']);
      // Where React looks for it.
      $('from').append($('B'));
    },
  );

  it.each([
    ['dialog', <Dlg key="1" name="B" />],
    [
      'non-modal popover',
      <Pop key="2" name="B" isNonModal isDismissable={false} />,
    ],
  ])('a %s that waits is hidden until it is shown', async (_name, node) => {
    await show(
      <>
        <Pop name="A" />
        <section id="row">{node}</section>
        <Dlg name="C" />
      </>,
    );
    await open('A');
    await open('B');
    await open('C');
    $('row').append($('B'));
    await pause();
    expect(isShown('B')).toBe(false);
    expect(readable('A', 'B', 'C')).toEqual(['A', 'C']);
    await close('C');
    await expect.poll(() => isShown('B')).toBe(true);
    expect(readable('A', 'B', 'C')).toEqual(['A', 'B']);
  });
});

describe('opened inside a modal popover that is over another one', () => {
  /** A menu with a submenu, and what else is in it. */
  function Actions() {
    const file = useMenu({
      items: [...ITEMS, { key: 'share', textValue: 'share' }],
    });
    const share = useMenu({ items: ITEMS, menu: file, triggerKey: 'share' });
    return (
      <>
        <button {...file.parts.trigger} id="open-B" />
        <div {...file.parts.root} id="B">
          <div {...file.parts.list}>
            <div {...file.getItemProps('item', 'a')}>
              <span id="beside">a</span>
            </div>
            <div {...file.getItemProps('item', 'share')}>
              <span id="open-C">share</span>
              <div {...share.parts.root} id="C">
                <div {...share.parts.list}>
                  <div {...share.getItemProps('item', 'a')}>a</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }
  function Combo() {
    const { parts, getItemProps } = useCombobox({ items: ITEMS });
    return (
      <div {...parts.root}>
        <input {...parts.input} aria-label="C" />
        <button {...parts.button} id="open-C" />
        <div {...parts.popover} id="C">
          <div {...parts.list}>
            <div {...getItemProps('option', 'a')}>a</div>
          </div>
        </div>
      </div>
    );
  }
  const inside = (node: ReactNode) => (
    <Pop name="B">
      <p id="beside">Beside</p>
      {node}
    </Pop>
  );

  it.each([
    ['submenu', <Actions key="1" />],
    ['ComboBox', inside(<Combo />)],
    ['Dialog', inside(<Dlg name="C" />)],
    ['non-modal popover', inside(<Tip name="C" />)],
  ])('a %s leaves the rest of it readable', async (name, node) => {
    await show(
      <>
        <Pop name="A" />
        {node}
      </>,
    );
    await open('A');
    await open('B');
    expect(readable('B', 'beside', 'page')).toEqual(['B', 'beside']);
    await open('C');
    // A ComboBox's list is modal, and hides what is beside its field.
    if (name !== 'ComboBox') {
      expect(readable('B', 'beside', 'C')).toEqual(['B', 'beside', 'C']);
    }
    await keyboard.press('Escape');
    await closed('C');
    expect(isShown('B')).toBe(true);
    expect(readable('A', 'B', 'beside', 'page')).toEqual(['B', 'beside']);
    await close('B');
    await open('B');
    expect(readable('A', 'B', 'beside', 'page')).toEqual(['B', 'beside']);
    await close('B');
    await close('A');
    expect(readable('A', 'B', 'beside', 'page')).toHaveLength(4);
  });
});

describe('a popover that turns modal, and back', () => {
  const both = (isNonModal: boolean) => (
    <>
      <Pop name="A" />
      <section id="from">
        <Pop name="B" isNonModal={isNonModal} />
      </section>
      <section id="to">
        <p id="beside">Beside</p>
      </section>
    </>
  );

  it.each([true, false])('non-modal first: %s', async (isNonModal) => {
    const readableNow = () => readable('A', 'B', 'page', 'beside');
    const of = (isNon: boolean) => (isNon ? ['A', 'B'] : ['B']);
    await show(both(isNonModal));
    await open('A');
    await open('B');
    expect(readableNow()).toEqual(of(isNonModal));
    await show(both(!isNonModal));
    expect(readableNow()).toEqual(of(!isNonModal));
    // Into something hidden, by the rule it has now.
    $('to').append($('B'));
    await pause();
    expect(isShown('B')).toBe(true);
    expect(readableNow()).toEqual(of(!isNonModal));
    $('from').append($('B'));
    await pause();
    await show(both(isNonModal));
    expect(readableNow()).toEqual(of(isNonModal));
    await close('B');
    expect(readableNow()).toEqual(['A']);
    await close('A');
    expect(readableNow()).toHaveLength(4);
  });
});

it('text around it is hidden again once it has closed', async () => {
  await show(
    <>
      <Pop name="A" />
      <section id="around">
        Some text
        <Dlg name="B" />
      </section>
    </>,
  );
  await open('A');
  await open('B');
  await close('B');
  expect(readable('A', 'around')).toEqual(['A']);
});

describe('while it exits', () => {
  const FADE = `
    @keyframes fade { to { opacity: 0; } }
    #B[data-exiting] { animation: fade 1s; }`;

  it.each([
    ['non-modal popover', <Tip key="1" name="B" />],
    ['modal popover', <Pop key="2" name="B" />],
    ['dialog', <Dlg key="3" name="B" />],
  ])('a %s is readable, since focus is in it', async (_name, node) => {
    await show(
      <>
        <style>{FADE}</style>
        <Pop name="A" />
        {node}
      </>,
    );
    await open('A');
    await open('B');
    await keyboard.press('Escape');
    await pause();
    expect($('B').hasAttribute('data-exiting')).toBe(true);
    expect([hasFocus('B'), isReadable('B')]).toEqual([true, true]);
    await expect.poll(() => isShown('B'), { timeout: 3000 }).toBe(false);
    expect(readable('A', 'B', 'page')).toEqual(['A']);
  });

  it('it opens again over a modal popover that came meanwhile', async () => {
    await show(
      <>
        <style>{FADE}</style>
        <Pop name="A" />
        <Pop name="B" isNonModal isDismissable={false} />
        <Pop name="C" />
      </>,
    );
    await open('A');
    await open('B');
    $('open-B').click();
    await open('C');
    expect(readable('B', 'C')).toEqual(['C']);
    await open('B');
    expect($('B').hasAttribute('data-exiting')).toBe(false);
    expect(readable('B', 'C')).toEqual(['B', 'C']);
  });
});
