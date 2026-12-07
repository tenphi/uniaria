import { releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import './combobox';
import './dialog';
import './listbox';
import './popover';
import './select';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

const COMBOBOX = `
  <uni-combobox id="fruit">
    <div data-uni="combobox">
      <label data-element="Label">Fruit</label>
      <div data-element="Wrapper">
        <input data-element="Input" />
        <button data-element="Button" type="button"></button>
      </div>
      <div data-element="Popover">
        <div data-element="List">
          <div data-element="Option" data-key="apple">Apple</div>
          <div data-element="Option" data-key="banana">Banana</div>
        </div>
      </div>
    </div>
  </uni-combobox>`;

/** Opens a dialog or a modal popover around a Combobox. */
async function inside(container: 'dialog' | 'popover') {
  document.body.innerHTML =
    container === 'dialog'
      ? `<uni-dialog id="container">
          <button data-uni-part="dialog-trigger">Open</button>
          <dialog data-uni="dialog">
            <h2 data-element="Title">Order</h2>
            ${COMBOBOX}
          </dialog>
        </uni-dialog>`
      : `<uni-popover id="container" modal>
          <button data-uni-part="popover-trigger">Open</button>
          <div data-uni="popover">
            <h2 data-element="Title">Order</h2>
            ${COMBOBOX}
          </div>
        </uni-popover>`;
  const host = document.querySelector('#container') as HTMLElement & {
    open(): void;
    isOpen: boolean;
  };
  const combobox = document.querySelector('#fruit') as HTMLElement & {
    isOpen: boolean;
  };
  const input = combobox.querySelector('input')!;
  host.open();
  await expect.poll(() => host.isOpen).toBe(true);
  return { host, combobox, input };
}

describe('Escape inside a dialog or a modal popover', () => {
  for (const container of ['dialog', 'popover'] as const) {
    it(`closes a Combobox's list first, in a ${container}`, async () => {
      const { host, combobox, input } = await inside(container);
      await userEvent.click(input);
      await userEvent.keyboard('{ArrowDown}');
      await expect.poll(() => combobox.isOpen).toBe(true);
      await userEvent.keyboard('{Escape}');
      await expect.poll(() => combobox.isOpen).toBe(false);
      expect(host.isOpen).toBe(true);
      await userEvent.keyboard('{Escape}');
      await expect.poll(() => host.isOpen).toBe(false);
    });

    it(`puts a Combobox's typed text back first, in a ${container}`, async () => {
      const { host, combobox, input } = await inside(container);
      await userEvent.click(input);
      await userEvent.keyboard('Apple');
      await userEvent.keyboard('{Enter}');
      await expect.poll(() => input.value).toBe('Apple');
      await userEvent.keyboard('{Backspace}{Backspace}');
      // Typing opens the list; the first Escape closes it.
      if (combobox.isOpen) {
        await userEvent.keyboard('{Escape}');
        await expect.poll(() => combobox.isOpen).toBe(false);
      }
      await userEvent.keyboard('{Escape}');
      await expect.poll(() => input.value).toBe('Apple');
      expect(host.isOpen).toBe(true);
    });
  }
});

const SELECT = `
  <uni-select id="select">
    <div data-uni="select">
      <span data-element="Label">Fruit</span>
      <button data-element="Trigger" type="button">
        <span data-element="Value"></span>
      </button>
      <div data-element="Popover">
        <div data-element="List">
          <div data-element="Option" data-key="apple">Apple</div>
          <div data-element="Option" data-key="banana">Banana</div>
        </div>
      </div>
    </div>
  </uni-select>`;

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

describe('Select closed by a scroll', () => {
  afterEach(() => window.scrollTo(0, 0));

  it('leaves the page where it was scrolled, with focus on the trigger', async () => {
    document.body.innerHTML = `${SELECT}<div style="height: 3000px"></div>`;
    const select = document.querySelector('#select') as HTMLElement & {
      isOpen: boolean;
    };
    const trigger = select.querySelector('button')!;
    trigger.focus();
    await userEvent.keyboard('{ArrowDown}');
    await expect.poll(() => select.isOpen).toBe(true);
    window.scrollTo(0, 1500);
    await expect.poll(() => select.isOpen).toBe(false);
    await frame();
    await frame();
    expect(window.scrollY).toBe(1500);
    expect(document.activeElement).toBe(trigger);
  });
});

describe('Removing the focused option', () => {
  const LISTBOX = `
    <uni-listbox>
      <div data-uni="listbox">
        <span data-element="Label">Fruit</span>
        <div data-element="List">
          <div data-element="Option" data-key="apple">Apple</div>
          <div data-element="Option" data-key="banana">Banana</div>
          <div data-element="Option" data-key="cherry">Cherry</div>
        </div>
      </div>
    </uni-listbox>`;
  const option = (key: string) =>
    document.querySelector<HTMLElement>(`[data-key="${key}"]`)!;

  it('moves focus to the next option in a Listbox', async () => {
    document.body.innerHTML = LISTBOX;
    option('apple').focus();
    await userEvent.keyboard('{ArrowDown}');
    await expect.poll(() => document.activeElement).toBe(option('banana'));
    option('banana').remove();
    await expect.poll(() => document.activeElement).toBe(option('cherry'));
  });

  it('moves focus to the next option in an open Select', async () => {
    document.body.innerHTML = SELECT.replace(
      '<div data-element="Option" data-key="banana">Banana</div>',
      `<div data-element="Option" data-key="banana">Banana</div>
       <div data-element="Option" data-key="cherry">Cherry</div>`,
    );
    const trigger = document.querySelector<HTMLElement>(
      '[data-element="Trigger"]',
    )!;
    trigger.focus();
    await userEvent.keyboard('{Enter}{ArrowDown}');
    await expect.poll(() => document.activeElement).toBe(option('banana'));
    option('banana').remove();
    await expect.poll(() => document.activeElement).toBe(option('cherry'));
  });
});

describe('A value controlled as null', () => {
  it('selects nothing in a Listbox, a Select and a Combobox', async () => {
    document.body.innerHTML = `${SELECT}${COMBOBOX}
      <uni-listbox id="list">
        <div data-uni="listbox">
          <span data-element="Label">Fruit</span>
          <div data-element="List">
            <div data-element="Option" data-key="apple">Apple</div>
          </div>
        </div>
      </uni-listbox>`;
    type WithValue = HTMLElement & { value: readonly string[] | null };
    const hosts = ['#select', '#fruit', '#list'].map(
      (selector) => document.querySelector(selector) as WithValue,
    );
    for (const host of hosts) host.value = ['apple'];
    await frame();
    expect(
      document.querySelectorAll('[data-key="apple"][aria-selected="true"]'),
    ).toHaveLength(3);
    for (const host of hosts) host.value = null;
    await frame();
    expect(
      document.querySelectorAll('[data-key="apple"][aria-selected="true"]'),
    ).toHaveLength(0);
    expect(document.querySelector('#fruit input')).toHaveProperty('value', '');
    expect(
      document.querySelector('#select [data-element="Value"]'),
    ).toHaveProperty('textContent', '');
  });
});

describe('Tab from an open Select inside a dialog or a modal popover', () => {
  for (const container of ['dialog', 'popover'] as const) {
    it(`wraps to the first element in the ${container}`, async () => {
      const panel =
        container === 'dialog'
          ? (inner: string) => `<uni-dialog id="container">
              <button data-uni-part="dialog-trigger">Open</button>
              <dialog data-uni="dialog"><button id="first">First</button>${inner}</dialog>
            </uni-dialog>`
          : (inner: string) => `<uni-popover id="container" modal>
              <button data-uni-part="popover-trigger">Open</button>
              <div data-uni="popover"><button id="first">First</button>${inner}</div>
            </uni-popover>`;
      document.body.innerHTML = `${panel(SELECT)}<button id="after">After</button>`;
      const host = document.querySelector('#container') as HTMLElement & {
        open(): void;
        isOpen: boolean;
      };
      const select = document.querySelector('#select') as HTMLElement & {
        isOpen: boolean;
      };
      host.open();
      await expect.poll(() => host.isOpen).toBe(true);
      select.querySelector<HTMLElement>('[data-element="Trigger"]')!.focus();
      await userEvent.keyboard('{Enter}');
      await expect.poll(() => select.isOpen).toBe(true);
      await userEvent.keyboard('{Tab}');
      await expect.poll(() => select.isOpen).toBe(false);
      await expect.poll(() => document.activeElement?.id).toBe('first');
      expect(host.isOpen).toBe(true);
    });
  }
});

describe('A press on the Combobox wrapper', () => {
  it('keeps the list open', async () => {
    document.body.innerHTML = COMBOBOX.replace(
      '<div data-element="Wrapper">',
      '<div data-element="Wrapper" style="padding: 20px">',
    );
    const combobox = document.querySelector('#fruit') as HTMLElement & {
      isOpen: boolean;
    };
    const input = combobox.querySelector('input')!;
    await userEvent.click(input);
    await userEvent.keyboard('{ArrowDown}');
    await expect.poll(() => combobox.isOpen).toBe(true);
    const wrapper = combobox.querySelector<HTMLElement>(
      '[data-element="Wrapper"]',
    )!;
    await userEvent.click(wrapper, { position: { x: 4, y: 4 } });
    await frame();
    expect(combobox.isOpen).toBe(true);
    expect(document.activeElement).toBe(input);
  });
});

describe('A press outside an open popover or Select', () => {
  /** A button below everything else, which counts its clicks. */
  function outside() {
    const button = document.createElement('button');
    button.textContent = 'Outside';
    button.style.cssText = 'position: fixed; left: 0; bottom: 0';
    document.body.append(button);
    let clicks = 0;
    button.addEventListener('click', () => clicks++);
    return { button, clicks: () => clicks };
  }

  async function popover(attributes = '') {
    document.body.innerHTML = `<uni-popover id="host" ${attributes}>
        <button data-uni-part="popover-trigger">Size</button>
        <div data-uni="popover"><input aria-label="Width" /></div>
      </uni-popover>`;
    const host = document.querySelector('#host') as HTMLElement & {
      open(): void;
      isOpen: boolean;
      shouldBlockOutsidePress: boolean | ((target: Element) => boolean);
    };
    const page = outside();
    host.open();
    await expect.poll(() => host.isOpen).toBe(true);
    return { host, ...page };
  }

  it('is blocked by default', async () => {
    const { host, button, clicks } = await popover();
    await userEvent.click(button);
    await expect.poll(() => host.isOpen).toBe(false);
    expect(clicks()).toBe(0);
  });

  it('acts with block-outside-press="false"', async () => {
    const { host, button, clicks } = await popover(
      'block-outside-press="false"',
    );
    await userEvent.click(button);
    await expect.poll(() => host.isOpen).toBe(false);
    expect(clicks()).toBe(1);
  });

  it('acts where a shouldBlockOutsidePress function returns false', async () => {
    const { host, button, clicks } = await popover();
    host.shouldBlockOutsidePress = (target) => target !== button;
    await userEvent.click(button);
    await expect.poll(() => host.isOpen).toBe(false);
    expect(clicks()).toBe(1);
  });

  it('acts on a Select with block-outside-press="false"', async () => {
    document.body.innerHTML = `<uni-select id="fruit" block-outside-press="false">
        <span data-element="Label">Fruit</span>
        <button data-element="Trigger"><span data-element="Value"></span></button>
        <div data-element="Popover">
          <div data-element="List">
            <div data-element="Option" data-key="apple">Apple</div>
          </div>
        </div>
      </uni-select>`;
    const select = document.querySelector('#fruit') as HTMLElement & {
      open(): void;
      isOpen: boolean;
    };
    const { button, clicks } = outside();
    select.open();
    await expect.poll(() => select.isOpen).toBe(true);
    await userEvent.click(button);
    await expect.poll(() => select.isOpen).toBe(false);
    expect(clicks()).toBe(1);
  });
});
