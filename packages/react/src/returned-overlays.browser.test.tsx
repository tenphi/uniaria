/**
 * Overlays that come back from React's `Activity`, or wait under a later one
 * after a sort (#622): what the person does next works as if nothing had moved.
 */

import { bindable, createInstance, defineBehavior } from '@uniaria/core';
import { announce, createLayer, partEffect } from '@uniaria/core/dom';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { Activity, useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useDatePicker, useDatePickerState } from './date-picker';
import { useDialog } from './dialog';
import { usePopover } from './popover';

let root: Root;
beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement('main')));
});
afterEach(async () => {
  await releaseInput();
  root.unmount();
  document.body.replaceChildren();
});

const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.querySelector<T>(`#${id}`)!;
const isShown = (id: string) => $(id).matches(':popover-open, :modal');
const active = () => document.activeElement?.id || 'body';
/** A few frames settle what a move or a close starts. */
const settle = async () => {
  for (let frame = 0; frame < 4; frame++) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
};

const setOpen: Record<string, (isOpen: boolean) => void> = {};
const told: string[] = [];
interface OverlayProps {
  readonly name: string;
  readonly left?: number;
  readonly isNonModal?: boolean;
  readonly isDismissable?: boolean;
  readonly children?: ReactNode;
}
function useOwn(name: string) {
  const [isOpen, set] = useState(false);
  setOpen[name] = (next) => flushSync(() => set(next));
  return {
    isOpen,
    onOpenChange: (next: boolean, { reason }: { reason: string }) => {
      told.push(`${name} ${next} ${reason}`);
      set(next);
    },
  };
}
const fields = (name: string) => (
  <>
    <input id={`${name}-1`} aria-label="1" style={{ width: 60 }} />
    <input id={`${name}-2`} aria-label="2" style={{ width: 60 }} />
  </>
);
const button = (props: object, name: string) => (
  <button {...props} id={`${name}-trigger`}>
    {name}
  </button>
);
function Pop({ name, left = 20, children, ...props }: OverlayProps) {
  const { parts } = usePopover({ ...props, ...useOwn(name) });
  return (
    <>
      {button(parts.trigger, name)}
      <span
        {...parts.anchor}
        style={{ position: 'fixed', top: 60, left, width: 10, height: 10 }}
      />
      <div
        {...parts.root}
        id={name}
        aria-label={name}
        style={{ width: 160, padding: 0, margin: 0 }}
      >
        {fields(name)}
        {children}
      </div>
    </>
  );
}
function Dlg({ name, children }: OverlayProps) {
  const { parts } = useDialog(useOwn(name));
  return (
    <>
      {button(parts.trigger, name)}
      <dialog {...parts.root} id={name} aria-label={name}>
        {fields(name)}
        {children}
      </dialog>
    </>
  );
}
const KINDS = [
  ['dialog', Dlg],
  ['popover', Pop],
] as const;

let setHere!: (isHere: boolean) => void;
function Page({ children }: { readonly children: ReactNode }) {
  const [isHere, set] = useState(true);
  setHere = (next) => flushSync(() => set(next));
  return <Activity mode={isHere ? 'visible' : 'hidden'}>{children}</Activity>;
}
async function awayAndBack() {
  setHere(false);
  await settle();
  setHere(true);
  await settle();
}
let sort!: () => void;
function Rows({ children }: { readonly children: ReactNode }) {
  const [isLast, set] = useState(false);
  sort = () => flushSync(() => set((last) => !last));
  const rows = [<li key="a">{children}</li>, <li key="b">b</li>];
  return <ul>{isLast ? rows.reverse() : rows}</ul>;
}
async function show(node: ReactNode) {
  flushSync(() => root.render(node));
  await settle();
}
async function open(name: string) {
  setOpen[name]!(true);
  await expect.poll(() => isShown(name)).toBe(true);
  await settle();
}

it.each(['click', 'Tab'])(
  'a non-modal popover over a modal one takes the keys in each field (%s)',
  async (how) => {
    await show(
      <Page>
        <Pop name="A" isDismissable={false} />
        <Pop name="B" left={300} isNonModal isDismissable={false} />
      </Page>,
    );
    await open('A');
    await open('B');
    $('B-1').focus();
    await awayAndBack();
    expect([isShown('A'), isShown('B'), active()]).toEqual([true, true, 'B-1']);
    if (how === 'click') await pointer.click($('B-2'));
    else await keyboard.press('Tab');
    await expect.poll(active).toBe('B-2');
    await keyboard.press('x');
    expect($<HTMLInputElement>('B-2').value).toBe('x');
    expect($<HTMLInputElement>('B-1').value).toBe('');
  },
);

describe('a modal overlay that waits, closed and opened again', () => {
  it.each(KINDS)('blocks the page: a %s', async (kind, Kind) => {
    await show(
      <>
        <button id="page" style={{ position: 'fixed', right: 0, bottom: 0 }}>
          Page
        </button>
        <Rows>
          <Kind name="A" />
        </Rows>
        <Pop name="C" left={300} isNonModal isDismissable={false} />
      </>,
    );
    await open('A');
    await open('C');
    sort();
    await settle();
    expect(isShown('A')).toBe(false);
    setOpen.A!(false);
    setOpen.A!(true);
    await settle();
    expect(isShown('A')).toBe(true);
    if (kind === 'dialog') {
      expect(getComputedStyle(document.documentElement).overflow).toBe(
        'hidden',
      );
    } else expect($('page').closest('[aria-hidden="true"]')).not.toBeNull();
    await pointer.click($('page'));
    await expect.poll(() => isShown('A')).toBe(false);
  });

  it('blocks the page: a dialog that was still fading out', async () => {
    await show(
      <>
        <style>
          {`@keyframes fade { to { opacity: 0; } }
          #A[data-exiting] { animation: fade 10s; }`}
        </style>
        <Rows>
          <Dlg name="A" />
        </Rows>
        <Pop name="C" left={300} isNonModal isDismissable={false} />
      </>,
    );
    await open('A');
    await open('C');
    sort();
    await settle();
    setOpen.A!(false);
    await settle();
    setOpen.A!(true);
    await expect.poll(() => isShown('A')).toBe(true);
    await settle();
    expect(getComputedStyle(document.documentElement).overflow).toBe('hidden');
  });
});

it('a dialog that closes over a modal popover leaves no focus behind that', async () => {
  await show(
    <Page>
      <Pop name="A" />
      <Dlg name="C" />
    </Page>,
  );
  await open('A');
  $('A-2').focus();
  await open('C');
  await awayAndBack();
  await keyboard.press('Escape');
  await expect.poll(() => isShown('C')).toBe(false);
  await settle();
  expect(isShown('A')).toBe(true);
  expect(document.activeElement?.closest('#A')).not.toBeNull();
});

it.each([
  ['a panel', { isNonModal: true, isDismissable: false }],
  ['a non-modal popover', { isNonModal: true }],
  ['a modal popover', {}],
])('%s in a dialog, both opened by a press, keeps focus', async (_n, props) => {
  await show(
    <Page>
      <Dlg name="A">
        <Pop name="B" left={300} {...props} />
      </Dlg>
    </Page>,
  );
  await pointer.click($('A-trigger'));
  await expect.poll(() => isShown('A')).toBe(true);
  await settle();
  await pointer.click($('B-trigger'));
  await expect.poll(() => isShown('B')).toBe(true);
  await settle();
  $('B-2').focus();
  told.length = 0;
  await awayAndBack();
  expect([isShown('A'), isShown('B'), active(), told]).toEqual([
    true,
    true,
    'B-2',
    [],
  ]);
});

it('Escape closes the overlay a person sees, not one that waits', async () => {
  await show(
    <>
      <Rows>
        <Pop name="A" isDismissable={false}>
          <Dlg name="N" />
        </Pop>
      </Rows>
      <Pop name="B" left={300} isNonModal />
    </>,
  );
  await open('A');
  await open('B');
  await open('N');
  sort();
  await settle();
  expect(['A', 'B', 'N'].map(isShown)).toEqual([false, true, false]);
  await pointer.click($('B-1'));
  await expect.poll(active).toBe('B-1');
  told.length = 0;
  await keyboard.press('Escape');
  await expect.poll(() => told).toEqual(['B false escape']);
});

it.each(KINDS)(
  'a %s closed, and opened by another button while it was away, is a new one',
  async (_name, Kind) => {
    await show(
      <>
        <button id="one">1</button>
        <button id="two">2</button>
        <Page>
          <Kind name="A" />
        </Page>
        <Pop name="C" left={300} isNonModal isDismissable={false} />
      </>,
    );
    $('one').focus();
    await open('A');
    $('A-2').focus();
    setHere(false);
    await settle();
    setOpen.A!(false);
    await settle();
    await open('C');
    $('two').focus();
    setOpen.A!(true);
    setHere(true);
    await settle();
    expect([isShown('A'), active()]).toEqual([true, 'A']);
    setOpen.C!(false);
    await expect.poll(() => isShown('C')).toBe(false);
    setOpen.A!(false);
    await expect.poll(() => isShown('A')).toBe(false);
    // Its own trigger comes first, as in any other.
    await expect.poll(active).toBe('A-trigger');
  },
);

it('an announcement goes to the inner of two dialogs that came back', async () => {
  await show(
    <Page>
      <Dlg name="A">
        <Dlg name="B" />
      </Dlg>
    </Page>,
  );
  await open('A');
  await open('B');
  announce('one');
  const place = () =>
    document.querySelector('[data-uni-live-announcer]')?.closest('dialog')?.id;
  await expect.poll(place).toBe('B');
  await awayAndBack();
  announce('two');
  await settle();
  expect(place()).toBe('B');
});

/** A popover the page builds on the layer stack itself. */
const own = defineBehavior({
  name: 'own',
  parts: ['root'],
  props: { isOpen: bindable(false) },
  setup(ctx) {
    const isOpen = () => ctx.props.isOpen.get();
    createLayer(ctx, {
      part: 'root',
      isOpen,
      onDismiss: () => ctx.props.isOpen.set(false),
    });
    partEffect(
      ctx,
      'root',
      (element) => {
        element.showPopover();
        return () => element.hidePopover();
      },
      isOpen,
    );
    return { set: (next: boolean) => ctx.props.isOpen.set(next) };
  },
  connect: () => ({ root: { attrs: {} } }),
  expose: () => ({}),
});
it.each(KINDS)(
  'a %s that waits under a layer of the page’s own is shown as that closes',
  async (_name, Kind) => {
    await show(
      <>
        <div id="own" popover="manual">
          Own
        </div>
        <Rows>
          <Kind name="A" />
        </Rows>
      </>,
    );
    await open('A');
    const instance = createInstance(own);
    instance.attach('root', $('own'));
    instance.start();
    instance.api.set(true);
    await expect.poll(() => isShown('own')).toBe(true);
    sort();
    await settle();
    expect(isShown('A')).toBe(false);
    instance.api.set(false);
    await expect.poll(() => isShown('A')).toBe(true);
    instance.stop();
  },
);

it.each([true, false])(
  'a DatePicker opened from a segment gives focus back to it (late calendar: %s)',
  async (isLate) => {
    function Due() {
      const picker = useDatePicker({
        today: '2026-12-23',
        defaultValue: '2026-12-10',
      });
      const { parts, getItemProps } = picker;
      const isOpen = useDatePickerState(picker, (state) => state.isOpen);
      const days = Array.from({ length: 42 }, (_, place) => String(place));
      return (
        <div {...parts.root}>
          <span {...parts.label}>Due</span>
          <div {...parts.wrapper}>
            <span {...parts.startInput}>
              {['0', '1', '2'].map((key) => (
                <input
                  key={key}
                  {...getItemProps('segment', key)}
                  data-s={key}
                />
              ))}
            </span>
            <button {...parts.trigger}>Pick</button>
          </div>
          <div {...parts.popover} id="days">
            {(!isLate || isOpen) && (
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
    await show(<Due />);
    const segment = document.querySelector<HTMLElement>('[data-s="1"]')!;
    for (const key of ['Escape', 'Enter'] as const) {
      segment.focus();
      await keyboard.down('Alt');
      await keyboard.press('ArrowDown');
      await keyboard.up('Alt');
      await expect
        .poll(() => document.activeElement?.closest('#days [role="gridcell"]'))
        .toBeTruthy();
      await keyboard.press(key);
      await expect.poll(() => isShown('days')).toBe(false);
      await expect.poll(() => document.activeElement === segment).toBe(true);
    }
  },
);
