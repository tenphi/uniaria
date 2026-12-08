import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import './tabs';
import type { UniTabsElement } from './tabs';

afterEach(() => {
  document.body.replaceChildren();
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
