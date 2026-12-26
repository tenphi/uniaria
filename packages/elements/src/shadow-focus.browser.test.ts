/**
 * Overlays in a shadow root: the document's `activeElement` is the host
 * there, so what keeps and returns focus must look inside (#602).
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';

import './dialog';
import './drawer';
import './form';
import './menu';
import './popover';
import './select';
import './text-field';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

type Overlay = HTMLElement & { open(): void; close(): void; isOpen: boolean };

const KINDS = ['dialog', 'drawer', 'popover'] as const;

const overlay = (kind: string, content: string, id = 'overlay') => {
  const tag = kind === 'popover' ? 'div' : 'dialog';
  return `
    <uni-${kind} id="${id}" ${kind === 'popover' ? 'modal' : ''}>
      <button data-uni-part="${kind}-trigger" id="${id}-trigger">Open</button>
      <${tag} data-uni="${kind}" id="${id}-root" aria-label="Session">
        ${content}
      </${tag}>
    </uni-${kind}>`;
};

const TWO = '<button id="first">First</button><button id="last">Last</button>';

/** Puts `html` in a shadow root between two buttons of the page. */
function inShadow(html: string) {
  document.body.innerHTML =
    '<button id="before">Before</button><div id="host"></div><button id="after">After</button>';
  const root = document.querySelector('#host')!.attachShadow({ mode: 'open' });
  root.innerHTML = html;
  const find = <T extends HTMLElement>(id: string) =>
    root.querySelector<T>(`#${id}`)!;
  return {
    root,
    find,
    overlay: (id = 'overlay') => find<Overlay>(id),
    /** The focused element's id, as the shadow root sees it. */
    focused: () => root.activeElement?.id ?? null,
  };
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * How often focus moves in `ms`, in the page and in its shadow root: what
 * moves inside the root is heard nowhere above it.
 */
async function moves(ms = 300): Promise<number> {
  const seen = new Set<Event>();
  const onFocusIn = (event: Event) => void seen.add(event);
  const places = [document, document.querySelector('#host')!.shadowRoot!];
  for (const place of places) {
    place.addEventListener('focusin', onFocusIn, true);
  }
  await pause(ms);
  for (const place of places) {
    place.removeEventListener('focusin', onFocusIn, true);
  }
  return seen.size;
}

it.each(KINDS)('an open %s leaves focus where it is', async (kind) => {
  for (const [content, id] of [
    [TWO, null],
    [TWO.replace('id="last"', 'id="last" data-autofocus'), 'last'],
  ] as const) {
    const { overlay: element, focused } = inShadow(overlay(kind, content));
    element().open();
    await expect.poll(() => element().isOpen).toBe(true);
    await expect.poll(focused).not.toBeNull();
    await pause(100);
    const at = focused();
    if (id) expect(at).toBe(id);
    expect(await moves()).toBe(0);
    expect(focused()).toBe(at);
  }
});

it.each(KINDS)('Tab goes round in a %s, at both ends', async (kind) => {
  const { find, ...page } = inShadow(
    overlay(kind, `${TWO}<button id="third">Third</button>`),
  );
  await pointer.click(find('overlay-trigger'));
  await expect.poll(() => page.overlay().isOpen).toBe(true);
  await pause(100);
  find('first').focus();
  for (const id of ['last', 'third', 'first']) {
    await keyboard.tab();
    expect(page.focused()).toBe(id);
  }
  for (const id of ['third', 'last', 'first']) {
    await keyboard.tab({ isBackward: true });
    expect(page.focused()).toBe(id);
  }
});

it.each(KINDS)('focus lost in a %s comes back in it', async (kind) => {
  const { find, overlay: element, focused } = inShadow(overlay(kind, TWO));
  element().open();
  await expect.poll(() => element().isOpen).toBe(true);
  await pause(100);
  find('last').focus();
  find('last').blur();
  await expect.poll(focused).toBe('last');
  find('last').remove();
  await expect.poll(focused).toBe('first');
});

it.each(KINDS)(
  'focus goes back to where it was when a %s closes',
  async (kind) => {
    const page = inShadow(
      `<button id="other">Other</button>${overlay(kind, TWO)}`,
    );
    const { find, focused } = page;
    await pointer.click(find('overlay-trigger'));
    await expect.poll(() => page.overlay().isOpen).toBe(true);
    await pause(100);
    await keyboard.press('Escape');
    await expect.poll(focused).toBe('overlay-trigger');
    await pause(100);
    expect(focused()).toBe('overlay-trigger');
    // Without a trigger: to the button in the shadow root that had it.
    find('overlay-trigger').remove();
    find('other').focus();
    page.overlay().open();
    await expect.poll(() => page.overlay().isOpen).toBe(true);
    await pause(100);
    await keyboard.press('Escape');
    await expect.poll(focused).toBe('other');
  },
);

it('a dialog over a dialog keeps focus, and gives it back', async () => {
  const page = inShadow(
    overlay(
      'dialog',
      `${TWO}${overlay('dialog', '<button id="in">In</button>', 'inner')}`,
    ),
  );
  page.overlay().open();
  await expect.poll(() => page.overlay().isOpen).toBe(true);
  await pause(100);
  await pointer.click(page.find('inner-trigger'));
  await expect.poll(() => page.overlay('inner').isOpen).toBe(true);
  await pause(100);
  expect(await moves()).toBe(0);
  await keyboard.press('Tab');
  expect(page.focused()).toBe('in');
  await keyboard.press('Tab');
  expect(page.focused()).toBe('in');
  await keyboard.press('Escape');
  await expect.poll(page.focused).toBe('inner-trigger');
  expect(page.overlay().isOpen).toBe(true);
});

it('a dialog that opens on a required field checks nothing', async () => {
  const page = inShadow(
    overlay(
      'dialog',
      `<uni-form><form data-uni="form">
        <uni-text-field name="code" required id="code">
          <div data-uni="text-field">
            <label data-element="Label">Code</label>
            <input data-element="Input" id="input" />
          </div>
        </uni-text-field>
      </form></uni-form>`,
    ),
  );
  page.overlay().open();
  await expect.poll(() => page.overlay().isOpen).toBe(true);
  await pause(300);
  expect(page.find('input').getAttribute('aria-invalid')).toBeNull();
});

it.each(KINDS)(
  'a %s of the page keeps focus in a shadow root inside it',
  async (kind) => {
    document.body.innerHTML = overlay(
      kind,
      '<button id="first">First</button><div id="host"></div>',
    );
    const root = document
      .querySelector('#host')!
      .attachShadow({ mode: 'open' });
    root.innerHTML = '<button>One</button><button>Two</button>';
    const two = root.querySelectorAll('button')[1]!;
    document.querySelector<Overlay>('#overlay')!.open();
    await pause(150);
    two.focus();
    expect(await moves()).toBe(0);
    two.blur();
    await expect.poll(() => root.activeElement).toBe(two);
  },
);

it('Tab leaves a popover for what follows its trigger, in the shadow root and out of it', async () => {
  for (const [after, id] of [
    ['<button id="next">Next</button>', 'next'],
    ['', null],
  ] as const) {
    const page = inShadow(
      overlay('popover', '<button id="in">In</button>').replace(
        'modal',
        'non-modal',
      ) + after,
    );
    await pointer.click(page.find('overlay-trigger'));
    await expect.poll(() => page.overlay().isOpen).toBe(true);
    await pause(100);
    page.find('in').focus();
    await keyboard.press('Tab');
    expect(id ? page.focused() : document.activeElement?.id).toBe(
      id ?? 'after',
    );
  }
});

const LISTS = [
  [
    'menu',
    `<uni-menu id="overlay">
      <button data-uni-part="menu-trigger" id="trigger">Actions</button>
      <div data-uni="menu"><div data-element="List">
        <div data-element="Item" data-key="a">Rename</div>
        <div data-element="Item" data-key="b">Delete</div>
      </div></div>
    </uni-menu>`,
  ],
  [
    'select',
    `<uni-select id="overlay"><div data-uni="select">
      <span data-element="Label">Region</span>
      <button data-element="Trigger" id="trigger"><span data-element="Value"></span></button>
      <div data-element="Popover"><div data-element="List">
        <div data-element="Option" data-key="a">Frankfurt</div>
        <div data-element="Option" data-key="b">Virginia</div>
      </div></div>
    </div></uni-select>`,
  ],
] as const;

it.each(LISTS)(
  'a %s takes focus and gives it back to its trigger',
  async (_, html) => {
    const page = inShadow(html);
    const key = () => page.root.activeElement?.getAttribute('data-key');
    page.find('trigger').focus();
    for (const end of ['Escape', 'Enter']) {
      await keyboard.press('ArrowDown');
      await expect.poll(key).toBe('a');
      expect(await moves(150)).toBe(0);
      await keyboard.press('ArrowDown');
      expect(key()).toBe('b');
      await keyboard.press(end);
      await expect.poll(() => page.overlay().isOpen).toBe(false);
      await expect.poll(page.focused).toBe('trigger');
    }
  },
);

it('a shadow root inside another one: focus that leaves for the outer one comes back', async () => {
  for (const kind of ['popover', 'drawer'] as const) {
    const outer = inShadow(
      '<button id="app">App</button><div id="inner"></div>',
    );
    const inner = outer.find('inner').attachShadow({ mode: 'open' });
    inner.innerHTML = overlay(kind, TWO);
    const element = inner.querySelector<Overlay>('#overlay')!;
    element.open();
    await expect.poll(() => element.isOpen).toBe(true);
    await pause(100);
    inner.querySelector<HTMLElement>('#last')!.focus();
    // Inert under a modal dialog, but not under a popover. At once, as in the
    // light DOM.
    outer.find('app').focus();
    expect(inner.activeElement?.id).toBe('last');
    expect(await moves()).toBe(0);
  }
});

/** The focused element's id, inside whichever open shadow root it is. */
const deepId = () => {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active?.id ?? null;
};

it.each(LISTS)(
  'Tab from an open %s in a shadow root inside a dialog goes on past its host',
  async (_, html) => {
    document.body.innerHTML = overlay(
      'dialog',
      '<button id="a">A</button><button id="b">B</button><div id="host"></div><button id="y">Y</button><button id="z">Z</button>',
      'outer',
    );
    const root = document
      .querySelector('#host')!
      .attachShadow({ mode: 'open' });
    root.innerHTML = html;
    document.querySelector<Overlay>('#outer')!.open();
    await pause(150);
    for (const [isBackward, id] of [
      [false, 'y'],
      [true, 'b'],
    ] as const) {
      root.querySelector<HTMLElement>('#trigger')!.focus();
      await keyboard.press('ArrowDown');
      await expect
        .poll(() => root.querySelector<Overlay>('#overlay')!.isOpen)
        .toBe(true);
      await pause(100);
      await keyboard.tab({ isBackward });
      expect(deepId()).toBe(id);
    }
  },
);

it('Tab in a popover of a shadow root reaches each web component in it', async () => {
  for (const [first, last] of [
    ['<button id="in">In</button>', '<div class="part"></div>'],
    ['<div class="part"></div>', '<div class="part"></div>'],
  ]) {
    const page = inShadow(
      `${overlay('popover', first! + last!).replace('modal', 'non-modal')}<button id="next">Next</button>`,
    );
    page.root.querySelectorAll('.part').forEach((part, index) => {
      part.attachShadow({ mode: 'open' }).innerHTML =
        `<button id="part-${index}">Part</button>`;
    });
    await pointer.click(page.find('overlay-trigger'));
    await expect.poll(() => page.overlay().isOpen).toBe(true);
    await pause(100);
    const ids = first!.includes('button')
      ? ['in', 'part-0']
      : ['part-0', 'part-1'];
    for (const id of ids) {
      await keyboard.tab();
      expect(deepId()).toBe(id);
      expect(page.overlay().isOpen).toBe(true);
    }
  }
});

it.each(['dialog', 'drawer'])(
  'a %s in a closed shadow root leaves focus where it is',
  async (kind) => {
    document.body.innerHTML = '<div id="host"></div>';
    const root = document
      .querySelector('#host')!
      .attachShadow({ mode: 'closed' });
    root.innerHTML = overlay(kind, TWO);
    root.querySelector<Overlay>('#overlay')!.open();
    await pause(150);
    let count = 0;
    root.addEventListener('focusin', () => count++);
    await pause(300);
    expect(count).toBe(0);
    root.querySelector<HTMLElement>('#last')!.focus();
    await keyboard.tab();
    expect(root.activeElement?.id).toBe('first');
  },
);

/** Presses Tab, and tells where focus went each time. */
async function tabs(times: number, isBackward = false) {
  const seen: (string | null)[] = [];
  for (let time = 0; time < times; time++) {
    await keyboard.tab({ isBackward });
    seen.push(deepId());
  }
  return seen;
}

it.each(KINDS)(
  'Tab in a %s visits what comes through a slot, and focus there stays (#610)',
  async (kind) => {
    const { find, ...page } = inShadow(
      overlay(
        kind,
        '<button id="own">Own</button><slot></slot><button id="end">End</button>',
      ),
    );
    const host = document.querySelector('#host')!;
    host.innerHTML = '<button id="a">A</button><button id="b">B</button>';
    page.overlay().open();
    await expect.poll(() => page.overlay().isOpen).toBe(true);
    await pause(100);
    host.querySelector<HTMLElement>('#b')!.focus();
    expect(await moves()).toBe(0);
    expect(deepId()).toBe('b');
    find('own').focus();
    expect(await tabs(4)).toEqual(['a', 'b', 'end', 'own']);
    expect(await tabs(4, true)).toEqual(['end', 'b', 'a', 'own']);
    // Gone, focus comes back inside.
    host.querySelector<HTMLElement>('#a')!.focus();
    host.replaceChildren();
    await expect.poll(deepId).toBe('own');
  },
);

it.each(KINDS)(
  'Tab in a %s visits the controls of a shadow root inside it (#610)',
  async (kind) => {
    document.body.innerHTML = overlay(
      kind,
      '<button id="first">First</button><div id="host"><button id="lost">Not slotted</button></div><button id="end">End</button>',
    );
    const root = document
      .querySelector('#host')!
      .attachShadow({ mode: 'open' });
    root.innerHTML = `
      <button id="one">One</button>
      <input type="radio" name="r" id="r1" /><input type="radio" name="r" id="r2" />
      <div inert><button>Inert</button></div>
      <button id="two" disabled>Two</button><button id="three">Three</button>`;
    document.querySelector<Overlay>('#overlay')!.open();
    await pause(150);
    document.querySelector<HTMLElement>('#first')!.focus();
    expect(await tabs(5)).toEqual(['one', 'r1', 'three', 'end', 'first']);
    expect(await tabs(5, true)).toEqual(['end', 'three', 'r2', 'one', 'first']);
  },
);

it('Tab leaves a popover for the shadow root that follows its trigger (#610)', async () => {
  document.body.innerHTML = `${overlay(
    'popover',
    '<button id="in">In</button><div id="inner"></div>',
  ).replace('modal', 'non-modal')}<div id="host"></div>`;
  const inner = document
    .querySelector('#inner')!
    .attachShadow({ mode: 'open' });
  inner.innerHTML =
    '<button id="one">One</button><button id="two">Two</button>';
  const host = document.querySelector('#host')!.attachShadow({ mode: 'open' });
  host.innerHTML = '<button id="next">Next</button>';
  await pointer.click(document.querySelector('#overlay-trigger')!);
  await pause(150);
  document.querySelector<HTMLElement>('#in')!.focus();
  expect(await tabs(3)).toEqual(['one', 'two', 'next']);
});

it.each(LISTS)(
  'Tab from an open %s goes on past its trigger, out of the shadow root (#610)',
  async (_, html) => {
    const page = inShadow(html);
    page.find('trigger').focus();
    await keyboard.press('ArrowDown');
    await expect.poll(() => page.overlay().isOpen).toBe(true);
    await pause(100);
    expect(await tabs(1)).toEqual(['after']);
    await expect.poll(() => page.overlay().isOpen).toBe(false);
    page.find('trigger').focus();
    await keyboard.press('ArrowDown');
    await pause(100);
    expect(await tabs(1, true)).toEqual(['before']);
  },
);
