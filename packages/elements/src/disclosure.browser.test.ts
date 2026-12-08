import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { MockInstance } from 'vitest';

import './disclosure';

// Each panel animates its height over a long time, so a transition that
// starts is still running when the test looks.
const disclosure = (value: string, attributes = '') => `
  <uni-disclosure value="${value}" ${attributes}>
    <div data-uni="disclosure">
      <h3><button data-element="Trigger">${value}</button></h3>
      <div data-element="Panel" style="height: var(--panel-height); overflow: clip; transition: height 10s">
        <p>The ${value} section.</p>
      </div>
    </div>
  </uni-disclosure>`;

const group = (attributes: string, content = '') => `
  <uni-disclosure-group ${attributes}>
    <div data-uni="disclosure-group">${content}</div>
  </uni-disclosure-group>`;

const frames = () =>
  new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );

const panelOf = (container: HTMLElement, value: string) =>
  container.querySelector<HTMLElement>(
    `uni-disclosure[value="${value}"] [data-element="Panel"]`,
  )!;

let spy: MockInstance<typeof console.warn>;

beforeEach(() => {
  spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  document.body.replaceChildren();
  spy.mockRestore();
});

// The group's value the first time a disclosure links to it is the
// disclosure's initial state, as a disclosure that starts expanded shows it.
it('shows a group defined later without animating its panels', async () => {
  const container = document.createElement('div');
  container.innerHTML = group(
    `default-value='["shipping"]'`,
    disclosure('shipping') + disclosure('returns'),
  );
  document.body.append(container);
  await frames();
  // Not a group yet: both are collapsed on their own.
  expect(panelOf(container, 'shipping').hasAttribute('hidden')).toBe(true);

  await import('./disclosure-group');
  await frames();
  const shipping = panelOf(container, 'shipping');
  expect(shipping.hasAttribute('hidden')).toBe(false);
  expect(shipping.style.getPropertyValue('--panel-height')).toBe('auto');
  expect(shipping.getAnimations()).toEqual([]);
  expect(panelOf(container, 'returns').hasAttribute('hidden')).toBe(true);

  // A later change animates.
  container
    .querySelector<HTMLElement>(
      'uni-disclosure[value="returns"] [data-element="Trigger"]',
    )!
    .click();
  await frames();
  expect(panelOf(container, 'returns').getAnimations()).not.toEqual([]);
});

it('takes the state of a group further down the page at once', async () => {
  await import('./disclosure-group');
  const container = document.createElement('div');
  container.innerHTML =
    disclosure('shipping', 'group="orders"') +
    disclosure('returns', 'group="orders" default-expanded');
  document.body.append(container);
  await frames();
  expect(panelOf(container, 'returns').hasAttribute('hidden')).toBe(false);

  container.insertAdjacentHTML(
    'beforeend',
    group(`id="orders" default-value='["shipping"]'`),
  );
  await frames();
  const shipping = panelOf(container, 'shipping');
  expect(shipping.hasAttribute('hidden')).toBe(false);
  expect(shipping.getAnimations()).toEqual([]);
  // One that started expanded collapses at once, with no exit.
  const returns = panelOf(container, 'returns');
  expect(returns.hasAttribute('hidden')).toBe(true);
  expect(returns.hasAttribute('data-exiting')).toBe(false);
  expect(returns.style.getPropertyValue('--panel-height')).toBe('0px');
});

it('keeps the expanded one with collapsible="false", and lets it go without', async () => {
  await import('./disclosure-group');
  const container = document.createElement('div');
  container.innerHTML = group(
    `collapsible="false" default-value='["shipping"]'`,
    disclosure('shipping') + disclosure('returns'),
  );
  document.body.append(container);
  await frames();
  const element = container.querySelector('uni-disclosure-group')!;
  const trigger = container.querySelector<HTMLButtonElement>(
    'uni-disclosure[value="shipping"] [data-element="Trigger"]',
  )!;
  expect(element.isCollapsible).toBe(false);
  expect(trigger.getAttribute('aria-disabled')).toBe('true');
  expect(trigger.disabled).toBe(false);
  trigger.click();
  await frames();
  expect(trigger.getAttribute('aria-expanded')).toBe('true');

  element.removeAttribute('collapsible');
  await frames();
  expect(trigger.hasAttribute('aria-disabled')).toBe(false);
  trigger.click();
  await frames();
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
});
