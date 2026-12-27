/**
 * Tab in a Menu or a Select whose `isOpen` is the app's own state (#763):
 * focus moves on from the trigger, as in one that keeps its own.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useDialog } from './dialog';
import { useMenu } from './menu';
import { usePopover } from './popover';
import { useSelect } from './select';

const KEYS = ['a', 'b', 'c'];
const ITEMS = KEYS.map((key) => ({ key, textValue: key }));

/** What the app does with a request to close, in ms; `null` refuses. */
let answer: number | null;
let onAsked: () => void;
let close: () => void;
let act: { close(): void };
let root: Root | undefined;

beforeEach(() => {
  answer = 0;
  onAsked = () => undefined;
});
afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const settle = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));
const $ = (id: string) => document.querySelector<HTMLElement>(`#${id}`)!;
const focused = () => {
  const active = document.activeElement as HTMLElement | null;
  return active?.dataset.t ?? active?.id;
};

function useHeld() {
  const [isOpen, setOpen] = useState(false);
  close = () => flushSync(() => setOpen(false));
  return {
    isOpen,
    onOpenChange(next: boolean) {
      if (next) return setOpen(true);
      onAsked();
      if (answer === 0) setOpen(false);
      else if (answer !== null) setTimeout(() => setOpen(false), answer);
    },
  };
}

interface Props {
  /** The app renders the popup only while it is open. */
  readonly isOwn?: boolean;
  /** The app renders the items only while it is open. */
  readonly areItemsOwn?: boolean;
}

const items = (
  areItemsOwn: boolean | undefined,
  { isOpen }: { readonly isOpen: boolean },
) => (!areItemsOwn || isOpen ? KEYS : []);

function Select({ isOwn, areItemsOwn }: Props) {
  const held = useHeld();
  const { parts, getItemProps, actions } = useSelect({ items: ITEMS, ...held });
  act = actions;
  return (
    <div {...parts.root}>
      <span {...parts.label}>Letter</span>
      <button {...parts.trigger} id="trigger">
        <span {...parts.value} />
      </button>
      {(!isOwn || held.isOpen) && (
        <div {...parts.popover}>
          <p id="text">Text</p>
          <div {...parts.list}>
            {items(areItemsOwn, held).map((key) => (
              <div key={key} {...getItemProps('option', key)} data-t={key}>
                {key}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Menu({ isOwn, areItemsOwn }: Props) {
  const held = useHeld();
  const { parts, getItemProps, actions } = useMenu({ items: ITEMS, ...held });
  act = actions;
  return (
    <>
      <button {...parts.trigger} id="trigger">
        Letters
      </button>
      {(!isOwn || held.isOpen) && (
        <div {...parts.root}>
          <p id="text">Text</p>
          <div {...parts.list}>
            {items(areItemsOwn, held).map((key) => (
              <div key={key} {...getItemProps('item', key)} data-t={key}>
                {key}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

async function show(node: ReactNode, isAround = true) {
  root = createRoot(document.body.appendChild(document.createElement('main')));
  flushSync(() =>
    root!.render(
      isAround ? (
        <>
          <input id="before" aria-label="Before" />
          {node}
          <input id="after" aria-label="After" />
        </>
      ) : (
        node
      ),
    ),
  );
  await settle();
}
async function open() {
  $('trigger').focus();
  await keyboard.press('Enter');
  await vi.waitFor(() => expect(focused()).toBe('a'));
}

describe.each([
  ['Menu', Menu],
  ['Select', Select],
])('a %s', (_, Widget) => {
  describe.each([
    ['', false],
    [' that renders its popup only while open', true],
  ])('%s', (__, isOwn) => {
    it.each([
      ['at once', 0],
      ['later', 150],
    ])('moves on from its trigger, closed %s', async (___, delay) => {
      answer = delay;
      await show(
        <StrictMode>
          <Widget isOwn={isOwn} />
        </StrictMode>,
      );
      await open();
      await keyboard.tab();
      await settle(delay + 80);
      expect(focused()).toBe('after');
      await open();
      await keyboard.tab({ isBackward: true });
      await settle(delay + 80);
      expect(focused()).toBe('before');
    });
  });

  it('goes to what is next once it moves', async () => {
    answer = null;
    await show(<Widget />);
    await open();
    await keyboard.tab();
    const added = document.createElement('input');
    added.id = 'added';
    $('after').before(added);
    close();
    await settle();
    expect(focused()).toBe('added');
  });

  it('refused, a later close by another key goes to the trigger', async () => {
    answer = null;
    await show(<Widget />);
    await open();
    await keyboard.tab();
    await settle();
    expect(focused()).toBe('a');
    answer = 0;
    await keyboard.press('Escape');
    await settle();
    expect(focused()).toBe('trigger');
  });

  it('a key in between counts, and closing goes to the trigger', async () => {
    answer = null;
    await show(<Widget />);
    await open();
    await keyboard.tab();
    await keyboard.press('ArrowDown');
    expect(focused()).toBe('b');
    close();
    await settle();
    expect(focused()).toBe('trigger');
  });

  // A field before it takes focus before the popup hears that it closed.
  it.each([
    ['before', false],
    ['before', true],
    ['after', false],
    ['after', true],
  ])('leaves focus in a field %s it (own: %s)', async (place, isOwn) => {
    function App() {
      const [isAsked, setAsked] = useState(false);
      onAsked = () => setAsked(true);
      const field = isAsked && <input id="new" aria-label="New" autoFocus />;
      return (
        <>
          {place === 'before' && field}
          <Widget isOwn={isOwn} />
          {place === 'after' && field}
        </>
      );
    }
    await show(<App />);
    await open();
    await keyboard.tab();
    await settle();
    expect(focused()).toBe('new');
  });

  it('moves on when only its items are rendered while it is open', async () => {
    await show(<Widget areItemsOwn />);
    await open();
    await keyboard.tab();
    await settle();
    expect(focused()).toBe('after');
  });

  it.each([false, true])(
    'stays on the trigger with nowhere to go (own: %s)',
    async (isOwn) => {
      await show(<Widget isOwn={isOwn} />, false);
      await open();
      await keyboard.tab();
      await settle();
      expect(focused()).toBe('trigger');
    },
  );

  it('leaves focus in what the app opens over it meanwhile', async () => {
    function Pop() {
      const { parts } = usePopover({ defaultOpen: true, isNonModal: true });
      return (
        <div {...parts.root} id="pop" aria-label="Pop">
          <input aria-label="In" />
        </div>
      );
    }
    function App() {
      const [isAsked, setAsked] = useState(false);
      onAsked = () => setAsked(true);
      return (
        <>
          <Widget />
          {isAsked && <Pop />}
        </>
      );
    }
    answer = null;
    await show(<App />);
    await open();
    await keyboard.tab();
    await vi.waitFor(() => expect(focused()).toBe('pop'));
    close();
    await settle();
    expect(focused()).toBe('pop');
  });

  it('a press in between counts, and closing goes to the trigger', async () => {
    answer = null;
    await show(<Widget />);
    await open();
    await keyboard.tab();
    await pointer.click($('text'));
    close();
    await settle();
    expect(focused()).toBe('trigger');
  });

  it('moves on in a closed shadow root', async () => {
    answer = 50;
    const host = document.body.appendChild(document.createElement('div'));
    const shadow = host.attachShadow({ mode: 'closed' });
    root = createRoot(shadow.appendChild(document.createElement('main')));
    flushSync(() =>
      root!.render(
        <>
          <Widget />
          <input id="after" aria-label="After" />
        </>,
      ),
    );
    await settle();
    shadow.getElementById('trigger')!.focus();
    await keyboard.press('Enter');
    await vi.waitFor(() =>
      expect((shadow.activeElement as HTMLElement).dataset.t).toBe('a'),
    );
    await keyboard.tab();
    await settle(150);
    expect(shadow.activeElement?.id).toBe('after');
  });

  it('listens to nothing once it closed, or was refused and unmounted', async () => {
    const added = vi.spyOn(window, 'addEventListener');
    const removed = vi.spyOn(window, 'removeEventListener');
    const left = () => {
      const now = new Set<unknown>();
      const each = [
        ...added.mock.calls.map((call, at) => ({
          call,
          order: added.mock.invocationCallOrder[at]!,
          isOn: true,
        })),
        ...removed.mock.calls.map((call, at) => ({
          call,
          order: removed.mock.invocationCallOrder[at]!,
          isOn: false,
        })),
      ].sort((a, b) => a.order - b.order);
      for (const { call, isOn } of each) {
        if (call[0] !== 'keydown' && call[0] !== 'pointerdown') continue;
        if (isOn) now.add(call[1]);
        else now.delete(call[1]);
      }
      return now.size;
    };
    await show(<Widget />);
    const idle = left();
    answer = 50;
    await open();
    await keyboard.tab();
    await settle(150);
    expect(left()).toBe(idle);
    // Refused, and then closed for another reason.
    answer = null;
    await open();
    await keyboard.tab();
    await settle();
    answer = 0;
    act.close();
    await settle();
    expect(focused()).toBe('trigger');
    expect(left()).toBe(idle);
    answer = null;
    await open();
    await keyboard.tab();
    await settle();
    root!.unmount();
    root = undefined;
    await settle();
    expect(left()).toBeLessThanOrEqual(idle);
  });

  it('wraps inside the dialog it is in', async () => {
    function Dialog() {
      const { parts } = useDialog({ defaultOpen: true });
      return (
        <dialog {...parts.root} aria-label="Edit">
          <input id="first" aria-label="First" />
          <Widget />
        </dialog>
      );
    }
    answer = 100;
    await show(<Dialog />);
    await open();
    await keyboard.tab();
    await settle(200);
    expect(focused()).toBe('first');
  });
});

it('with nowhere to go, a menu that gives no focus back still does for Tab', async () => {
  function Own() {
    const { parts, getItemProps } = useMenu({
      items: ITEMS,
      shouldRestoreFocus: false,
    });
    return (
      <>
        <button {...parts.trigger} id="trigger">
          Letters
        </button>
        <div {...parts.root}>
          <div {...parts.list}>
            <div {...getItemProps('item', 'a')} data-t="a">
              a
            </div>
          </div>
        </div>
      </>
    );
  }
  await show(<Own />, false);
  await open();
  await keyboard.tab();
  await settle();
  expect(focused()).toBe('trigger');
});

it.each([
  ['where focus was', true],
  ['its target, with no focus before', false],
])('a context menu moves on from %s', async (_, hadFocus) => {
  function Context() {
    const held = useHeld();
    const { parts, getItemProps } = useMenu({ items: ITEMS, ...held });
    return (
      <>
        <div {...parts.target}>
          <input id="field" aria-label="Field" />
        </div>
        <div {...parts.root}>
          <div {...parts.list} aria-label="Letters">
            {KEYS.map((key) => (
              <div key={key} {...getItemProps('item', key)} data-t={key}>
                {key}
              </div>
            ))}
          </div>
        </div>
      </>
    );
  }
  answer = 100;
  await show(<Context />);
  if (hadFocus) $('field').focus();
  $('field').dispatchEvent(
    new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: 20,
      clientY: 20,
    }),
  );
  await vi.waitFor(() => expect(focused()).toBe('a'));
  await keyboard.tab();
  await settle(200);
  expect(focused()).toBe('after');
});
