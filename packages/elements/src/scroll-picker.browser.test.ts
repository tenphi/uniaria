import { bindScrollPicker } from '@uniaria/core/dom';
import { afterEach, describe, expect, it } from 'vitest';
import { commands } from 'vitest/browser';

import './listbox';
import type { UniListboxElement } from './listbox';

/** Real input, from the commands `@uniaria/testing` registers. */
const input = commands as unknown as {
  uniPointerDown(selector: string, button: 'left'): Promise<void>;
  uniPointerMove(selector: string, where: 'center' | 'outside'): Promise<void>;
  uniPointerUp(button: 'left'): Promise<void>;
  uniWheel(deltaX: number, deltaY: number): Promise<void>;
  uniKeyDown(key: string): Promise<void>;
  uniKeyUp(key: string): Promise<void>;
};

const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  document.body.replaceChildren();
});

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
const settle = async () => {
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );
  await wait(20);
};

async function press(key: string) {
  await input.uniKeyDown(key);
  await input.uniKeyUp(key);
}

/**
 * `<uni-listbox>` as a wheel of the hours 1 to 12, 36px each in a 180px
 * list, so hour `h` is centered at a scroll of `36 * (h - 1)`. The value is
 * controlled: the list's own changes and the picker's both set it.
 */
async function mount(value: string, disabled: readonly string[] = []) {
  const container = document.createElement('div');
  container.innerHTML = `
    <uni-listbox disabled-keys='${JSON.stringify(disabled)}'>
      <div data-uni="listbox">
        <div data-element="List" aria-label="Hour"
          style="box-sizing: border-box; height: 180px; padding-block: 72px; overflow-y: auto; scroll-snap-type: y mandatory">
          ${Array.from(
            { length: 12 },
            (_, index) => `
            <div data-element="Option" data-key="${index + 1}"
              style="height: 36px; scroll-snap-align: center">${index + 1}</div>`,
          ).join('')}
        </div>
      </div>
    </uni-listbox>`;
  document.body.append(container);
  const host = container.querySelector<UniListboxElement>('uni-listbox')!;
  const list = container.querySelector<HTMLElement>('[data-element="List"]')!;
  const changes: string[] = [];
  host.value = [value];
  host.addEventListener('valuechange', (event) => {
    const keys = (event as CustomEvent<readonly string[]>).detail;
    changes.push(`list ${keys.join()}`);
    host.value = keys;
  });
  await settle();
  cleanups.push(
    bindScrollPicker(list, {
      onSelect: (index, details) => {
        const key = details.element.dataset.key!;
        changes.push(`picker ${key}`);
        expect(list.querySelectorAll('[role="option"]')[index]).toBe(
          details.element,
        );
        host.value = [key];
      },
    }),
  );
  const hour = () => host.value?.[0];
  /** Waits for the wheel to rest with hour `h` centered and selected. */
  const restsOn = async (h: number) => {
    await expect
      .poll(() => Math.round(list.scrollTop), { timeout: 4000 })
      .toBe(36 * (h - 1));
    await wait(200);
    expect(Math.round(list.scrollTop)).toBe(36 * (h - 1));
    expect(hour()).toBe(String(h));
  };
  const option = (h: number) =>
    list.querySelector<HTMLElement>(`[data-key="${h}"]`)!;
  return { host, list, changes, hour, restsOn, option };
}

describe('bindScrollPicker on <uni-listbox>', () => {
  it('starts on the value', async () => {
    const wheel = await mount('5');
    expect(Math.round(wheel.list.scrollTop)).toBe(144);
    expect(wheel.option(5).style.getPropertyValue('--picker-offset')).toBe('0');
  });

  it('picks with the arrows, Home, End and typeahead, which move only focus in a Listbox', async () => {
    const wheel = await mount('5', ['7']);
    wheel.option(5).focus();
    await press('ArrowDown');
    await wheel.restsOn(6);
    // Past the disabled hour, as the Listbox moves focus.
    await press('ArrowDown');
    await wheel.restsOn(8);
    await press('End');
    await wheel.restsOn(12);
    await press('Home');
    await wheel.restsOn(1);
    await press('9');
    await wheel.restsOn(9);
    expect(wheel.changes).toEqual([
      'picker 6',
      'picker 8',
      'picker 12',
      'picker 1',
      'picker 9',
    ]);
    expect(document.activeElement).toBe(wheel.option(9));
  });

  it('follows the Listbox paging with Page Down', async () => {
    const wheel = await mount('2');
    wheel.option(2).focus();
    await press('PageDown');
    await expect.poll(() => Number(wheel.hour())).toBeGreaterThan(4);
    const hour = Number(wheel.hour());
    await wheel.restsOn(hour);
    expect(wheel.changes).toEqual([`picker ${hour}`]);
  });

  it('glides to an hour the list selects on a click', async () => {
    const wheel = await mount('5');
    await input.uniPointerDown('[data-key="6"]', 'left');
    await input.uniPointerUp('left');
    await wheel.restsOn(6);
    expect(wheel.changes).toEqual(['list 6']);
  });

  it('picks with the wheel and a mouse drag, which presses no option', async () => {
    const wheel = await mount('5');
    await input.uniPointerMove('[data-key="5"]', 'center');
    await input.uniWheel(0, 72);
    await wheel.restsOn(7);
    wheel.changes.length = 0;
    await input.uniPointerDown('[data-key="7"]', 'left');
    await input.uniPointerMove('[data-key="5"]', 'center');
    await wait(100);
    await input.uniPointerUp('left');
    await wheel.restsOn(9);
    expect(wheel.changes.filter((change) => change.startsWith('list'))).toEqual(
      [],
    );
    expect(wheel.changes.at(-1)).toBe('picker 9');
  });
});
