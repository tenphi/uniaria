/**
 * Focus after a dialog that an action in another overlay opened (#523): the
 * overlay it came from has closed by then, so focus goes where that one
 * returns it, never to the body.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useDialog } from './dialog';
import { useMenu } from './menu';
import { usePopover } from './popover';
import { useSelect } from './select';

let root: Root | undefined;
let container: HTMLElement;

function render(node: ReactNode): void {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  flushSync(() => root!.render(<StrictMode>{node}</StrictMode>));
}

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});

const byText = (text: string) =>
  Array.from(container.querySelectorAll<HTMLElement>('button, [role]')).find(
    (element) => element.textContent === text,
  )!;
const focused = () => document.activeElement?.textContent;
const isModal = () => document.querySelector('dialog:modal') !== null;

/** The task in which a menu returns focus, and one more. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

interface ControlledProps {
  readonly isOpen: boolean;
  onOpenChange(isOpen: boolean): void;
  readonly children?: ReactNode;
}

/** A dialog without a trigger of its own, as an action opens it. */
function Dialog({ children, ...props }: ControlledProps) {
  const { parts } = useDialog(props);
  return (
    <dialog aria-label="Dialog" {...parts.root}>
      <button {...parts.close}>Close</button>
      {children}
    </dialog>
  );
}

const FILE = [
  { key: 'rename', textValue: 'Rename' },
  { key: 'share', textValue: 'Share' },
];
const SHARE = [{ key: 'email', textValue: 'Email' }];

/** A menu with a submenu; every item's action opens the dialog. */
function FileMenu({ isMounted = true }: { isMounted?: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const onAction = () => setIsOpen(true);
  const file = useMenu({ items: FILE, onAction });
  const share = useMenu({
    items: SHARE,
    menu: file,
    triggerKey: 'share',
    onAction,
  });
  return (
    <>
      <button {...file.parts.trigger}>File</button>
      <div {...file.parts.root}>
        <div {...file.parts.list}>
          <div {...file.getItemProps('item', 'rename')}>Rename</div>
          <div {...file.getItemProps('item', 'share')}>
            <span {...file.getItemProps('itemLabel', 'share')}>Share</span>
            <div {...share.parts.root}>
              <div {...share.parts.list}>
                <div {...share.getItemProps('item', 'email')}>Email</div>
              </div>
            </div>
          </div>
        </div>
      </div>
      {(isMounted || isOpen) && (
        <Dialog isOpen={isOpen} onOpenChange={setIsOpen} />
      )}
    </>
  );
}

describe('a dialog a menu item opened returns focus to the menu’s trigger', () => {
  it.each([
    ['a key', true],
    ['a key, rendered only while open', false],
  ])('after %s', async (_name, isMounted) => {
    render(<FileMenu isMounted={isMounted} />);
    byText('File').focus();
    await keyboard.press('Enter');
    await expect.poll(focused).toBe('Rename');
    await keyboard.press('Enter');
    await expect.poll(isModal).toBe(true);
    await settle();
    await keyboard.press('Escape');
    await expect.poll(isModal).toBe(false);
    await expect.poll(focused).toBe('File');
  });

  it.each([
    ['Escape at once', true, 0],
    ['Escape at once, rendered only while open', false, 0],
    ['Escape in the middle', true, 100],
  ])('while the menu still fades out: %s', async (_name, isMounted, wait) => {
    render(
      <>
        {/* No transition: one that turns round takes only as long as it ran. */}
        <style>{`@keyframes leave { to { opacity: 0; } }
          [data-uni='menu'][data-exiting] { animation: leave 60s; }`}</style>
        <FileMenu isMounted={isMounted} />
      </>,
    );
    const menu = container.querySelector('[data-uni="menu"]')!;
    byText('File').focus();
    // The second time, the menu has closed before.
    for (let round = 0; round < 2; round += 1) {
      await keyboard.press('Enter');
      await expect.poll(focused).toBe('Rename');
      await keyboard.press('Enter');
      await expect.poll(isModal).toBe(true);
      await new Promise((resolve) => setTimeout(resolve, wait));
      expect(menu.hasAttribute('data-exiting')).toBe(true);
      await keyboard.press('Escape');
      await expect.poll(isModal).toBe(false);
      await expect.poll(focused).toBe('File');
      // It fades until here, however long the keys take.
      for (const animation of menu.getAnimations()) animation.finish();
      await expect.poll(() => menu.matches(':popover-open')).toBe(false);
      expect(focused()).toBe('File');
    }
  });

  it('after a press', async () => {
    render(<FileMenu />);
    await pointer.click(byText('File'));
    await expect.poll(focused).toBe('Rename');
    await pointer.click(byText('Rename'));
    await expect.poll(isModal).toBe(true);
    await settle();
    await pointer.click(byText('Close'));
    await expect.poll(isModal).toBe(false);
    await expect.poll(focused).toBe('File');
  });

  it('from a submenu', async () => {
    render(<FileMenu />);
    byText('File').focus();
    await keyboard.press('Enter');
    await keyboard.press('ArrowDown');
    await keyboard.press('ArrowRight');
    await expect.poll(focused).toBe('Email');
    await keyboard.press('Enter');
    await expect.poll(isModal).toBe(true);
    await settle();
    await keyboard.press('Escape');
    await expect.poll(isModal).toBe(false);
    await expect.poll(focused).toBe('File');
  });
});

it('a context menu’s returns it to where it was before the menu', async () => {
  function Row() {
    const [isOpen, setIsOpen] = useState(false);
    const { parts, getItemProps } = useMenu({
      items: SHARE,
      onAction: () => setIsOpen(true),
    });
    return (
      <>
        <div {...parts.target}>
          <button>Row</button>
        </div>
        <div {...parts.root}>
          <div {...parts.list} aria-label="Row">
            <div {...getItemProps('item', 'email')}>Email</div>
          </div>
        </div>
        <Dialog isOpen={isOpen} onOpenChange={setIsOpen} />
      </>
    );
  }
  render(<Row />);
  byText('Row').focus();
  await pointer.click(byText('Row'), { button: 'right' });
  await expect.poll(focused).toBe('Email');
  await keyboard.press('Enter');
  await expect.poll(isModal).toBe(true);
  await settle();
  await keyboard.press('Escape');
  await expect.poll(isModal).toBe(false);
  await expect.poll(focused).toBe('Row');
});

it('dialogs that follow each other return it to the first one’s trigger', async () => {
  function Steps() {
    const [step, setStep] = useState(0);
    const first = useDialog({
      isOpen: step === 1,
      onOpenChange: (isOpen) => setStep(isOpen ? 1 : 0),
    });
    return (
      <>
        <button {...first.parts.trigger}>Start</button>
        <dialog aria-label="First" {...first.parts.root}>
          <button onClick={() => setStep(2)}>Second</button>
        </dialog>
        <Dialog
          isOpen={step === 2}
          onOpenChange={(isOpen) => setStep(isOpen ? 2 : 0)}
        >
          <button onClick={() => setStep(3)}>Third</button>
        </Dialog>
        <Dialog
          isOpen={step === 3}
          onOpenChange={(isOpen) => setStep(isOpen ? 3 : 0)}
        >
          <span>Last</span>
        </Dialog>
      </>
    );
  }
  render(<Steps />);
  await pointer.click(byText('Start'));
  await pointer.click(byText('Second'));
  await pointer.click(byText('Third'));
  await expect
    .poll(() => document.querySelector('dialog:modal')?.textContent)
    .toContain('Last');
  await settle();
  await keyboard.press('Escape');
  await expect.poll(isModal).toBe(false);
  await expect.poll(focused).toBe('Start');
});

it('a dialog a popover’s button opened returns it to the popover’s trigger', async () => {
  function Account() {
    const [isOpen, setIsOpen] = useState(false);
    const { parts, instance } = usePopover();
    return (
      <>
        <button {...parts.trigger}>Account</button>
        <div aria-label="Account" {...parts.root}>
          <button
            onClick={() => {
              instance.actions.close();
              setIsOpen(true);
            }}
          >
            Delete
          </button>
        </div>
        <Dialog isOpen={isOpen} onOpenChange={setIsOpen} />
      </>
    );
  }
  render(<Account />);
  await pointer.click(byText('Account'));
  await pointer.click(byText('Delete'));
  await expect.poll(isModal).toBe(true);
  await settle();
  await keyboard.press('Escape');
  await expect.poll(isModal).toBe(false);
  await expect.poll(focused).toBe('Account');
});

describe('focus an action moves to a field stays there (#524)', () => {
  const focusName = () => document.getElementById('name')!.focus();
  let closedBy: string[] = [];
  const onOpenChange = (isOpen: boolean, { reason }: { reason: string }) => {
    if (!isOpen) closedBy.push(reason);
  };

  function Rename() {
    const file = useMenu({ items: FILE, onAction: focusName, onOpenChange });
    const share = useMenu({
      items: SHARE,
      menu: file,
      triggerKey: 'share',
      onAction: focusName,
      onOpenChange,
    });
    return (
      <>
        <button {...file.parts.trigger}>File</button>
        <div {...file.parts.root}>
          <div {...file.parts.list}>
            <div {...file.getItemProps('item', 'rename')}>Rename</div>
            <div {...file.getItemProps('item', 'share')}>
              <span {...file.getItemProps('itemLabel', 'share')}>Share</span>
              <div {...share.parts.root}>
                <div {...share.parts.list}>
                  <div {...share.getItemProps('item', 'email')}>Email</div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <input id="name" aria-label="Name" />
      </>
    );
  }

  /** Focus is in the field, and every menu closed as after any action. */
  async function expectInField(...reasons: string[]): Promise<void> {
    // A popover closes frames after its action, late on a busy machine.
    await expect.poll(() => document.querySelector(':popover-open')).toBe(null);
    await settle();
    expect(document.activeElement?.id).toBe('name');
    expect(closedBy).toEqual(reasons);
  }

  beforeEach(() => {
    closedBy = [];
  });

  it('from a key', async () => {
    render(<Rename />);
    byText('File').focus();
    await keyboard.press('Enter');
    await expect.poll(focused).toBe('Rename');
    await keyboard.press('Enter');
    await expectInField('option');
  });

  it('from a press', async () => {
    render(<Rename />);
    await pointer.click(byText('File'));
    await expect.poll(focused).toBe('Rename');
    await pointer.click(byText('Rename'));
    await expectInField('option');
  });

  it('from a submenu', async () => {
    render(<Rename />);
    byText('File').focus();
    await keyboard.press('Enter');
    await keyboard.press('ArrowDown');
    await keyboard.press('ArrowRight');
    await expect.poll(focused).toBe('Email');
    await keyboard.press('Enter');
    await expectInField('option', 'parent');
  });
});

function Region() {
  const { parts, getItemProps } = useSelect({ items: FILE });
  return (
    <div {...parts.root}>
      <style>{`@keyframes leave { to { opacity: 0; } }
        [data-exiting] { animation: leave 60s; }`}</style>
      <span {...parts.label}>Region</span>
      <button {...parts.trigger}>
        <span {...parts.value} />
      </button>
      <div {...parts.popover}>
        <div {...parts.list}>
          {FILE.map(({ key, textValue }) => (
            <div key={key} {...getItemProps('option', key)}>
              {textValue}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

it('a select opened again while it plays its exit takes focus again', async () => {
  render(<Region />);
  const trigger = container.querySelector('button')!;
  trigger.focus();
  await keyboard.press('ArrowDown');
  await expect.poll(focused).toBe('Rename');
  await keyboard.press('Escape');
  await expect.poll(() => document.activeElement).toBe(trigger);
  expect(container.querySelector('[data-exiting]')).not.toBeNull();
  await keyboard.press('ArrowDown');
  await expect.poll(focused).toBe('Rename');
  await keyboard.press('ArrowDown');
  expect(focused()).toBe('Share');
});
