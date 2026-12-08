import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import type { UniChangeEvent } from './define-element';
import './tabs';
import type { UniTabsElement } from './tabs';

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const settle = async () => {
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );
  await new Promise((resolve) => setTimeout(resolve, 20));
};

function render(attributes = '') {
  const keys = ['a', 'b', 'c', 'd'];
  const container = document.createElement('div');
  container.innerHTML = `
    <uni-tabs ${attributes}>
      <div data-uni="tabs">
        <div data-element="List" aria-label="Sections">
          ${keys.map((key) => `<button data-element="Tab" data-key="${key}">${key}</button>`).join('')}
        </div>
        ${keys.map((key) => `<div data-element="Panel" data-key="${key}">Panel ${key}</div>`).join('')}
      </div>
    </uni-tabs>`;
  document.body.append(container);
  const host = container.querySelector<UniTabsElement>('uni-tabs')!;
  const tab = (key: string) =>
    container.querySelector<HTMLElement>(
      `[data-element="Tab"][data-key="${key}"]`,
    )!;
  return { host, tab };
}

describe('removing the focused tab', () => {
  it('moves focus to the tab shown next', async () => {
    const { host, tab } = render();
    await settle();
    tab('a').focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(host.instance.getState().selectedKey).toBe('b');
    tab('b').remove();
    await settle();
    expect(document.activeElement).toBe(tab('a'));
  });

  it('stays focused within while focus moves on', async () => {
    // Chromium reports the removal as focus leaving for nowhere.
    const { host, tab } = render();
    await settle();
    const changes: boolean[] = [];
    host.instance.subscribe(() => {
      const { isFocusWithin } = host.instance.getState();
      if (changes.at(-1) !== isFocusWithin) changes.push(isFocusWithin);
    });
    tab('a').focus();
    await userEvent.keyboard('{ArrowRight}');
    tab('b').remove();
    await settle();
    expect(document.activeElement).toBe(tab('a'));
    expect(changes).toEqual([true]);
  });

  it('moves focus to the selected tab when it wasn’t selected', async () => {
    const { tab } = render('keyboard-activation="manual"');
    await settle();
    tab('a').focus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    expect(document.activeElement).toBe(tab('c'));
    tab('c').remove();
    await settle();
    expect(document.activeElement).toBe(tab('a'));
  });
});

/**
 * Link tabs `a`, `b` and `c`, in manual activation unless `activation`
 * says otherwise, with `attributes` on the tabs they name. The links stay on
 * this page; `clicks` lists the tabs a click reached, followed or not.
 */
function renderLinks(
  options: {
    activation?: 'automatic' | 'manual';
    attributes?: Record<string, string>;
  } = {},
) {
  const { activation = 'manual', attributes = {} } = options;
  const keys = ['a', 'b', 'c'];
  const container = document.createElement('div');
  container.innerHTML = `
    <uni-tabs keyboard-activation="${activation}">
      <div data-uni="tabs">
        <div data-element="List" aria-label="Pages">
          ${keys.map((key) => `<a data-element="Tab" data-key="${key}" data-href="#link-${key}" ${attributes[key] ?? ''}>${key}</a>`).join('')}
        </div>
        ${keys.map((key) => `<div data-element="Panel" data-key="${key}">Page ${key}</div>`).join('')}
      </div>
    </uni-tabs>`;
  document.body.append(container);
  const host = container.querySelector<UniTabsElement>('uni-tabs')!;
  const tab = (key: string) =>
    container.querySelector<HTMLElement>(
      `[data-element="Tab"][data-key="${key}"]`,
    )!;
  const changes: { value: unknown; reason: string }[] = [];
  host.addEventListener('valuechange', (event) => {
    const change = event as UniChangeEvent;
    changes.push({ value: change.detail, reason: change.reason });
  });
  const clicks: string[] = [];
  const stay = (event: Event) => {
    const link = (event.target as Element).closest('[data-key]');
    if (link) clicks.push(link.getAttribute('data-key')!);
    event.preventDefault();
  };
  window.addEventListener('click', stay);
  return {
    host,
    tab,
    changes,
    clicks,
    stop: () => window.removeEventListener('click', stay),
  };
}

describe('Enter on a link tab', () => {
  // The click a browser fires for Enter on a link differs: Chromium and
  // WebKit send a virtual one (`detail` 0, no pointer type), Firefox one
  // with `detail` 1, like `openLink`'s, which no press takes.
  const enter = (target: HTMLElement, init: KeyboardEventInit = {}) =>
    target.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
        ...init,
      }),
    );

  it("selects the tab when the browser's click has a detail, as Firefox's", async () => {
    const { host, tab, changes, stop } = renderLinks();
    try {
      await settle();
      tab('b').focus();
      enter(tab('b'));
      tab('b').dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }),
      );
      expect(host.instance.getState().selectedKey).toBe('b');
      expect(changes).toEqual([{ value: 'b', reason: 'option' }]);
    } finally {
      stop();
    }
  });

  it('reports once when the click is virtual, as in Chromium and WebKit', async () => {
    const { host, tab, changes, stop } = renderLinks();
    try {
      await settle();
      // A value its owner keeps: a second press would ask again.
      host.value = 'a';
      tab('b').focus();
      enter(tab('b'));
      tab('b').click();
      expect(changes).toEqual([{ value: 'b', reason: 'option' }]);
      expect(host.instance.getState().selectedKey).toBe('a');
    } finally {
      stop();
    }
  });

  it('selects nothing with Shift, which opens a new window', async () => {
    const { host, tab, changes, stop } = renderLinks();
    try {
      await settle();
      tab('b').focus();
      // Either click, each after its own key.
      for (const detail of [1, 0]) {
        enter(tab('b'), { shiftKey: true });
        tab('b').dispatchEvent(
          new MouseEvent('click', {
            bubbles: true,
            cancelable: true,
            detail,
            shiftKey: true,
          }),
        );
      }
      expect(changes).toEqual([]);
      expect(host.instance.getState().selectedKey).toBe('a');
    } finally {
      stop();
    }
  });
});

describe('keys on link tabs', () => {
  it('follow nothing again on a key that stays on the tab shown', async () => {
    const { tab, changes, clicks, stop } = renderLinks({
      activation: 'automatic',
    });
    try {
      await settle();
      tab('a').focus();
      await userEvent.keyboard('{Home}');
      expect(document.activeElement).toBe(tab('a'));
      expect(changes).toEqual([]);
      expect(clicks).toEqual([]);
      await userEvent.keyboard('{End}');
      expect(changes).toEqual([{ value: 'c', reason: 'navigation' }]);
      expect(clicks).toEqual(['c']);
      await userEvent.keyboard('{End}');
      expect(changes).toHaveLength(1);
      expect(clicks).toEqual(['c']);
    } finally {
      stop();
    }
  });

  it('follow a link that opens elsewhere on Space without selecting it', async () => {
    const { host, tab, changes, clicks, stop } = renderLinks({
      attributes: { b: 'target="_blank"', c: 'download' },
    });
    try {
      await settle();
      tab('a').focus();
      await userEvent.keyboard('{ArrowRight} ');
      expect(clicks).toEqual(['b']);
      await userEvent.keyboard('{ArrowRight} ');
      expect(clicks).toEqual(['b', 'c']);
      expect(changes).toEqual([]);
      expect(host.instance.getState().selectedKey).toBe('a');
    } finally {
      stop();
    }
  });

  it('only focus a link that opens elsewhere in automatic activation', async () => {
    const { host, tab, changes, clicks, stop } = renderLinks({
      activation: 'automatic',
      attributes: { b: 'download' },
    });
    try {
      await settle();
      tab('a').focus();
      await userEvent.keyboard('{ArrowRight}');
      expect(document.activeElement).toBe(tab('b'));
      expect(changes).toEqual([]);
      expect(clicks).toEqual([]);
      expect(host.instance.getState().selectedKey).toBe('a');
      await userEvent.keyboard('{ArrowRight}');
      expect(changes).toEqual([{ value: 'c', reason: 'navigation' }]);
      expect(clicks).toEqual(['c']);
    } finally {
      stop();
    }
  });
});

describe('find in page', () => {
  it('binds panels only while findable', async () => {
    const listens = vi.spyOn(HTMLElement.prototype, 'addEventListener');
    const unlistens = vi.spyOn(HTMLElement.prototype, 'removeEventListener');
    const count = (spy: typeof listens) =>
      spy.mock.calls.filter(([type]) => type === 'beforematch').length;
    const { host } = render();
    await settle();
    expect(count(listens)).toBe(0);
    host.isFindable = true;
    await settle();
    expect(count(listens)).toBe(4);
    host.isFindable = false;
    await settle();
    expect(count(unlistens)).toBe(4);
    expect(count(listens)).toBe(4);
  });
});
