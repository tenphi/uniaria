/**
 * Popover's native markup (`packages/core/src/components/popover/native.md`)
 * where the mount contract can't reach: the root's markup `popover`, which
 * UniAria takes over and gives back, and a root the browser opened before
 * the element was defined.
 */
import { popover } from '@uniaria/core/popover';
import { pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockInstance } from 'vitest';
import { userEvent } from 'vitest/browser';

import { defineElement } from './define-element';
import './popover';

let spy: MockInstance<typeof console.warn>;

beforeEach(() => {
  spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
  spy.mockRestore();
});

const tick = () => new Promise((resolve) => setTimeout(resolve));
const frames = (count: number) =>
  new Promise<void>((resolve) => {
    const step = (left: number) =>
      left === 0 ? resolve() : requestAnimationFrame(() => step(left - 1));
    step(count);
  });

const DRAWER = (tag: string, attributes = 'non-modal') => `
  <button id="menu" popovertarget="docs">Menu</button>
  <${tag} ${attributes}>
    <nav data-uni="popover" id="docs" popover="auto" aria-label="Docs">
      <button id="intro">Intro</button>
    </nav>
  </${tag}>
  <button id="below">Below</button>`;

const byId = (id: string) => document.getElementById(id)!;

describe('the root’s markup popover', () => {
  it('becomes manual while UniAria runs, with no warning, and comes back', async () => {
    document.body.innerHTML = DRAWER('uni-popover');
    const root = byId('docs');
    await tick();
    expect(root.getAttribute('popover')).toBe('manual');
    expect(spy).not.toHaveBeenCalled();

    // An invoker opens it through the state, not the browser's light
    // dismiss: a press outside a non-modal one goes through the layer.
    await userEvent.click(byId('menu'));
    expect(root.matches(':popover-open')).toBe(true);
    expect(root.getAttribute('popover')).toBe('manual');

    const host = root.parentElement!;
    host.remove();
    expect(root.getAttribute('popover')).toBe('auto');
  });

  it('is left alone while inline, and taken over when the inline state ends', async () => {
    document.body.innerHTML = DRAWER('uni-popover');
    const host = document.querySelector('uni-popover')!;
    const root = byId('docs');
    host.isInline = true;
    await tick();
    expect(root.hasAttribute('popover')).toBe(false);

    host.isInline = false;
    await tick();
    expect(root.getAttribute('popover')).toBe('manual');

    host.remove();
    expect(root.getAttribute('popover')).toBe('auto');
  });

  it('is removed when inline from the start, and comes back (#455)', async () => {
    document.body.innerHTML = DRAWER('uni-popover', 'inline');
    const host = document.querySelector('uni-popover')!;
    const root = byId('docs');
    await tick();
    expect(root.hasAttribute('popover')).toBe(false);
    expect(root.checkVisibility()).toBe(true);
    expect(spy).not.toHaveBeenCalled();

    host.isInline = false;
    await tick();
    expect(root.getAttribute('popover')).toBe('manual');
    expect(root.checkVisibility()).toBe(false);

    host.isInline = true;
    await tick();
    expect(root.hasAttribute('popover')).toBe(false);

    host.remove();
    expect(root.getAttribute('popover')).toBe('auto');
  });
});

describe('a root the browser opened before the element was defined', () => {
  it('stays open, reports it, keeps focus and marks no entering frames', async () => {
    document.body.innerHTML = DRAWER('late-popover');
    const root = byId('docs');
    root.showPopover();
    byId('intro').focus();
    const host = document.querySelector('late-popover')!;
    const changes: unknown[] = [];
    host.addEventListener('openchange', (event) =>
      changes.push((event as CustomEvent).detail),
    );
    const entering: boolean[] = [];
    const observer = new MutationObserver(() =>
      entering.push(root.hasAttribute('data-entering')),
    );
    observer.observe(root, { attributes: true });

    defineElement(popover, { prefix: 'late' });
    await frames(3);
    observer.disconnect();

    expect(root.matches(':popover-open')).toBe(true);
    expect(root.getAttribute('popover')).toBe('manual');
    expect(root.hasAttribute('data-open')).toBe(true);
    expect(changes).toEqual([true]);
    expect(entering).not.toContain(true);
    expect(document.activeElement).toBe(byId('intro'));

    // It is UniAria's now: Escape closes it, and it hides after the frame
    // its exit phase reads animations in (a timeout can come first).
    await userEvent.keyboard('{Escape}');
    expect(changes).toEqual([true, false]);
    await expect.poll(() => root.matches(':popover-open')).toBe(false);
  });

  // The browser opens it on the click, which UniAria is there to take.
  it('opens once, with no ring, when defined while its trigger is pressed', async () => {
    document.body.innerHTML = `
      <held-popover>
        <button data-uni-part="popover-trigger" id="menu" popovertarget="docs">Menu</button>
        <div data-uni="popover" id="docs" popover="auto" aria-label="Docs">Docs</div>
      </held-popover>`;
    const changes: unknown[] = [];
    document
      .querySelector('held-popover')!
      .addEventListener('openchange', (event) =>
        changes.push((event as CustomEvent).detail),
      );
    await pointer.down(byId('menu'));
    defineElement(popover, { prefix: 'held' });
    await frames(2);
    await pointer.up();
    await expect.poll(() => changes).toEqual([true]);
    await frames(3);
    expect(changes).toEqual([true]);
    expect(byId('docs').matches(':popover-open')).toBe(true);
    expect(byId('menu').hasAttribute('data-focus-visible')).toBe(false);
  });

  it('becomes plain content when inline, and keeps focus inside', async () => {
    document.body.innerHTML = DRAWER('late-inline-popover', 'inline');
    const root = byId('docs');
    byId('menu').focus();
    root.showPopover();
    byId('intro').focus();
    const changes: unknown[] = [];
    document
      .querySelector('late-inline-popover')!
      .addEventListener('openchange', (event) =>
        changes.push((event as CustomEvent).detail),
      );

    defineElement(popover, { prefix: 'late-inline' });
    await frames(3);

    expect(root.hasAttribute('popover')).toBe(false);
    expect(root.checkVisibility()).toBe(true);
    expect(document.activeElement).toBe(byId('intro'));
    expect(changes).toEqual([]);
  });
});
