import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  dialogsAround,
  topModalDialog,
  watchModalDialogs,
} from './modal-dialogs';

const stops: (() => void)[] = [];

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

function dialog(parent: ParentNode = document.body): HTMLDialogElement {
  const element = document.createElement('dialog');
  element.innerHTML = '<button>OK</button>';
  parent.append(element);
  return element;
}

/** A mutation observer's records arrive in a microtask. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('topModalDialog', () => {
  it('is the modal dialog opened last, whatever the markup order', () => {
    const second = dialog();
    const first = dialog();
    expect(topModalDialog(document)).toBe(null);
    first.showModal();
    second.showModal();
    expect(topModalDialog(document)).toBe(second);
    second.close();
    expect(topModalDialog(document)).toBe(first);
  });

  it('is never a dialog that is open but not modal', () => {
    dialog().show();
    expect(topModalDialog(document)).toBe(null);
  });

  it('finds the one in a shadow root that focus is in', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const element = dialog(host.attachShadow({ mode: 'open' }));
    element.showModal();
    expect(topModalDialog(document)).toBe(element);
  });

  it('is the one a key was pressed in', () => {
    const element = dialog();
    element.showModal();
    element.querySelector('button')!.blur();
    expect(topModalDialog(document, [element, document.body])).toBe(element);
  });
});

it('dialogsAround lists the dialogs around an element, out of shadow roots', () => {
  const outer = dialog();
  const host = document.createElement('div');
  outer.append(host);
  const inner = dialog(host.attachShadow({ mode: 'open' }));
  expect(dialogsAround(inner.querySelector('button')!)).toEqual([inner, outer]);
  expect(dialogsAround(document.body)).toEqual([]);
});

describe('watchModalDialogs', () => {
  function watch(element: Element = document.body) {
    const listener = vi.fn();
    stops.push(watchModalDialogs([element], listener));
    return listener;
  }

  it('tells of a dialog that opens, and of one that closes', async () => {
    const element = dialog();
    const listener = watch();
    element.showModal();
    await settle();
    expect(listener).toHaveBeenCalledTimes(1);
    element.close();
    await settle();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('tells of an open dialog taken out of the page, and of no other change', async () => {
    const element = dialog();
    element.showModal();
    const listener = watch();
    document.body.append(document.createElement('p'));
    await settle();
    expect(listener).not.toHaveBeenCalled();
    element.remove();
    await settle();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('sees dialogs in the shadow root an element is in', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = host.attachShadow({ mode: 'open' });
    const element = dialog(root);
    const listener = watch(element);
    element.showModal();
    await settle();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('stops', async () => {
    const element = dialog();
    const listener = watch();
    stops.pop()!();
    element.showModal();
    await settle();
    expect(listener).not.toHaveBeenCalled();
  });
});
