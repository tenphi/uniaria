/**
 * Hover in a shadow root. Browsers send `pointerenter` and `pointerleave` only
 * where a listener waits for them, and don't look for one on a shadow root,
 * which is where an element listens (`dom/host-binder.ts`).
 */
import { pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';

import './button';
import './listbox';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

const MARKUP = `
  <uni-button><button data-uni="button">Save</button></uni-button>
  <uni-listbox>
    <div data-uni="listbox">
      <div data-element="List" aria-label="Fruit">
        <div data-element="Option" data-key="apple">Apple</div>
        <div data-element="Option" data-key="banana">Banana</div>
      </div>
    </div>
  </uni-listbox>`;

/** A shadow root in the page, or in another one. */
function shadowRoot(isNested = false): ShadowRoot {
  const host = document.body.appendChild(document.createElement('div'));
  const outer = host.attachShadow({ mode: 'open' });
  if (!isNested) return outer;
  return outer
    .appendChild(document.createElement('div'))
    .attachShadow({ mode: 'open' });
}

it.each([
  ['a shadow root', false],
  ['a shadow root in another one', true],
])('hovers a part and an item in %s', async (_name, isNested) => {
  const root = shadowRoot(isNested);
  root.innerHTML = MARKUP;
  const button = root.querySelector('button')!;
  const [apple, banana] = root.querySelectorAll('[data-key]');
  const hovered = () =>
    [button, apple!, banana!].map((part) => part.hasAttribute('data-hovered'));
  await expect.poll(() => apple!.getAttribute('role')).toBe('option');

  await pointer.move(button);
  await expect.poll(hovered).toEqual([true, false, false]);
  await pointer.move(apple!);
  await expect.poll(hovered).toEqual([false, true, false]);
  await pointer.move(banana!);
  await expect.poll(hovered).toEqual([false, false, true]);
});

it('leaves no listener on the host of a shadow root', async () => {
  const root = shadowRoot();
  const listeners = new Set<string>();
  const { host } = root;
  const add = host.addEventListener.bind(host);
  const remove = host.removeEventListener.bind(host);
  host.addEventListener = ((type: string, ...rest: [EventListener, true]) => {
    listeners.add(type);
    add(type, ...rest);
  }) as typeof host.addEventListener;
  host.removeEventListener = ((
    type: string,
    ...rest: [EventListener, true]
  ) => {
    listeners.delete(type);
    remove(type, ...rest);
  }) as typeof host.removeEventListener;

  root.innerHTML = MARKUP;
  await expect.poll(() => listeners.size).toBeGreaterThan(0);
  root.replaceChildren();
  await expect.poll(() => listeners.size).toBe(0);
});
