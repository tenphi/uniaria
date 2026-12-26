import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { sourceOf } from './change';
import { modalityTrackerFor } from './modality';

/**
 * The tracker's inputs, dispatched rather than sent through Playwright, so
 * that they land within the 50 ms in which a key sets off what follows.
 */
function keyUp(key: string) {
  document.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
}

function pointerDown(target: Element) {
  target.dispatchEvent(
    new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }),
  );
}

function clickWithoutPointer(target: Element) {
  // A click with `detail` 0 and no pointer, as a key or a screen reader sends.
  target.dispatchEvent(new MouseEvent('click', { detail: 0, bubbles: true }));
}

describe('sourceOf', () => {
  let input: HTMLInputElement | undefined;

  afterEach(() => {
    input?.remove();
    input = undefined;
  });

  function radio(): HTMLInputElement {
    input = document.createElement('input');
    input.type = 'radio';
    input.setAttribute('aria-label', 'Free');
    document.body.append(input);
    // The tracker starts listening the first time it is asked for.
    modalityTrackerFor(input);
    return input;
  }

  it('takes an input event right after a key for one the key set off', () => {
    const target = radio();
    keyUp(' ');
    clickWithoutPointer(target);
    expect(sourceOf(new Event('input'), target)).toBe('keyboard');
  });

  it('takes an input event right after a key a busy page dispatched late for one the key set off', () => {
    const target = radio();
    // The key's `timeStamp` is when it was made, as the OS's is when the
    // user pressed it; a busy page dispatches it, and the input event it
    // sets off, much later.
    const key = new KeyboardEvent('keyup', { key: ' ', bubbles: true });
    const made = performance.now();
    while (performance.now() - made < 80) {
      // The page is busy.
    }
    document.dispatchEvent(key);
    clickWithoutPointer(target);
    expect(sourceOf(new Event('input'), target)).toBe('keyboard');
  });

  it.each(['keydown', 'keyup'])(
    'takes the click of a %s for the key’s, however long the page takes for the key (#660)',
    async (type) => {
      const button = document.createElement('button');
      document.body.append(button);
      button.focus();
      const sources: string[] = [];
      button.addEventListener('click', (event) => {
        sources.push(sourceOf(undefined, event.target));
      });
      // The page's own work on every key.
      const onKey = () => {
        const start = performance.now();
        while (performance.now() - start < 80);
      };
      window.addEventListener(type, onKey);
      await userEvent.keyboard(type === 'keydown' ? '{Enter}' : ' ');
      window.removeEventListener(type, onKey);
      button.remove();
      expect(sources).toEqual(['keyboard']);
    },
  );

  it('takes a click long after a key for a screen reader’s', async () => {
    const target = document.body.appendChild(document.createElement('button'));
    keyUp(' ');
    await new Promise((resolve) => setTimeout(resolve, 120));
    let source = '';
    target.addEventListener('click', () => {
      source = sourceOf(undefined, target);
    });
    target.click();
    target.remove();
    expect(source).toBe('virtual');
  });

  it('takes an input event a pointer set off for the pointer’s, however soon after a key', () => {
    const target = radio();
    keyUp('ArrowUp');
    pointerDown(target);
    expect(sourceOf(new Event('input'), target)).toBe('mouse');
  });
});
