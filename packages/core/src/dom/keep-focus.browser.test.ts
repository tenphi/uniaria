import { afterEach, describe, expect, it } from 'vitest';

import { keepFocus } from './keep-focus';
import { isRestoringFocus } from './restore-focus';

const stops: (() => void)[] = [];

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve));
const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Starts keeping focus, and stops after the test. */
function keep(target: () => HTMLElement | null | undefined) {
  const stop = keepFocus(target);
  stops.push(stop);
  return stop;
}

/** A list of focusable items, keyed by their text. */
function list(keys = ['a', 'b', 'c']) {
  const root = document.createElement('ul');
  for (const key of keys) {
    const item = document.createElement('li');
    item.tabIndex = -1;
    item.dataset.key = key;
    item.textContent = key;
    root.append(item);
  }
  document.body.append(root);
  const item = (key: string) =>
    root.querySelector<HTMLElement>(`[data-key="${key}"]`);
  return { root, item };
}

/** Moves the item to the end, as a keyed diff does. */
const moveToEnd = (root: HTMLElement, item: HTMLElement) => root.append(item);

/** Puts a new element in the item's place, as a framework that renders it anew. */
function renderAnew(item: HTMLElement): HTMLElement {
  const copy = item.cloneNode(true) as HTMLElement;
  item.replaceWith(copy);
  return copy;
}

describe('keepFocus', () => {
  it('puts focus back on an element a script moved', async () => {
    const { root, item } = list();
    const a = item('a')!;
    a.focus();
    keep(() => item('a'));
    moveToEnd(root, a);
    await nextTask();
    expect(document.activeElement).toBe(a);
  });

  it('follows an element rendered anew under the same key', async () => {
    const { item } = list();
    item('b')!.focus();
    keep(() => item('b'));
    const copy = renderAnew(item('b')!);
    await nextTask();
    expect(document.activeElement).toBe(copy);
  });

  it('puts focus back after a move that comes later, until the person acts', async () => {
    const { root, item } = list();
    const a = item('a')!;
    a.focus();
    keep(() => item('a'));
    // An app that applies the order once a server answers.
    await wait(50);
    moveToEnd(root, a);
    await nextTask();
    expect(document.activeElement).toBe(a);
    // A key ends it: a later move keeps focus no more.
    a.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true }));
    moveToEnd(root, item('b')!);
    moveToEnd(root, a);
    await nextTask();
    expect(document.activeElement).toBe(document.body);
  });

  it('stops at a press', async () => {
    const { root, item } = list();
    const a = item('a')!;
    a.focus();
    keep(() => item('a'));
    await nextTask();
    document.body.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true }),
    );
    moveToEnd(root, a);
    await nextTask();
    expect(document.activeElement).toBe(document.body);
  });

  it('leaves focus that went to another element', async () => {
    const { root, item } = list();
    const input = document.createElement('input');
    document.body.append(input);
    const a = item('a')!;
    a.focus();
    keep(() => item('a'));
    input.focus();
    moveToEnd(root, a);
    await nextTask();
    expect(document.activeElement).toBe(input);
    // And stops: focus lost later stays lost.
    input.remove();
    moveToEnd(root, a);
    await nextTask();
    expect(document.activeElement).toBe(document.body);
  });

  it('does nothing when focus is elsewhere at the call', async () => {
    const { root, item } = list();
    const input = document.createElement('input');
    document.body.append(input);
    input.focus();
    keep(() => item('a'));
    input.remove();
    moveToEnd(root, item('a')!);
    await nextTask();
    expect(document.activeElement).toBe(document.body);
  });

  it('keeps focus already lost when it is called', async () => {
    const { root, item } = list();
    const a = item('a')!;
    a.focus();
    moveToEnd(root, a);
    keep(() => item('a'));
    await nextTask();
    expect(document.activeElement).toBe(a);
  });

  it('stops when the returned function is called', async () => {
    const { root, item } = list();
    const a = item('a')!;
    a.focus();
    const stop = keep(() => item('a'));
    stop();
    moveToEnd(root, a);
    await nextTask();
    expect(document.activeElement).toBe(document.body);
  });

  it('takes focus back from an ancestor that stands in for the element', async () => {
    const { root, item } = list();
    root.tabIndex = -1;
    const a = item('a')!;
    a.focus();
    keep(() => item('a'));
    moveToEnd(root, a);
    // Safari focuses the nearest focusable ancestor of a pressed button.
    root.focus();
    await nextTask();
    expect(document.activeElement).toBe(a);
  });

  it('takes focus back from a control that turned disabled', async () => {
    const { item } = list();
    const a = item('a')!;
    const button = document.createElement('button');
    button.textContent = 'Move up';
    a.append(button);
    button.focus();
    keep(() => item('a'));
    // The first item can't move up any more.
    button.disabled = true;
    await nextTask();
    expect(document.activeElement).toBe(a);
  });

  it('works inside a shadow root', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const shadow = host.attachShadow({ mode: 'open' });
    const root = document.createElement('ul');
    for (const key of ['a', 'b']) {
      const item = document.createElement('li');
      item.tabIndex = -1;
      item.id = key;
      root.append(item);
    }
    shadow.append(root);
    const a = shadow.getElementById('a')!;
    a.focus();
    keep(() => shadow.getElementById('a'));
    moveToEnd(root, a);
    await nextTask();
    expect(shadow.activeElement).toBe(a);
  });

  it('marks the focus it puts back as restored', async () => {
    const { root, item } = list();
    const a = item('a')!;
    a.focus();
    let isRestored = false;
    a.addEventListener('focus', () => {
      isRestored = isRestoringFocus(a);
    });
    keep(() => item('a'));
    moveToEnd(root, a);
    await nextTask();
    expect(document.activeElement).toBe(a);
    expect(isRestored).toBe(true);
  });
});
