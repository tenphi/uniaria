import { pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';

import './listbox';
import type { UniListboxElement } from './listbox';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

const settle = async () => {
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );
  await new Promise((resolve) => setTimeout(resolve, 20));
};

// Chromium reports the removal as focus leaving for nowhere.
it('stays focused within when the focused option is removed', async () => {
  const container = document.createElement('div');
  container.innerHTML = `
    <uni-listbox>
      <div data-uni="listbox">
        <div data-element="List" aria-label="Fruit">
          <div data-element="Option" data-key="apple">Apple</div>
          <div data-element="Option" data-key="banana">Banana</div>
          <div data-element="Option" data-key="cherry">Cherry</div>
        </div>
      </div>
    </uni-listbox>`;
  document.body.append(container);
  const host = container.querySelector<UniListboxElement>('uni-listbox')!;
  const option = (key: string) =>
    container.querySelector<HTMLElement>(
      `[data-element="Option"][data-key="${key}"]`,
    )!;
  await settle();
  const changes: boolean[] = [];
  host.addEventListener('focuschange', (event) =>
    changes.push((event as CustomEvent<boolean>).detail),
  );
  option('banana').focus();
  option('banana').remove();
  await settle();
  expect(document.activeElement).toBe(option('cherry'));
  expect(changes).toEqual([true]);
});

it('forgets the hovered option when it is moved away from the mouse', async () => {
  const container = document.createElement('div');
  container.innerHTML = `
    <uni-listbox>
      <div data-uni="listbox">
        <div data-element="List" aria-label="Fruit">
          <div data-element="Option" data-key="apple">Apple</div>
          <div data-element="Option" data-key="banana">Banana</div>
        </div>
      </div>
    </uni-listbox>
    <div data-t="far" style="position: fixed; right: 0; bottom: 0; width: 80px"></div>`;
  document.body.append(container);
  const host = container.querySelector<UniListboxElement>('uni-listbox')!;
  const option = container.querySelector<HTMLElement>('[data-key="apple"]')!;
  await settle();
  await pointer.move(option);
  await expect.poll(() => option.hasAttribute('data-hovered')).toBe(true);
  container.querySelector('[data-t="far"]')!.append(host);
  await expect.poll(() => option.hasAttribute('data-hovered')).toBe(false);
});

it('selects with the first click after it was moved in the page', async () => {
  const container = document.createElement('div');
  container.innerHTML = `
    <uni-listbox>
      <div data-uni="listbox">
        <div data-element="List" aria-label="Fruit">
          <div data-element="Option" data-key="apple">Apple</div>
          <div data-element="Option" data-key="banana">Banana</div>
        </div>
      </div>
    </uni-listbox>
    <div data-t="mouse" style="position: fixed; right: 0; bottom: 0; width: 80px; height: 20px"></div>
    <div data-t="far"></div>`;
  document.body.append(container);
  const host = container.querySelector<UniListboxElement>('uni-listbox')!;
  await settle();
  // Nothing about an option changes: a hovered one would be written again.
  await pointer.move(container.querySelector('[data-t="mouse"]')!);
  container.querySelector('[data-t="far"]')!.append(host);
  await settle();
  await pointer.click(container.querySelector('[data-key="banana"]')!);
  await expect.poll(() => host.value).toEqual(['banana']);
});
