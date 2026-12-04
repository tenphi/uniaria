import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { UniChangeEvent } from './define-element';
import './number-field';
import './popover';
import './radio';
import './radio-group';
import './select';
import './switch';
import './tabs';
import './text-field';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

function render<T extends HTMLElement>(html: string): T {
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.append(container);
  return container.firstElementChild as T;
}

/** Each change event's value, reason and source, in order. */
function record(host: Element, type: string) {
  const changes: { value: unknown; reason: string; source: string }[] = [];
  host.addEventListener(type, (event) => {
    const change = event as UniChangeEvent;
    changes.push({
      value: change.detail,
      reason: change.reason,
      source: change.source,
    });
  });
  return changes;
}

const SWITCH = `
  <uni-switch>
    <label data-uni="switch">
      <input data-element="Input" type="checkbox" />
      <span data-element="Label">Wi-Fi</span>
    </label>
  </uni-switch>`;

describe('change details on custom elements', () => {
  it('reports a press with the mouse or the keyboard', async () => {
    const host = render(SWITCH);
    const input = host.querySelector('input')!;
    const changes = record(host, 'selectedchange');
    await pointer.click(input);
    input.focus();
    await keyboard.press('Space');
    expect(changes).toEqual([
      { value: true, reason: 'press', source: 'mouse' },
      { value: false, reason: 'press', source: 'keyboard' },
    ]);
  });

  it('puts an uncontrolled toggle back when its event is prevented', async () => {
    const host = render(SWITCH);
    const input = host.querySelector('input')!;
    host.addEventListener('selectedchange', (event) => event.preventDefault());
    await pointer.click(input);
    await vi.waitFor(() => expect(input.checked).toBe(false));
    expect((host as unknown as { isSelected: boolean }).isSelected).toBe(false);
  });

  it('reports typing, and puts a cancelled edit back', async () => {
    const host = render(`
      <uni-text-field>
        <div data-uni="text-field">
          <label data-element="Label">Name</label>
          <input data-element="Input" />
        </div>
      </uni-text-field>`);
    const input = host.querySelector('input')!;
    const changes = record(host, 'valuechange');
    input.focus();
    await keyboard.press('a');
    expect(changes).toEqual([
      { value: 'a', reason: 'input', source: 'keyboard' },
    ]);

    host.addEventListener('valuechange', (event) => event.preventDefault());
    await keyboard.press('b');
    await vi.waitFor(() => expect(input.value).toBe('a'));
  });

  it("reports an overlay's trigger, Escape and an action", async () => {
    const host = render(`
      <uni-popover>
        <button data-uni-part="popover-trigger">Size</button>
        <div data-uni="popover"><button data-element="Close">Apply</button></div>
      </uni-popover>`);
    const trigger = host.querySelector('button')!;
    const changes = record(host, 'openchange');
    await pointer.click(trigger);
    await keyboard.press('Escape');
    (host as unknown as { open(): void }).open();
    expect(changes).toEqual([
      { value: true, reason: 'trigger', source: 'mouse' },
      { value: false, reason: 'escape', source: 'keyboard' },
      { value: true, reason: 'action', source: 'programmatic' },
    ]);
  });

  it("reports a select's keyboard choices", async () => {
    const host = render(`
      <uni-select>
        <div data-uni="select">
          <span data-element="Label">Fruit</span>
          <button data-element="Trigger"><span data-element="Value"></span></button>
          <div data-element="Popover">
            <div data-element="List">
              <div data-element="Option" data-key="apple">Apple</div>
              <div data-element="Option" data-key="banana">Banana</div>
            </div>
          </div>
        </div>
      </uni-select>`);
    const trigger = host.querySelector('button')!;
    const values = record(host, 'valuechange');
    const opens = record(host, 'openchange');
    trigger.focus();
    await keyboard.press('ArrowRight');
    await keyboard.press('Enter');
    await vi.waitFor(() =>
      expect(document.activeElement?.getAttribute('data-key')).toBeTruthy(),
    );
    await keyboard.press('ArrowDown');
    await keyboard.press('Enter');
    expect(values).toEqual([
      { value: ['apple'], reason: 'navigation', source: 'keyboard' },
      { value: ['banana'], reason: 'option', source: 'keyboard' },
    ]);
    expect(opens).toEqual([
      { value: true, reason: 'trigger', source: 'keyboard' },
      { value: false, reason: 'option', source: 'keyboard' },
    ]);
  });

  it("reports a number field's steps", async () => {
    const host = render(`
      <uni-number-field default-value="1">
        <div data-uni="number-field">
          <label data-element="Label">Quantity</label>
          <button data-element="Decrement">−</button>
          <input data-element="Input" />
          <button data-element="Increment">+</button>
        </div>
      </uni-number-field>`);
    const input = host.querySelector('input')!;
    const changes = record(host, 'valuechange');
    input.focus();
    await keyboard.press('ArrowUp');
    await pointer.click(host.querySelector('[data-element="Increment"]')!);
    expect(changes).toEqual([
      { value: 2, reason: 'step', source: 'keyboard' },
      { value: 3, reason: 'step', source: 'mouse' },
    ]);
  });

  it("reports a radio group's presses and arrow keys", async () => {
    const host = render(`
      <uni-radio-group name="plan">
        <div data-uni="radio-group">
          <span data-element="Label">Plan</span>
          <uni-radio value="free">
            <label data-uni="radio">
              <input data-element="Input" type="radio" />
              <span data-element="Label">Free</span>
            </label>
          </uni-radio>
          <uni-radio value="pro">
            <label data-uni="radio">
              <input data-element="Input" type="radio" />
              <span data-element="Label">Pro</span>
            </label>
          </uni-radio>
        </div>
      </uni-radio-group>`);
    const [free, pro] = host.querySelectorAll('input');
    const changes = record(host, 'valuechange');
    await pointer.click(free!);
    await keyboard.press('ArrowDown');
    expect(changes).toEqual([
      { value: 'free', reason: 'press', source: 'mouse' },
      { value: 'pro', reason: 'navigation', source: 'keyboard' },
    ]);
    expect(pro!.checked).toBe(true);
  });

  it("reports a tab's press, its arrow keys, and Enter in manual activation", async () => {
    const host = render(`
      <uni-tabs>
        <div data-uni="tabs">
          <div data-element="List" aria-label="Installation">
            <button data-element="Tab" data-key="npm">npm</button>
            <button data-element="Tab" data-key="pnpm">pnpm</button>
            <button data-element="Tab" data-key="yarn">yarn</button>
          </div>
        </div>
      </uni-tabs>`);
    const tab = (key: string) =>
      host.querySelector<HTMLElement>(`[data-key="${key}"]`)!;
    const changes = record(host, 'valuechange');
    await pointer.click(tab('pnpm'));
    await keyboard.press('ArrowRight');
    host.setAttribute('keyboard-activation', 'manual');
    await keyboard.press('Home');
    await keyboard.press('Enter');
    expect(changes).toEqual([
      { value: 'pnpm', reason: 'option', source: 'mouse' },
      { value: 'yarn', reason: 'navigation', source: 'keyboard' },
      { value: 'npm', reason: 'option', source: 'keyboard' },
    ]);
  });

  it('keeps the tab shown when its valuechange is prevented', async () => {
    const host = render(`
      <uni-tabs>
        <div data-uni="tabs">
          <div data-element="List" aria-label="Installation">
            <button data-element="Tab" data-key="npm">npm</button>
            <button data-element="Tab" data-key="pnpm">pnpm</button>
          </div>
        </div>
      </uni-tabs>`);
    host.addEventListener('valuechange', (event) => event.preventDefault());
    const pnpm = host.querySelector<HTMLElement>('[data-key="pnpm"]')!;
    await pointer.click(pnpm);
    expect(pnpm.getAttribute('aria-selected')).toBe('false');
    expect(
      host.querySelector('[data-key="npm"]')!.getAttribute('aria-selected'),
    ).toBe('true');
  });
});
