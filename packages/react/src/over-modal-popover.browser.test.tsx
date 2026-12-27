/**
 * What an app opens by code over a modal popover, from elsewhere in the page:
 * it is on top and has focus, so a screen reader must find it (#745).
 */

import type { PopoverProps } from '@uniaria/core/popover';
import { releaseInput } from '@uniaria/testing/browser';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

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
}
const ITEMS = [{ key: 'a', textValue: 'a' }];

function Pop({
  name,
  ...props
}: OverlayProps & Pick<PopoverProps, 'isNonModal' | 'isDismissable'>) {
  const { parts } = usePopover(props);
  return (
    <>
      <button {...parts.trigger} id={`open-${name}`} />
      <div {...parts.root} id={name} aria-label={name}>
        <input aria-label={name} />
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
async function close(name: string) {
  const overlay = $(name);
  if (overlay instanceof HTMLDialogElement) overlay.close();
  else $(`open-${name}`).click();
  await pause();
  expect(isShown(name)).toBe(false);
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
  it.each([
    ['dialog', Dlg],
    ['non-modal popover', Tip],
  ])('into something hidden, a %s stays readable', async (_name, Over) => {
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
    $('to').append($('B'));
    await pause();
    expect(isShown('B')).toBe(true);
    expect(readable('A', 'B', 'page', 'beside')).toEqual(['A', 'B']);
    await close('B');
    expect(readable('A', 'B', 'page', 'beside')).toEqual(['A']);
    // Where React looks for it.
    $('from').append($('B'));
  });

  it('a dialog that waits for a later one is hidden until it is shown', async () => {
    await show(
      <>
        <Pop name="A" />
        <section id="row">
          <Dlg name="B" />
        </section>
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
    expect(isShown('B')).toBe(true);
    expect(readable('A', 'B', 'C')).toEqual(['A', 'B']);
  });
});
