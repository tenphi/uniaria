import { afterEach, describe, expect, it } from 'vitest';

import { isInView } from './in-view';

afterEach(() => {
  document.body.replaceChildren();
});

/** A box 100 pixels tall that scrolls, with `target` 300 pixels down in it. */
function scroller(target: HTMLElement, isInShadow: boolean) {
  const box = document.createElement('div');
  box.style.cssText = 'height: 100px; overflow: auto';
  const spacer = document.createElement('div');
  spacer.style.height = '300px';
  target.style.cssText = 'height: 20px';
  target.textContent = 'Anchor';
  if (isInShadow) {
    const host = document.createElement('div');
    host.attachShadow({ mode: 'open' }).append(target);
    box.append(spacer, host);
  } else {
    box.append(spacer, target);
  }
  document.body.append(box);
  return box;
}

describe('isInView', () => {
  it('reads an element scrolled out of a box around it as out of view', () => {
    for (const isInShadow of [false, true]) {
      document.body.replaceChildren();
      const target = document.createElement('div');
      const box = scroller(target, isInShadow);
      expect(isInView(target), String(isInShadow)).toBe(false);
      box.scrollTop = 300;
      expect(isInView(target), String(isInShadow)).toBe(true);
    }
  });

  it('follows a slotted element to the slot it shows in', () => {
    const host = document.createElement('div');
    const shadow = host.attachShadow({ mode: 'open' });
    // The shadow tree scrolls; nothing around the host does.
    shadow.innerHTML =
      '<div style="height: 100px; overflow: auto"><div style="height: 300px"></div><slot></slot></div>';
    const target = document.createElement('div');
    target.style.height = '20px';
    target.textContent = 'Anchor';
    host.append(target);
    document.body.append(host);
    expect(isInView(target)).toBe(false);
    shadow.firstElementChild!.scrollTop = 300;
    expect(isInView(target)).toBe(true);
  });
});
