/**
 * Overlays that open while their element isn't in the page (#701): an app
 * renders into an element first, and puts that in the page later. Each opens as
 * it arrives, and does nothing to the page until then.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useCommandPalette } from './command-palette';
import { useDatePicker } from './date-picker';
import { useDialog } from './dialog';
import { useDrawer } from './drawer';
import { useMenu } from './menu';
import { usePopover } from './popover';
import { useSelect } from './select';
import { useTooltip } from './tooltip';

let root: Root;
let box: HTMLElement;
let setOpen: (isOpen: boolean) => void;
let told: boolean[];
const errors = vi.fn();
const onError = (event: ErrorEvent) => {
  event.preventDefault();
  errors(event.message);
};
beforeEach(() => {
  told = [];
  errors.mockClear();
  window.addEventListener('error', onError);
  document.body.innerHTML = '<input id="field"><button id="other">o</button>';
  box = document.createElement('div');
  root = createRoot(box);
});
afterEach(async () => {
  window.removeEventListener('error', onError);
  await releaseInput();
  root.unmount();
  document.body.replaceChildren();
});

const settle = async () => {
  for (let frame = 0; frame < 4; frame++) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
};
const overlay = (id = 'overlay') => box.querySelector<HTMLElement>(`#${id}`)!;
const isShown = (id?: string) => overlay(id).matches(':popover-open, :modal');
const field = () => document.querySelector<HTMLInputElement>('#field')!;
const placeNow = () => {
  const { x, y, width } = overlay().getBoundingClientRect();
  return [x, y, width].map(Math.round);
};
/** Where it ends: a drawer slides in. */
const placeOf = async () => {
  let last: number[] | undefined;
  await expect
    .poll(async () => {
      const before = placeNow();
      await settle();
      last = placeNow();
      return last.join() === before.join();
    })
    .toBe(true);
  return last;
};
const isLocked = () =>
  getComputedStyle(document.documentElement).overflow === 'hidden';

const ITEMS = [{ key: 'a', textValue: 'A' }];
function useOpen(isOpenAtFirst: boolean) {
  const [isOpen, set] = useState(isOpenAtFirst);
  setOpen = (next) => flushSync(() => set(next));
  return {
    isOpen,
    onOpenChange(next: boolean) {
      told.push(next);
      set(next);
    },
  };
}
interface Props {
  readonly isOpen?: boolean;
}
function Modal({ isOpen = true }: Props) {
  const { parts } = useDialog(useOpen(isOpen));
  return (
    <dialog {...parts.root} id="overlay" aria-label="o">
      <input aria-label="i" />
    </dialog>
  );
}
function Pop({ isOpen = true, ...props }: Props & { isNonModal?: boolean }) {
  const { parts } = usePopover({ ...props, ...useOpen(isOpen) });
  return (
    <>
      <button {...parts.trigger}>t</button>
      <div {...parts.root} id="overlay" aria-label="o">
        <input aria-label="i" />
      </div>
    </>
  );
}
const Panel = (props: Props) => <Pop {...props} isNonModal />;
function Tip({ isOpen = true }: Props) {
  const { parts } = useTooltip(useOpen(isOpen));
  return (
    <>
      <button {...parts.trigger}>t</button>
      <div {...parts.root} id="overlay">
        tip
      </div>
    </>
  );
}
function Choices({ isOpen = true }: Props) {
  const { parts, getItemProps } = useMenu({
    items: ITEMS,
    ...useOpen(isOpen),
  });
  return (
    <>
      <button {...parts.trigger}>t</button>
      <div {...parts.root} id="overlay">
        <div {...parts.list}>
          <div {...getItemProps('item', 'a')}>A</div>
        </div>
      </div>
    </>
  );
}
function Pick({ isOpen = true }: Props) {
  const { parts, getItemProps } = useSelect({
    items: ITEMS,
    ...useOpen(isOpen),
  });
  return (
    <>
      <button {...parts.trigger} aria-label="t" />
      <div {...parts.popover} id="overlay">
        <div {...parts.list}>
          <div {...getItemProps('option', 'a')}>A</div>
        </div>
      </div>
    </>
  );
}
function Sheet({ isOpen = true }: Props) {
  const { parts } = useDrawer(useOpen(isOpen));
  return (
    <dialog {...parts.root} id="overlay" aria-label="o">
      <input aria-label="i" />
    </dialog>
  );
}
function Palette({ isOpen = true }: Props) {
  const { parts, getItemProps } = useCommandPalette({
    items: ITEMS,
    ...useOpen(isOpen),
  });
  return (
    <dialog {...parts.root} id="overlay" aria-label="o">
      <input {...parts.input} />
      <div {...parts.list}>
        <div {...getItemProps('item', 'a')}>A</div>
      </div>
    </dialog>
  );
}
function Dates({ isOpen = true }: Props) {
  const { parts } = useDatePicker({ locale: 'en-US', ...useOpen(isOpen) });
  return (
    <div {...parts.root}>
      <button {...parts.trigger}>t</button>
      <div {...parts.popover} id="overlay">
        <button>b</button>
      </div>
    </div>
  );
}

const render = (node: ReactNode) => flushSync(() => root.render(node));
/** What has focus, by its place in the overlay. */
const focused = () => {
  const active = document.activeElement!;
  if (active === document.body) return 'nothing';
  if (active === overlay()) return 'the overlay';
  const inside = [...overlay().querySelectorAll('*')].indexOf(active);
  return inside === -1 ? active.id || active.localName : inside;
};

const KINDS: readonly [string, (props: Props) => ReactNode][] = [
  ['dialog', Modal],
  ['drawer', Sheet],
  ['command palette', Palette],
  ['popover', Pop],
  ['non-modal popover', Panel],
  ['menu', Choices],
  ['select', Pick],
  ['date picker', Dates],
  ['tooltip', Tip],
];

describe.each(KINDS)('a %s that opens out of the page', (_, Kind) => {
  it.each([
    ['', (node: ReactNode) => node],
    [', in Strict Mode', (node: ReactNode) => <StrictMode>{node}</StrictMode>],
  ])('opens as it arrives, as one in the page does%s', async (_name, wrap) => {
    // In the page from the start, to compare with.
    document.body.append(box);
    render(wrap(<Kind />));
    await settle();
    expect(isShown()).toBe(true);
    const direct = [focused(), isLocked(), await placeOf()];
    render(null);
    await settle();
    box.remove();
    (document.activeElement as HTMLElement).blur();

    render(wrap(<Kind />));
    await settle();
    expect([isShown(), focused(), isLocked()]).toEqual([
      false,
      'nothing',
      false,
    ]);
    document.body.append(box);
    await settle();
    expect(isShown()).toBe(true);
    expect([focused(), isLocked(), await placeOf()]).toEqual(direct);
    expect([told, errors.mock.calls]).toEqual([[], []]);
  });

  it('leaves the page alone until then', async () => {
    render(<Kind />);
    field().focus();
    await keyboard.press('x');
    await keyboard.press('Escape');
    await keyboard.press('Tab');
    expect(field().value).toBe('x');
    expect(document.activeElement!.id).toBe('other');
    expect(told).toEqual([]);
    expect(document.querySelector('[inert], [aria-hidden]')).toBe(null);
  });

  it('stays closed where it closed before', async () => {
    render(<Kind />);
    await settle();
    setOpen(false);
    await settle();
    field().focus();
    document.body.append(box);
    await settle();
    expect([isShown(), document.activeElement]).toEqual([false, field()]);
    // And opens again as ever.
    setOpen(true);
    await settle();
    expect([isShown(), errors.mock.calls]).toEqual([true, []]);
  });

  it('opens where its row was out of the page for a moment', async () => {
    document.body.append(box);
    render(<Kind isOpen={false} />);
    await settle();
    box.remove();
    setOpen(true);
    document.body.append(box);
    await settle();
    expect([isShown(), errors.mock.calls]).toEqual([true, []]);
  });
});

it.each([
  ['dialog', Modal, true],
  ['popover', Pop, true],
  ['non-modal popover', Panel, false],
])(
  'a %s that arrives as the person types: it takes focus or not',
  async (_, Kind, isTaken) => {
    render(<Kind />);
    field().focus();
    document.body.append(box);
    await settle();
    expect(isShown()).toBe(true);
    expect(document.activeElement === field()).toBe(!isTaken);
    // And gives it back as ever: a popover to its trigger.
    if (Kind !== Modal) return;
    await keyboard.press('Escape');
    await settle();
    expect([isShown(), document.activeElement]).toEqual([false, field()]);
  },
);

describe.each([
  ['popover', Pop],
  ['tooltip', Tip],
  ['menu', Choices],
])('a %s has its place as soon as it is shown', (_, Kind) => {
  it('as it arrives, also where that is in a frame', async () => {
    render(<Kind />);
    await settle();
    document.body.append(box);
    // The page may be drawn right after this.
    await Promise.resolve();
    const first = placeNow();
    expect(isShown()).toBe(true);
    expect(first).toEqual(await placeOf());
  });

  it('in the page, after it opened and closed out of it', async () => {
    render(<Kind />);
    await settle();
    setOpen(false);
    await settle();
    document.body.append(box);
    await settle();
    setOpen(true);
    const first = placeNow();
    expect(isShown()).toBe(true);
    expect(first).toEqual(await placeOf());
  });
});

it('a non-modal popover that opens in the page takes focus from a field', async () => {
  document.body.append(box);
  render(<Panel isOpen={false} />);
  field().focus();
  setOpen(true);
  await settle();
  expect(focused()).toBe('the overlay');
});

it('and so does one that arrived late the last time', async () => {
  render(<Panel />);
  document.body.append(box);
  await settle();
  setOpen(false);
  await settle();
  field().focus();
  setOpen(true);
  await settle();
  expect(focused()).toBe('the overlay');
});

it('a tooltip closes no other one until it arrives', async () => {
  const other = document.body.appendChild(document.createElement('div'));
  const otherRoot = createRoot(other);
  flushSync(() => otherRoot.render(<Tip />));
  const areShown = () => [
    other.querySelector('#overlay')!.matches(':popover-open'),
    isShown(),
  ];
  await settle();
  render(<Tip />);
  await settle();
  expect(areShown()).toEqual([true, false]);
  document.body.append(box);
  await settle();
  expect(areShown()).toEqual([false, true]);
  flushSync(() => otherRoot.unmount());
});

it.each([
  ['dialog', Modal],
  ['popover', Pop],
])('a %s is on top of one that opened meanwhile', async (_, Kind) => {
  render(<Kind />);
  await settle();
  const other = document.body.appendChild(document.createElement('div'));
  const otherRoot = createRoot(other);
  const closed = vi.fn();
  const inside = (
    <>
      <input aria-label="1" />
      <input aria-label="2" />
    </>
  );
  function Other() {
    const props = { defaultOpen: true, onOpenChange: closed };
    const dialog = useDialog({ ...props, defaultOpen: Kind === Modal });
    const popover = usePopover({ ...props, defaultOpen: Kind === Pop });
    return Kind === Modal ? (
      <dialog {...dialog.parts.root} aria-label="other">
        {inside}
      </dialog>
    ) : (
      <div {...popover.parts.root} aria-label="other">
        {inside}
      </div>
    );
  }
  flushSync(() => otherRoot.render(<Other />));
  await settle();
  document.body.append(box);
  await settle();
  expect(focused()).toBe('the overlay');
  for (let press = 0; press < 3; press++) {
    await keyboard.press('Tab');
    expect(overlay().contains(document.activeElement)).toBe(true);
  }
  await keyboard.press('Escape');
  await settle();
  expect([told, closed.mock.calls]).toEqual([[false], []]);
  otherRoot.unmount();
});

it('is shown again after a move, once it has arrived', async () => {
  render(<Modal />);
  document.body.append(box);
  await settle();
  document.body.prepend(box);
  await settle();
  expect([isShown(), told]).toEqual([true, []]);
});

it('arrives with a host whose shadow root it is in', async () => {
  const host = document.createElement('section');
  host.attachShadow({ mode: 'open' }).append(box);
  render(<Modal />);
  await settle();
  document.body.append(host);
  await settle();
  expect([isShown(), errors.mock.calls]).toEqual([true, []]);
});

it('watches the page only while it waits', async () => {
  const observe = vi.spyOn(MutationObserver.prototype, 'observe');
  const stop = vi.spyOn(MutationObserver.prototype, 'disconnect');
  try {
    render(<Pop isOpen={false} />);
    await settle();
    const watching = () =>
      observe.mock.contexts.filter(
        (_, at) => observe.mock.calls[at]![0] === document,
      );
    expect(watching()).toEqual([]);
    setOpen(true);
    const [observer] = watching();
    expect(watching()).toHaveLength(1);
    setOpen(false);
    await settle();
    expect(stop.mock.contexts).toContain(observer);
    setOpen(true);
    stop.mockClear();
    const second = watching().at(-1);
    document.body.append(box);
    await settle();
    expect(second).not.toBe(observer);
    expect(stop.mock.contexts).toContain(second);
  } finally {
    vi.restoreAllMocks();
  }
});
