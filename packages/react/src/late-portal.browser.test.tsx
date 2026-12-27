/**
 * Overlays opened by a person, whose popup is rendered into an element that the
 * app puts in the page later (#701). `opens-while-away.browser.test.tsx` has
 * those that are open from the start.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { Activity, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useCommandPalette } from './command-palette';
import { useDialog } from './dialog';
import { useMenu } from './menu';
import { usePopover } from './popover';

let root: Root;
let container: HTMLElement;
/** Where the popups are, out of the page until `arrive()`. */
let box: HTMLElement;
let second: HTMLElement;
let setOpen: (isOpen: boolean) => void;
beforeEach(() => {
  document.body.innerHTML = '<input id="field"><main></main>';
  container = document.querySelector('main')!;
  box = document.createElement('div');
  second = document.createElement('div');
  root = createRoot(container);
});
afterEach(async () => {
  await releaseInput();
  root.unmount();
  document.body.replaceChildren();
});

const settle = async () => {
  for (let frame = 0; frame < 4; frame++) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
};
const arrive = async () => {
  document.body.append(box);
  await settle();
};
const render = (node: ReactNode) => flushSync(() => root.render(node));
const byId = (id: string) =>
  document.querySelector<HTMLElement>(`#${id}`) ??
  box.querySelector<HTMLElement>(`#${id}`) ??
  second.querySelector<HTMLElement>(`#${id}`);
const isShown = (id: string) =>
  byId(id)?.matches(':popover-open, :modal') === true;
const focused = () => document.activeElement!.id;
const focusedText = () => document.activeElement!.textContent;

function useOpen(isOpenAtFirst = false) {
  const [isOpen, set] = useState(isOpenAtFirst);
  setOpen = (next) => flushSync(() => set(next));
  return { isOpen, onOpenChange: set };
}
function Panel({ id = 'popup', to = box, ...props }) {
  const { parts } = usePopover({ isNonModal: true, ...props });
  return (
    <>
      <button {...parts.trigger} id={`${id}-trigger`}>
        t
      </button>
      {createPortal(
        <div {...parts.root} id={id} aria-label={id}>
          <button id={`${id}-button`}>b</button>
        </div>,
        to,
      )}
    </>
  );
}

function LateDialog() {
  const { parts } = useDialog({ defaultOpen: true });
  return createPortal(
    <dialog {...parts.root} id="popup" aria-label="p">
      <p>text</p>
    </dialog>,
    box,
  );
}

describe('a non-modal popover opened by its trigger', () => {
  it('takes focus as it arrives', async () => {
    render(<Panel />);
    byId('popup-trigger')!.focus();
    await keyboard.press('Enter');
    expect([isShown('popup'), focused()]).toEqual([false, 'popup-trigger']);
    await arrive();
    expect([isShown('popup'), focused()]).toEqual([true, 'popup']);
    await keyboard.press('Escape');
    await settle();
    expect([isShown('popup'), focused()]).toEqual([false, 'popup-trigger']);
  });

  it('leaves it where the person went on, and Escape too', async () => {
    render(<Panel />);
    byId('popup-trigger')!.focus();
    await keyboard.press('Enter');
    byId('field')!.focus();
    await arrive();
    expect([isShown('popup'), focused()]).toEqual([true, 'field']);
    await keyboard.press('Escape');
    await settle();
    expect(isShown('popup')).toBe(true);
    // Once focus is in it, Escape is its own.
    byId('popup-button')!.focus();
    await keyboard.press('Escape');
    await settle();
    expect(isShown('popup')).toBe(false);
  });

  it('closes with Escape on the trigger while it waits', async () => {
    render(<Panel />);
    byId('popup-trigger')!.focus();
    await keyboard.press('Enter');
    expect(byId('popup-trigger')!.ariaExpanded).toBe('true');
    await keyboard.press('Escape');
    expect(byId('popup-trigger')!.ariaExpanded).toBe('false');
    await arrive();
    expect([isShown('popup'), focused()]).toEqual([false, 'popup-trigger']);
  });
});

it('Escape goes to the overlay that focus stayed in', async () => {
  function Both() {
    const { parts } = useDialog({ defaultOpen: true });
    return (
      <>
        <dialog {...parts.root} id="dialog" aria-label="d">
          <Panel />
          <input id="inside" />
        </dialog>
      </>
    );
  }
  render(<Both />);
  await settle();
  byId('popup-trigger')!.focus();
  await keyboard.press('Enter');
  byId('inside')!.focus();
  byId('dialog')!.append(box);
  await settle();
  expect([isShown('popup'), focused()]).toEqual([true, 'inside']);
  await keyboard.press('Escape');
  await settle();
  expect(isShown('dialog')).toBe(false);
});

it.each([
  // Focus went on into the modal one since it opened.
  ['non-modal popover', () => <Panel defaultOpen />, 'below'],
  ['dialog', LateDialog, 'popup'],
])(
  'a %s that arrives over a modal popover is there for a screen reader',
  async (_, Late, focus) => {
    function Below() {
      const { parts } = usePopover(useOpen());
      return (
        <div {...parts.root} id="below" aria-label="b">
          <input />
        </div>
      );
    }
    render(
      <>
        <Below />
        <Late />
      </>,
    );
    setOpen(true);
    await settle();
    const isHidden = (id: string) =>
      byId(id)!.closest('[aria-hidden="true"]') !== null;
    expect([isHidden('below'), isHidden('field')]).toEqual([false, true]);
    await arrive();
    expect([isShown('popup'), isHidden('popup')]).toEqual([true, false]);
    expect([focused(), isHidden('field')]).toEqual([focus, true]);
  },
);

it('of two that arrive together, the one opened last has focus', async () => {
  render(
    <>
      <Panel id="first" defaultOpen />
      <Panel id="last" to={second} defaultOpen />
    </>,
  );
  await settle();
  box.append(second);
  await arrive();
  expect([isShown('first'), isShown('last'), focused()]).toEqual([
    true,
    true,
    'last',
  ]);
});

const FILE = [
  { key: 'rename', textValue: 'Rename' },
  { key: 'share', textValue: 'Share' },
];
const SHARE = [{ key: 'email', textValue: 'Email' }];
function Menus() {
  const file = useMenu({ items: FILE, ...useOpen() });
  const share = useMenu({ items: SHARE, menu: file, triggerKey: 'share' });
  return (
    <>
      <button {...file.parts.trigger} id="trigger">
        File
      </button>
      {createPortal(
        <div {...file.parts.root} id="menu">
          <div {...file.parts.list}>
            <div {...file.getItemProps('item', 'rename')}>Rename</div>
            <div {...file.getItemProps('item', 'share')}>Share</div>
          </div>
        </div>,
        box,
      )}
      {createPortal(
        <div {...share.parts.root} id="submenu">
          <div {...share.parts.list}>
            <div {...share.getItemProps('item', 'email')}>Email</div>
          </div>
        </div>,
        second,
      )}
    </>
  );
}

it('ArrowRight goes into a submenu as that arrives', async () => {
  document.body.append(box);
  render(<Menus />);
  byId('trigger')!.focus();
  await keyboard.press('ArrowDown');
  await settle();
  await keyboard.press('ArrowDown');
  await keyboard.press('ArrowRight');
  await settle();
  expect([isShown('submenu'), focusedText()]).toEqual([false, 'Share']);
  document.body.append(second);
  await settle();
  expect([isShown('submenu'), focusedText()]).toEqual([true, 'Email']);
  await keyboard.press('ArrowLeft');
  await settle();
  expect([isShown('submenu'), focusedText()]).toEqual([false, 'Share']);
});

it('a menu that arrives with its submenu open keeps both open', async () => {
  function Open() {
    const file = useMenu({ items: FILE, defaultOpen: true });
    const share = useMenu({
      items: SHARE,
      menu: file,
      triggerKey: 'share',
      defaultOpen: true,
    });
    return createPortal(
      <div {...file.parts.root} id="menu">
        <div {...file.parts.list}>
          <div {...file.getItemProps('item', 'rename')}>Rename</div>
          <div {...file.getItemProps('item', 'share')} id="share">
            Share
            <div {...share.parts.root} id="submenu">
              <div {...share.parts.list}>
                <div {...share.getItemProps('item', 'email')} id="email">
                  Email
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>,
      box,
    );
  }
  render(<Open />);
  await settle();
  await arrive();
  expect([isShown('menu'), isShown('submenu')]).toEqual([true, true]);
  expect(focusedText()).toBe('Email');
});

function Modal() {
  const { parts } = useDialog(useOpen());
  return (
    <>
      <button {...parts.trigger} id="trigger">
        t
      </button>
      {createPortal(
        <dialog {...parts.root} id="popup" aria-label="p">
          <button>b</button>
          <button id="later">c</button>
        </dialog>,
        box,
      )}
    </>
  );
}
function Pop() {
  const { parts } = usePopover(useOpen());
  return (
    <>
      <button {...parts.trigger} id="trigger">
        t
      </button>
      {createPortal(
        <div {...parts.root} id="popup" aria-label="p">
          <button>b</button>
          <button id="later">c</button>
        </div>,
        box,
      )}
    </>
  );
}

describe.each<[string, () => ReactNode, string]>([
  ['dialog', Modal, 'popup'],
  ['popover', Pop, 'popup'],
  ['menu', Menus, 'menu'],
])('a %s that closes before it arrives', (_, Kind, id) => {
  it('stays closed, also in the task in which it does', async () => {
    render(<Kind />);
    byId('trigger')!.focus();
    setOpen(true);
    await settle();
    byId('field')!.focus();
    const popup = byId(id)!;
    const seen: boolean[] = [];
    popup.addEventListener('toggle', () => seen.push(true));
    document.body.append(box);
    setOpen(false);
    await settle();
    expect([isShown(id), focused(), seen]).toEqual([false, 'field', []]);
    expect(getComputedStyle(document.documentElement).overflow).not.toBe(
      'hidden',
    );
    expect(document.querySelector('main')!.ariaHidden).toBe(null);
    // And opens again, with focus in it.
    setOpen(true);
    await settle();
    expect(isShown(id)).toBe(true);
    expect(popup.contains(document.activeElement)).toBe(true);
  });

  it('takes no focus back to its trigger', async () => {
    render(<Kind />);
    byId('trigger')!.focus();
    await keyboard.press('Enter');
    await settle();
    byId('trigger')!.blur();
    setOpen(false);
    await settle();
    expect(document.activeElement).toBe(document.body);
  });

  describe('with an exit animation', () => {
    beforeEach(() => {
      const style = document.createElement('style');
      style.textContent = `@keyframes leave { to { opacity: 0 } }
        #${id}[data-exiting] { animation: leave 0.3s }`;
      document.body.append(style);
    });

    it('is not shown as it exits', async () => {
      render(<Kind />);
      setOpen(true);
      await settle();
      document.body.append(box);
      setOpen(false);
      await settle();
      expect([isShown(id), document.activeElement]).toEqual([
        false,
        document.body,
      ]);
    });

    it('is shown where it opens again meanwhile', async () => {
      render(<Kind />);
      setOpen(true);
      await settle();
      document.body.append(box);
      setOpen(false);
      // The page has heard that it arrived, and no frame has passed.
      await Promise.resolve();
      setOpen(true);
      await settle();
      expect(isShown(id)).toBe(true);
      expect(byId(id)!.contains(document.activeElement)).toBe(true);
    });
  });
});

it('a non-modal popover that closed out of the page takes focus the next time', async () => {
  function Side() {
    return <Panel {...useOpen(true)} />;
  }
  render(<Side />);
  await settle();
  setOpen(false);
  await arrive();
  byId('field')!.focus();
  setOpen(true);
  await settle();
  expect([isShown('popup'), focused()]).toEqual([true, 'popup']);
});

it.each([
  ['dialog', Modal],
  ['popover', Pop],
])(
  'a %s that comes back out of the page and closes there starts anew',
  async (_, Kind) => {
    let setHere!: (isHere: boolean) => void;
    function App() {
      const [isHere, set] = useState(true);
      setHere = (next) => flushSync(() => set(next));
      return (
        <Activity mode={isHere ? 'visible' : 'hidden'}>
          <Kind />
        </Activity>
      );
    }
    document.body.append(box);
    render(<App />);
    setOpen(true);
    await settle();
    byId('later')!.focus();
    setHere(false);
    await settle();
    box.remove();
    setHere(true);
    await settle();
    setOpen(false);
    await arrive();
    setOpen(true);
    await settle();
    expect(isShown('popup')).toBe(true);
    expect(focused()).not.toBe('later');
  },
);

it('a context menu is placed on its target, which arrives with it', async () => {
  function Context() {
    const { parts, getItemProps } = useMenu({
      items: SHARE,
      defaultOpen: true,
    });
    return createPortal(
      <>
        <div
          {...parts.target}
          id="target"
          style={{
            position: 'fixed',
            left: 100,
            top: 80,
            width: 60,
            height: 40,
          }}
        />
        <div {...parts.root} id="menu" style={{ margin: 0 }}>
          <div {...parts.list}>
            <div {...getItemProps('item', 'email')}>Email</div>
          </div>
        </div>
      </>,
      box,
    );
  }
  render(<Context />);
  await settle();
  await arrive();
  expect(isShown('menu')).toBe(true);
  const { left, top } = byId('menu')!.getBoundingClientRect();
  // The middle of the target.
  expect([Math.round(left), Math.round(top)]).toEqual([130, 100]);
});

it('a press outside closes nothing while the menu waits', async () => {
  render(<Menus />);
  byId('trigger')!.focus();
  setOpen(true);
  await settle();
  await pointer.click(byId('field')!);
  expect(focused()).toBe('field');
  expect(byId('trigger')!.ariaExpanded).toBe('true');
});

it('nor does a right press where the menu lets presses through', async () => {
  function Open() {
    const { parts } = useMenu({
      items: SHARE,
      shouldBlockOutsidePress: false,
      ...useOpen(true),
    });
    return (
      <>
        <button {...parts.trigger} id="trigger" />
        {createPortal(<div {...parts.root} id="menu" />, box)}
      </>
    );
  }
  render(<Open />);
  await settle();
  const press = { bubbles: true, cancelable: true, button: 2 };
  byId('field')!.dispatchEvent(new PointerEvent('pointerdown', press));
  await settle();
  expect(byId('trigger')!.ariaExpanded).toBe('true');
});

it('a palette is a combobox first, and a menu a moment after it arrives', async () => {
  function Palette() {
    const { parts, getItemProps } = useCommandPalette({
      items: SHARE,
      defaultOpen: true,
    });
    return createPortal(
      <dialog {...parts.root} id="popup" aria-label="p">
        <input {...parts.input} />
        <div {...parts.list} id="list">
          <div {...getItemProps('item', 'email')}>Email</div>
        </div>
      </dialog>,
      box,
    );
  }
  render(<Palette />);
  const role = () => byId('list')!.role;
  await new Promise((resolve) => setTimeout(resolve, 200));
  document.body.append(box);
  await Promise.resolve();
  const first = [isShown('popup'), role()];
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect([first[0], first[1] === 'menu', role()]).toEqual([
    true,
    false,
    'menu',
  ]);
});

describe.each<[string, 'dialog' | 'div']>([
  ['dialog', 'dialog'],
  ['popover', 'div'],
  ['non-modal popover', 'div'],
])('a %s whose element is replaced before it arrives', (name, Tag) => {
  const told: boolean[] = [];
  let replace: (to: HTMLElement) => void;
  function Overlay() {
    const [[key, to], set] = useState<readonly [number, HTMLElement]>([0, box]);
    replace = (next) => flushSync(() => set([key + 1, next]));
    const props = {
      ...useOpen(true),
      onOpenChange: (next: boolean) => void told.push(next),
    };
    const isNonModal = name === 'non-modal popover';
    const dialog = useDialog({
      ...props,
      isOpen: props.isOpen && Tag !== 'div',
    });
    const popover = usePopover({
      ...props,
      isNonModal,
      isOpen: props.isOpen && Tag === 'div',
    });
    const { parts } = Tag === 'div' ? popover : dialog;
    return createPortal(
      <Tag {...(parts.root as object)} key={key} id="popup" aria-label="p">
        <button>{key}</button>
      </Tag>,
      to,
    );
  }
  beforeEach(() => {
    told.length = 0;
  });

  it('is shown as the new one arrives', async () => {
    render(<Overlay />);
    await settle();
    replace(box);
    await settle();
    expect(document.querySelector('[aria-hidden]')).toBe(null);
    await arrive();
    expect([isShown('popup'), told]).toEqual([true, []]);
    expect(byId('popup')!.contains(document.activeElement)).toBe(true);
  });

  it('is shown at once where the new one is in the page', async () => {
    render(<Overlay />);
    await settle();
    replace(container.ownerDocument.body);
    await settle();
    expect([isShown('popup'), told]).toEqual([true, []]);
    expect(byId('popup')!.contains(document.activeElement)).toBe(true);
    // The first one's place comes, with nothing in it.
    await arrive();
    expect([isShown('popup'), told]).toEqual([true, []]);
  });

  it('waits where the new one is out of the page again', async () => {
    document.body.append(box);
    render(<Overlay />);
    await settle();
    expect(isShown('popup')).toBe(true);
    replace(second);
    await settle();
    expect([isShown('popup'), told]).toEqual([false, []]);
    document.body.append(second);
    await settle();
    expect([isShown('popup'), told]).toEqual([true, []]);
  });
});
