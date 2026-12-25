/**
 * Tab in an overlay stops where the browser's own Tab does (#610): the same
 * content is walked through once in the page and once in a Dialog, whose Tab
 * is UniAria's. It holds every change of `stepAcross()` and `nextTabStop()`.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';

import './dialog';
import './menu';
import './popover';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The deepest focused element's `data-stop`, in open shadow roots too. */
const at = () => {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active?.getAttribute('data-stop') ?? null;
};

const button = (stop: string) => `<button data-stop="${stop}">${stop}</button>`;

/**
 * Each content: its markup, the shadow roots it gets (by `data-host`), and
 * where Tab stops in it, there and back.
 */
interface Content {
  readonly html: string;
  readonly shadows?: Readonly<
    Record<string, ShadowRootInit & { readonly html: string }>
  >;
  readonly stops: readonly string[];
  readonly back?: readonly string[];
  /** Where the browser's own Tab differs on the way back. */
  readonly ownBack?: readonly string[];
}

const CONTENT: Readonly<Record<string, Content>> = {
  'links with an icon': {
    html: `
      <a href="https://example.com/a" data-stop="link"><svg width="9" height="9"><path d="M0 0h9v9z" /></svg><span>Text</span></a>
      <a href="#b" data-stop="other"><b>Other</b></a><a><i>No link</i></a>`,
    stops: ['link', 'other'],
  },
  'a form whose fields are named as the DOM names things': {
    html: `
      <form><label><input name="parentNode" data-stop="parent" /></label>
        <label><input name="name" data-stop="name" /></label>
        <label><input name="id" data-stop="id" /></label>
        <label><input name="host" data-stop="host" /></label></form>`,
    stops: ['parent', 'name', 'id', 'host'],
  },
  'a disabled fieldset': {
    html: `${button('one')}<fieldset disabled><button>No</button><input /></fieldset>${button('two')}`,
    stops: ['one', 'two'],
  },
  'radio groups with one name': {
    html: `
      <form><input type="radio" name="r" /><input type="radio" name="r" checked data-stop="checked" /></form>
      <form><input type="radio" name="r" data-stop="first" /><input type="radio" name="r" data-stop="last" /></form>
      <input type="radio" name="r" data-stop="alone" />`,
    stops: ['checked', 'first', 'alone'],
    // With none checked, UniAria enters the group at its near end; Chromium
    // goes back to the first radio.
    back: ['alone', 'last', 'checked'],
    ownBack: ['alone', 'first', 'checked'],
  },
  'a radio group whose checked radio is disabled': {
    html: `${button('one')}<form><input type="radio" name="r" data-stop="left" /><input type="radio" name="r" checked disabled /></form>${button('two')}`,
    stops: ['one', 'left', 'two'],
  },
  details: {
    html: `
      <details><summary data-stop="closed">Closed</summary>${button('hidden')}</details>
      <details open><summary data-stop="open">Open</summary>${button('shown')}</details>`,
    stops: ['closed', 'open', 'shown'],
  },
  'a component that delegates focus': {
    html: `${button('one')}<div data-host="x" tabindex="0"></div>${button('two')}`,
    shadows: {
      x: {
        mode: 'open',
        delegatesFocus: true,
        html: button('in') + button('also'),
      },
    },
    stops: ['one', 'in', 'also', 'two'],
  },
  'a component Tab passes over': {
    html: `${button('one')}<div data-host="x" tabindex="-1"></div>${button('two')}`,
    shadows: { x: { mode: 'open', html: button('in') } },
    stops: ['one', 'two'],
  },
  'a component with a disabled fieldset': {
    html: `${button('one')}<div data-host="x"></div>${button('two')}`,
    shadows: {
      x: {
        mode: 'open',
        html: `<fieldset disabled><button>No</button></fieldset>${button('in')}`,
      },
    },
    stops: ['one', 'in', 'two'],
  },
  'components with radio groups of one name': {
    html: `<div data-host="x"></div><div data-host="y"></div>`,
    shadows: {
      x: {
        mode: 'open',
        html: `<input type="radio" name="r" /><input type="radio" name="r" checked data-stop="x" />`,
      },
      y: {
        mode: 'open',
        html: `<input type="radio" name="r" data-stop="y" />`,
      },
    },
    stops: ['x', 'y'],
  },
  'a slotted summary': {
    html: `<div data-host="x"><summary data-stop="slotted">S</summary></div>${button('two')}`,
    shadows: {
      x: {
        mode: 'open',
        html: `<details open><summary data-stop="own">O</summary><slot></slot></details>`,
      },
    },
    stops: ['own', 'two'],
  },
  'links and slots in a component': {
    html: `<div data-host="x"><a href="#s" data-stop="slotted"><b>S</b></a></div>${button('two')}`,
    shadows: {
      x: {
        mode: 'open',
        html: `<a href="https://example.com/" data-stop="own"><b>Own</b></a><slot></slot>${button('end')}`,
      },
    },
    stops: ['own', 'slotted', 'end', 'two'],
  },
};

function fill(place: Element, { html, shadows = {} }: Content) {
  place.innerHTML = `${button('start')}${html}${button('stop')}`;
  for (const [name, { html: inner, ...init }] of Object.entries(shadows)) {
    place.querySelector(`[data-host="${name}"]`)!.attachShadow(init).innerHTML =
      inner;
  }
}

async function walk(count: number, isBackward: boolean) {
  const seen: (string | null)[] = [];
  for (let step = 0; step < count; step++) {
    await keyboard.tab({ isBackward });
    seen.push(at());
  }
  return seen;
}

type Popover = HTMLElement & { readonly isOpen: boolean; open(): void };

const isChromium = /Chrome\//.test(navigator.userAgent);

describe.each(Object.entries(CONTENT))('%s', (_name, content) => {
  const { stops, back = [...stops].reverse() } = content;
  const { ownBack = back } = content;
  const there = [...stops, 'stop'];
  const andBack = [...back, 'start'];

  // WebKit and Firefox leave links and buttons out on some systems.
  it.runIf(isChromium)('with the browser’s own Tab', async () => {
    fill(document.body, content);
    document.querySelector<HTMLElement>('[data-stop="start"]')!.focus();
    expect(await walk(there.length, false)).toEqual(there);
    expect(await walk(andBack.length, true)).toEqual([...ownBack, 'start']);
  });

  it('in a dialog', async () => {
    document.body.innerHTML = `<uni-dialog><dialog data-uni="dialog" aria-label="Content"></dialog></uni-dialog>`;
    const host = document.querySelector('uni-dialog') as HTMLElement & {
      open(): void;
    };
    fill(document.querySelector('dialog')!, content);
    host.open();
    await pause(100);
    document.querySelector<HTMLElement>('[data-stop="start"]')!.focus();
    expect(await walk(there.length + 1, false)).toEqual([...there, 'start']);
    expect(await walk(1, true)).toEqual(['stop']);
    expect(await walk(andBack.length, true)).toEqual(andBack);
  });
});

it('Tab goes on past content of a closed shadow root around the dialog', async () => {
  document.body.innerHTML = `<div id="host">${button('slotted')}</div>`;
  const root = document
    .querySelector('#host')!
    .attachShadow({ mode: 'closed' });
  root.innerHTML = `<uni-dialog><dialog data-uni="dialog" aria-label="Content">${button('one')}<slot></slot>${button('two')}</dialog></uni-dialog>`;
  (root.querySelector('uni-dialog') as HTMLElement & { open(): void }).open();
  await pause(100);
  const inside = () => root.activeElement?.getAttribute('data-stop') ?? null;
  root.querySelector<HTMLElement>('[data-stop="one"]')!.focus();
  const seen: (string | null)[] = [];
  for (let step = 0; step < 3; step++) {
    await keyboard.tab();
    seen.push(inside());
  }
  expect(seen).toEqual(['two', 'one', 'two']);
});

it('Tab from a menu goes past the component that is its trigger', async () => {
  document.body.innerHTML = `
    <uni-menu id="menu"><div data-uni-part="menu-trigger" tabindex="0" id="trigger"></div>
      <div data-uni="menu"><div data-element="List">
        <div data-element="Item" data-key="a">Rename</div>
      </div></div></uni-menu>${button('next')}`;
  const trigger = document.querySelector<HTMLElement>('#trigger')!;
  trigger.attachShadow({ mode: 'open' }).innerHTML = button('in the trigger');
  const menu = document.querySelector('#menu') as HTMLElement & {
    open(): void;
    isOpen: boolean;
  };
  trigger.focus();
  menu.open();
  await expect
    .poll(() => document.activeElement?.getAttribute('data-key'))
    .toBe('a');
  await keyboard.tab();
  expect(at()).toBe('next');
});

it('a popover in a shadow root stays open as focus goes to what it slots', async () => {
  document.body.innerHTML = `<div id="host">${button('slotted')}</div>`;
  const root = document.querySelector('#host')!.attachShadow({ mode: 'open' });
  root.innerHTML = `<uni-popover non-modal><button data-uni-part="popover-trigger">Open</button>
    <div data-uni="popover" aria-label="More">${button('own')}<slot></slot></div></uni-popover>`;
  const popover = root.querySelector('uni-popover') as HTMLElement & {
    isOpen: boolean;
  };
  await pointer.click(root.querySelector('button')!);
  await expect.poll(() => popover.isOpen).toBe(true);
  await pause(100);
  root.querySelector<HTMLElement>('[data-stop="own"]')!.focus();
  document.querySelector<HTMLElement>('[data-stop="slotted"]')!.focus();
  await pause(100);
  expect(popover.isOpen).toBe(true);
  expect(at()).toBe('slotted');
});

it('Tab out of a popover goes past the component that is its trigger', async () => {
  document.body.innerHTML = `
    <uni-popover non-modal><div data-uni-part="popover-trigger" tabindex="0" id="trigger"></div>
      ${button('next')}
      <div data-uni="popover" aria-label="More">${button('own')}</div></uni-popover>`;
  const trigger = document.querySelector<HTMLElement>('#trigger')!;
  trigger.attachShadow({ mode: 'open' }).innerHTML = button('in the trigger');
  const popover = document.querySelector('uni-popover') as Popover;
  trigger.focus();
  popover.open();
  await expect.poll(() => popover.isOpen).toBe(true);
  await pause(100);
  document.querySelector<HTMLElement>('[data-stop="own"]')!.focus();
  await keyboard.tab();
  expect(at()).toBe('next');
});

it('a popover stays open as focus goes to what one over it slots', async () => {
  document.body.innerHTML = `<div id="host">${button('slotted')}</div>`;
  const root = document.querySelector('#host')!.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <uni-popover non-modal><div data-uni="popover" aria-label="First">${button('first')}</div></uni-popover>
    <uni-popover non-modal dismissable="false"><div data-uni="popover" aria-label="Second"><slot></slot></div></uni-popover>`;
  const popovers = [...root.querySelectorAll<Popover>('uni-popover')];
  for (const popover of popovers) {
    popover.open();
    await expect.poll(() => popover.isOpen).toBe(true);
    await pause(50);
  }
  root.querySelector<HTMLElement>('[data-stop="first"]')!.focus();
  document.querySelector<HTMLElement>('[data-stop="slotted"]')!.focus();
  await pause(100);
  expect(popovers.map(({ isOpen }) => isOpen)).toEqual([true, true]);
});
