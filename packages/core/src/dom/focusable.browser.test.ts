import { afterEach, describe, expect, it } from 'vitest';

import {
  createLeave,
  firstFocusable,
  focusableWalker,
  holdsFocus,
  isFocusable,
  isTabbable,
  lastFocusable,
  nextTabStop,
  passingFocus,
  settleFocus,
} from './focusable';

function render(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.append(root);
  return root;
}

/** Ids of every element the walker visits, in order. */
function walk(root: Element, isTabbableOnly = true): string[] {
  const walker = focusableWalker(root, { isTabbable: isTabbableOnly });
  const ids: string[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    ids.push((node as Element).id);
  }
  return ids;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('focusable and tabbable', () => {
  it('skips what Tab never reaches', () => {
    const root = render(`
      <button id="a">A</button>
      <button id="minus" tabindex="-1">-1</button>
      <button id="disabled" disabled>Disabled</button>
      <button id="hidden" hidden>Hidden</button>
      <button id="none" style="display: none">None</button>
      <button id="invisible" style="visibility: hidden">Invisible</button>
      <button id="collapsed" style="visibility: collapse">Collapsed</button>
      <div style="display: none"><button id="in-none">In none</button></div>
      <div inert><button id="inert">Inert</button></div>
      <div id="editable" contenteditable>Editable</div>
      <div id="plain" contenteditable="plaintext-only">Plain</div>
      <div id="not-editable" contenteditable="false">Not editable</div>
      <input id="hidden-input" type="hidden" />
      <a id="link" href="#">Link</a>
      <a id="anchor">No href</a>
      <div id="zero" tabindex="0">Zero</div>
    `);
    expect(walk(root)).toEqual(['a', 'editable', 'plain', 'link', 'zero']);
    expect(walk(root, false)).toEqual([
      'a',
      'minus',
      'editable',
      'plain',
      'link',
      'zero',
    ]);
    expect(isFocusable(root.querySelector('#minus')!)).toBe(true);
    expect(isTabbable(root.querySelector('#minus')!)).toBe(false);
  });

  it('reaches only the summary of a closed details', () => {
    const root = render(`
      <details id="closed"><summary id="summary">More</summary><button id="inside">In</button></details>
      <details open><summary id="open-summary">Open</summary><button id="shown">In</button></details>
    `);
    expect(walk(root)).toEqual(['summary', 'open-summary', 'shown']);
  });

  it('stops once per radio group: the checked radio, or the first', () => {
    // React Aria's FocusScope.test.js, "skips radio buttons that are in the
    // same group and are not the selectable one forwards".
    const root = render(`
      <button id="button1">1</button>
      <form>
        <input type="radio" id="huey" name="drone" checked />
        <input type="radio" id="dewey" name="drone" />
        <button id="button2">2</button>
        <input type="radio" id="louie" name="drone" />
        <input type="radio" id="larry" name="ship" />
        <input type="radio" id="moe" name="ship" />
        <button id="button3">3</button>
        <input type="radio" id="curly" name="ship" />
      </form>
      <button id="button4">4</button>
    `);
    expect(walk(root)).toEqual([
      'button1',
      'huey',
      'button2',
      'larry',
      'button3',
      'curly',
      'button4',
    ]);
  });

  it('resolves radio groups outside a form, and a form with one radio', () => {
    const root = render(`
      <input type="radio" id="a1" name="loose" />
      <input type="radio" id="a2" name="loose" checked />
      <form><input type="radio" id="only" name="single" /></form>
    `);
    expect(walk(root)).toEqual(['a2', 'only']);
  });

  it('walks from an element, skipping its contents', () => {
    const root = render(`
      <div id="group" tabindex="-1"><button id="in">In</button></div>
      <button id="after">After</button>
    `);
    const group = root.querySelector('#group')!;
    const walker = focusableWalker(root, { from: group });
    expect((walker.nextNode() as Element).id).toBe('after');
  });

  it('finds the first and last, with an accept filter', () => {
    const root = render(`
      <button id="a">A</button>
      <div><button id="b">B</button><button id="c">C</button></div>
    `);
    expect(firstFocusable(root)?.id).toBe('a');
    expect(lastFocusable(root)?.id).toBe('c');
    expect(
      lastFocusable(root, { accept: (element) => element.id !== 'c' })?.id,
    ).toBe('b');
    expect(firstFocusable(render('<p>Nothing</p>'))).toBeNull();
  });
});

it('nextTabStop goes through shadow roots and slots, both ways', () => {
  const root = render(`
    <button id="a"></button>
    <div id="host"><button id="s1"></button><i slot="none"><button></button></i>
      <button id="s2"></button></div>
    <div inert><button></button></div>
    <button id="z"></button>`);
  const shadow = root.querySelector('#host')!.attachShadow({ mode: 'open' });
  shadow.innerHTML = `<button id="h1"></button><div id="deep"><slot></slot></div>
    <slot name="empty"><button id="fallback"></button></slot>`;
  shadow.querySelector('#deep')!.attachShadow({ mode: 'open' }).innerHTML =
    '<button id="d1"></button><slot></slot><button id="d2"></button>';
  const order = ['a', 'h1', 'd1', 's1', 's2', 'd2', 'fallback', 'z'];
  const walk = (isBackward: boolean) => {
    const ids: string[] = [];
    let at = nextTabStop(root, null, { isBackward });
    for (; at; at = nextTabStop(root, at, { isBackward })) ids.push(at.id);
    return ids;
  };
  expect(walk(false)).toEqual(order);
  expect(walk(true)).toEqual([...order].reverse());
  const z = root.querySelector('#z')!;
  expect(nextTabStop(root, z, { isWrapping: true })?.id).toBe('a');
  expect(
    nextTabStop(root, z, { isWrapping: true, accept: ({ id }) => id === 's2' })
      ?.id,
  ).toBe('s2');
  // Around once, and nothing else there.
  expect(
    nextTabStop(root, z, { isWrapping: true, accept: ({ id }) => id === 'z' }),
  ).toBeNull();
});

it('nextTabStop follows two slots, and the order a script assigned', () => {
  const root = render(
    '<div id="host"><button id="b1" slot="b"></button><button id="a1"></button><button id="b2" slot="b"></button><button id="a2"></button></div>',
  );
  const walk = (isBackward: boolean) => {
    const ids: string[] = [];
    let at = nextTabStop(root, null, { isBackward });
    for (; at; at = nextTabStop(root, at, { isBackward })) ids.push(at.id);
    return ids;
  };
  const host = root.querySelector('#host')!;
  host.attachShadow({ mode: 'open' }).innerHTML =
    '<slot></slot><slot name="b"></slot>';
  expect(walk(false)).toEqual(['a1', 'a2', 'b1', 'b2']);
  expect(walk(true)).toEqual(['b2', 'b1', 'a2', 'a1']);

  root.innerHTML =
    '<div id="host"><button id="one"></button><button id="two"></button></div>';
  const manual = root.querySelector('#host')!;
  const slot = document.createElement('slot');
  manual.attachShadow({ mode: 'open', slotAssignment: 'manual' }).append(slot);
  slot.assign(...[...manual.children].reverse());
  const shown = slot.assignedElements().map(({ id }) => id);
  expect(walk(false)).toEqual(shown);
  // As on screen, on purpose: Chromium's own Tab follows the markup here.
  expect(walk(true)).toEqual([...shown].reverse());
});

it('nextTabStop goes on past a link and a form that has a field named host', () => {
  const root = render(`
    <a id="l" href="https://example.com/"><b>Icon</b></a>
    <form id="f"><label><input id="p" name="port" /></label>
      <label><input id="h" name="host" /></label></form>
    <a><b>No link</b></a><button id="z"></button>`);
  const order = ['l', 'p', 'h', 'z'];
  for (const isBackward of [false, true]) {
    const expected = isBackward ? [...order].reverse() : order;
    const seen: (string | undefined)[] = [];
    let from: Element | null = null;
    for (let step = 0; step < 5; step++) {
      from = nextTabStop(root, from, { isBackward, isWrapping: true });
      seen.push(from?.id);
    }
    expect(seen).toEqual([...expected, expected[0]]);
  }
});

it('nextTabStop takes radios of one name in two forms as two groups', () => {
  const root = render(`
    <form><input type="radio" name="x" id="a" /></form><button id="m"></button>
    <form><input type="radio" name="x" id="b" /></form>`);
  const [a, b] = ['#a', '#b'].map((id) => root.querySelector(id)!);
  expect(nextTabStop(root, b!, { isWrapping: true })?.id).toBe('a');
  expect(
    nextTabStop(root, a!, { isBackward: true, isWrapping: true })?.id,
  ).toBe('b');
});

it('nextTabStop takes any radio when it looks for what a script can focus', () => {
  const root = render(`
    <input type="radio" name="x" id="a" tabindex="-1" />
    <input type="radio" name="x" id="b" tabindex="-1" checked />`);
  expect(nextTabStop(root, null)).toBe(null);
  expect(nextTabStop(root, null, { isTabbable: false })?.id).toBe('a');
});

describe('holdsFocus', () => {
  /** What `holdsFocus(root)` says while each `focusout` runs. */
  function answers(root: HTMLElement): boolean[] {
    const seen: boolean[] = [];
    root.addEventListener('focusout', () => seen.push(holdsFocus(root)));
    return seen;
  }

  it('is false as focus moves on, and true as only the window loses it', () => {
    const root = render('<div id="field"><input id="input" /></div>');
    const other = document.createElement('button');
    document.body.append(other);
    const field = root.querySelector<HTMLElement>('#field')!;
    const input = root.querySelector<HTMLElement>('#input')!;
    const seen = answers(field);
    input.focus();
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    other.focus();
    input.focus();
    input.blur();
    expect(seen).toEqual([true, false, false]);
  });

  it('sees focus in a shadow root, where the document has the host', () => {
    const host = render('');
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<div><input /></div><button>Beside</button>';
    const field = shadow.querySelector('div')!;
    const input = shadow.querySelector('input')!;
    const seen = answers(field);
    input.focus();
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    shadow.querySelector('button')!.focus();
    expect(seen).toEqual([true, false]);
  });
});

describe('createLeave', () => {
  /** An input that leaves through `createLeave()`, and what it did. */
  function field() {
    const root = render('<input id="input" /><button id="other">B</button>');
    const input = root.querySelector<HTMLElement>('#input')!;
    let stop: (() => void) | void;
    const leave = createLeave({
      effect: (run) => void (stop = run()),
      batch: (run) => run(),
    });
    let left = 0;
    input.addEventListener('focusout', () =>
      leave(
        input,
        () => holdsFocus(input),
        () => left++,
      ),
    );
    input.focus();
    return {
      input,
      left: () => left,
      stop: () => stop?.(),
      /** Only the window loses focus: the browser tells the input. */
      goAway: () =>
        input.dispatchEvent(new FocusEvent('focusout', { bubbles: true })),
      comeBack: () => window.dispatchEvent(new FocusEvent('focus')),
      /** A script moves focus while the window is away: no event. */
      moveSilently: () => {
        const silence = (event: Event) => event.stopImmediatePropagation();
        window.addEventListener('focusout', silence, true);
        root.querySelector<HTMLElement>('#other')!.focus();
        window.removeEventListener('focusout', silence, true);
      },
    };
  }

  it('leaves at once as focus moves on', () => {
    const { input, left } = field();
    input.blur();
    expect(left()).toBe(1);
  });

  it('leaves nothing as the person goes away and comes back', () => {
    const { input, left, goAway, comeBack } = field();
    goAway();
    comeBack();
    expect(left()).toBe(0);
    // And only once as they leave it then.
    input.blur();
    comeBack();
    expect(left()).toBe(1);
  });

  it('leaves once the window is back, when a script moved focus', () => {
    const { left, goAway, moveSilently, comeBack } = field();
    goAway();
    moveSilently();
    expect(left()).toBe(0);
    comeBack();
    comeBack();
    expect(left()).toBe(1);
  });

  it('forgets an element that left the page, and a stopped component', () => {
    const removed = field();
    removed.goAway();
    removed.moveSilently();
    removed.input.remove();
    removed.comeBack();
    expect(removed.left()).toBe(0);
    const stopped = field();
    stopped.goAway();
    stopped.moveSilently();
    stopped.stop();
    stopped.comeBack();
    expect(stopped.left()).toBe(0);
  });
});

describe('passingFocus', () => {
  it('takes focus as passing only when it came and went in one opening', () => {
    const focus = passingFocus(() => document);
    // The person was here before the layer opened.
    focus.arrive();
    settleFocus(document, () => expect(focus.isPassing()).toBe(false));
    // The layer passes it.
    settleFocus(document, () => {
      focus.arrive();
      expect(focus.isPassing()).toBe(true);
    });
    // The layer gave it focus: the person leaves it later, or another layer
    // opens over it.
    expect(focus.isPassing()).toBe(false);
    settleFocus(document, () => expect(focus.isPassing()).toBe(false));
  });

  it('takes a layer that opens inside another as the same opening', () => {
    const focus = passingFocus(() => document);
    settleFocus(document, () => {
      settleFocus(document, () => focus.arrive());
      expect(focus.isPassing()).toBe(true);
    });
    expect(focus.isPassing()).toBe(false);
  });

  it('ends with the opening, also when that throws', () => {
    const focus = passingFocus(() => document);
    expect(() =>
      settleFocus(document, () => {
        focus.arrive();
        throw new Error('no dialog');
      }),
    ).toThrow('no dialog');
    expect(focus.isPassing()).toBe(false);
  });
});
