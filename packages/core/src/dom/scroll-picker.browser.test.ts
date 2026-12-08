import { afterEach, describe, expect, it } from 'vitest';
import { commands } from 'vitest/browser';

import { isConsumedClick } from './consumed-click';
import { bindScrollPicker } from './scroll-picker';
import type { ScrollPickerOptions } from './scroll-picker';

/** Real input, from the commands `@uniaria/testing` registers. */
const input = commands as unknown as {
  uniPointerDown(selector: string, button: 'left'): Promise<void>;
  uniPointerMove(selector: string, where: 'center' | 'outside'): Promise<void>;
  uniPointerUp(button: 'left'): Promise<void>;
  uniWheel(deltaX: number, deltaY: number): Promise<void>;
  uniKeyDown(key: string): Promise<void>;
  uniKeyUp(key: string): Promise<void>;
  uniEmulateMedia(features: { reducedMotion: 'reduce' | null }): Promise<void>;
};

const cleanups: (() => void)[] = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  document.body.replaceChildren();
  await input.uniEmulateMedia({ reducedMotion: null });
});

const frame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

async function press(key: string) {
  await input.uniKeyDown(key);
  await input.uniKeyUp(key);
}

interface MountOptions extends ScrollPickerOptions {
  readonly selected?: number;
  readonly disabled?: readonly number[];
  /** Attributes on the listbox, such as `aria-readonly="true"`. */
  readonly attributes?: string;
  /** Extra inline styles on the listbox. */
  readonly style?: string;
  readonly isHorizontal?: boolean;
  readonly isRightToLeft?: boolean;
  /** The option Tab enters at, else the selected one. */
  readonly tabStop?: number;
}

/**
 * A 180px wheel of 12 hours, 36px each, with room at both ends for the
 * first and last to reach the center, so option `i` is centered at a
 * scroll of `36 * i`. It behaves as UniAria's Listbox does: the list is
 * no tab stop of its own (Firefox makes a scroller one), a press
 * focuses an option and its click selects it, and the arrows, Home and End
 * move focus only, then scroll the focused option into view. What the
 * picker selects, it selects as a consumer would.
 */
function mount(options: MountOptions = {}) {
  const { selected = 0, disabled = [], isHorizontal = false } = options;
  const axis = isHorizontal
    ? 'display: flex; width: 180px; padding-inline: 72px; overflow-x: auto; scroll-snap-type: x mandatory;'
    : 'height: 180px; padding-block: 72px; overflow-y: auto; scroll-snap-type: y mandatory;';
  const host = document.createElement('div');
  host.dir = options.isRightToLeft ? 'rtl' : 'ltr';
  host.innerHTML = `
    <button id="before">Before</button>
    <div role="listbox" id="wheel" aria-label="Hour" tabindex="-1"
      ${options.attributes ?? ''}
      ${isHorizontal ? 'aria-orientation="horizontal"' : ''}
      style="box-sizing: border-box; margin: 0; ${axis} ${options.style ?? ''}">
      ${Array.from(
        { length: 12 },
        (_, index) => `
        <div role="option" id="o${index}"
          style="box-sizing: border-box; flex: none; width: ${isHorizontal ? '36px' : 'auto'}; height: 36px; scroll-snap-align: center"
          ${disabled.includes(index) ? 'aria-disabled="true"' : 'tabindex="-1"'}
          aria-selected="${index === selected}">${index + 1}</div>`,
      ).join('')}
    </div>`;
  document.body.append(host);
  const list = host.querySelector<HTMLElement>('#wheel')!;
  const items = [...list.querySelectorAll<HTMLElement>('[role="option"]')];
  const tabStop = items[options.tabStop ?? selected];
  if (tabStop?.hasAttribute('tabindex')) tabStop.tabIndex = 0;
  const log: string[] = [];
  const choose = (index: number) => {
    items.forEach((item, at) => {
      item.setAttribute('aria-selected', String(at === index));
    });
  };
  const indexOf = (target: EventTarget | null) =>
    items.indexOf((target as Element).closest('[role="option"]') as never);
  list.addEventListener('pointerdown', (event) => {
    items[indexOf(event.target)]?.focus({ preventScroll: true });
  });
  list.addEventListener('click', (event) => {
    const index = indexOf(event.target);
    if (event.defaultPrevented || isConsumedClick(event)) {
      log.push(`consumed click ${index}`);
    } else if (
      index !== -1 &&
      items[index]!.getAttribute('aria-disabled') !== 'true'
    ) {
      log.push(`click ${index}`);
      choose(index);
    }
  });
  list.addEventListener('keydown', (event) => {
    const from = indexOf(event.target);
    if (from === -1) return;
    const enabled = items.filter((item) => item.hasAttribute('tabindex'));
    const at = enabled.indexOf(items[from]!);
    const to =
      event.key === 'ArrowDown'
        ? enabled[at + 1]
        : event.key === 'ArrowUp'
          ? enabled[at - 1]
          : event.key === 'Home'
            ? enabled[0]
            : event.key === 'End'
              ? enabled.at(-1)
              : undefined;
    if (!to) return;
    event.preventDefault();
    to.focus({ preventScroll: true });
    to.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  const unbind = bindScrollPicker(list, {
    ...options,
    onSelect: (index, details) => {
      log.push(`select ${index}`);
      expect(details.element).toBe(items[index]);
      choose(index);
      options.onSelect?.(index, details);
    },
  });
  cleanups.push(unbind);
  const scroll = () =>
    Math.round(isHorizontal ? Math.abs(list.scrollLeft) : list.scrollTop);
  const offsets = () =>
    items.map((item) => item.style.getPropertyValue('--picker-offset'));
  const value = () =>
    items.findIndex((item) => item.getAttribute('aria-selected') === 'true');
  /** Waits for the wheel to rest with option `index` centered. */
  const restsOn = async (index: number) => {
    await expect.poll(scroll, { timeout: 4000 }).toBe(36 * index);
    await wait(200);
    expect(scroll()).toBe(36 * index);
  };
  return {
    list,
    items,
    log,
    unbind,
    choose,
    scroll,
    offsets,
    value,
    restsOn,
  };
}

describe('bindScrollPicker', () => {
  it('starts on the selected option and writes each option its offset', () => {
    const wheel = mount({ selected: 4 });
    expect(wheel.scroll()).toBe(144);
    expect(wheel.offsets().slice(2, 7)).toEqual(['-2', '-1', '0', '1', '2']);
    wheel.unbind();
    expect(wheel.offsets().every((offset) => offset === '')).toBe(true);
  });

  it('writes fractional offsets while a drag holds the list between options', async () => {
    const wheel = mount({ selected: 4 });
    await input.uniPointerDown('#o4', 'left');
    // 42px down from its center: the content follows, back by 7/6 options.
    await input.uniPointerMove('#o4', 'outside');
    await expect
      .poll(() => parseFloat(wheel.offsets()[4]!))
      .toBeCloseTo(7 / 6, 2);
    expect(parseFloat(wheel.offsets()[3]!)).toBeCloseTo(1 / 6, 2);
    await wait(100);
    await input.uniPointerUp('left');
    await wheel.restsOn(3);
    expect(wheel.offsets()[3]).toBe('0');
  });

  it('selects each option the center passes, and settles on the nearest enabled one', async () => {
    const wheel = mount({ selected: 0, disabled: [5] });
    for (const step of [1, 2, 3]) {
      wheel.list.scrollTop = 36 * step;
      await frame();
      await frame();
    }
    expect(wheel.log).toEqual(['select 1', 'select 2', 'select 3']);
    await wheel.restsOn(3);
    wheel.log.length = 0;
    // Toward the disabled option: it settles past it, where it leans.
    wheel.list.scrollTop = 36 * 5 + 2;
    await wheel.restsOn(6);
    expect(wheel.log).toEqual(['select 6']);
    expect(wheel.value()).toBe(6);
  });

  it('selects with the wheel', async () => {
    const wheel = mount({ selected: 2 });
    await input.uniPointerMove('#o2', 'center');
    await input.uniWheel(0, 72);
    await wheel.restsOn(4);
    expect(wheel.value()).toBe(4);
    expect(wheel.log.at(-1)).toBe('select 4');
  });

  it('glides to an option the list selects, selecting nothing on the way', async () => {
    const wheel = mount({ selected: 0 });
    await input.uniPointerDown('#o2', 'left');
    await input.uniPointerUp('left');
    await wheel.restsOn(2);
    // The press focused the option, and a pointer's focus selects nothing.
    expect(wheel.log).toEqual(['click 2']);
    expect(document.activeElement).toBe(wheel.items[2]);
    wheel.choose(8);
    await wheel.restsOn(8);
    expect(wheel.log).toEqual(['click 2']);
  });

  it('follows a mouse drag while it is held, and its release clicks nothing', async () => {
    const wheel = mount({ selected: 4 });
    await input.uniPointerDown('#o4', 'left');
    // Up by two options: the content follows, so the center moves down two.
    await input.uniPointerMove('#o2', 'center');
    await expect.poll(() => wheel.value()).toBe(6);
    expect(wheel.list.style.getPropertyValue('scroll-snap-type')).toBe('none');
    // Held still before letting go, so it doesn't coast.
    await wait(100);
    await input.uniPointerUp('left');
    await wheel.restsOn(6);
    expect(wheel.value()).toBe(6);
    expect(wheel.log.filter((entry) => entry.startsWith('click'))).toEqual([]);
    // The list's own inline values come back.
    expect(wheel.list.style.getPropertyValue('scroll-snap-type')).toBe(
      'y mandatory',
    );
    expect(wheel.list.style.getPropertyValue('user-select')).toBe('');
  });

  it('pages with Page Up and Page Down, selecting only where it lands', async () => {
    const wheel = mount({ selected: 2 });
    wheel.items[2]!.focus();
    await press('PageDown');
    await wheel.restsOn(6);
    expect(wheel.log).toEqual(['select 6']);
    // Focus moved along, so the next key starts there.
    expect(document.activeElement).toBe(wheel.items[6]);
    await press('PageUp');
    await wheel.restsOn(2);
    expect(wheel.log).toEqual(['select 6', 'select 2']);
  });

  it("leaves a page key a list's own handler took", async () => {
    const wheel = mount({ selected: 2 });
    wheel.list.addEventListener('keydown', (event) => event.preventDefault());
    wheel.items[2]!.focus();
    await press('PageDown');
    await wait(300);
    expect(wheel.log).toEqual([]);
    expect(wheel.scroll()).toBe(72);
  });

  it('selects and centers the option a key moves focus to', async () => {
    const wheel = mount({ selected: 4, disabled: [6] });
    wheel.items[4]!.focus();
    await press('ArrowDown');
    await wheel.restsOn(5);
    expect(wheel.log).toEqual(['select 5']);
    // Past the disabled option, as the list moves focus.
    await press('ArrowDown');
    await wheel.restsOn(7);
    // The list scrolls the last option into view first; the glide still
    // ends on it.
    await press('End');
    await wheel.restsOn(11);
    expect(wheel.log).toEqual(['select 5', 'select 7', 'select 11']);
    expect(wheel.value()).toBe(11);
  });

  it('sends Tab on to the selected option, which the wheel may have moved', async () => {
    const wheel = mount({ selected: 4, tabStop: 1 });
    document.querySelector<HTMLElement>('#before')!.focus();
    await press('Tab');
    await expect.poll(() => document.activeElement).toBe(wheel.items[4]);
    // A browser may scroll the option Tab focused into view first.
    await wheel.restsOn(4);
    expect(wheel.log).toEqual([]);
  });

  it('selects nothing in a read-only list, and settles back on its value', async () => {
    const wheel = mount({ selected: 4, attributes: 'aria-readonly="true"' });
    wheel.list.scrollTop = 36 * 7;
    await wait(50);
    await wheel.restsOn(4);
    await input.uniPointerDown('#o4', 'left');
    await input.uniPointerMove('#o2', 'center');
    await input.uniPointerUp('left');
    await wheel.restsOn(4);
    expect(wheel.log.filter((entry) => entry.startsWith('select'))).toEqual([]);
    expect(wheel.value()).toBe(4);
  });

  it('jumps instead of gliding under reduced motion', async () => {
    await input.uniEmulateMedia({ reducedMotion: 'reduce' });
    await frame();
    await frame();
    const wheel = mount({ selected: 0 });
    wheel.choose(8);
    // The picker hears the selection once the mutation is delivered.
    await Promise.resolve();
    expect(wheel.scroll()).toBe(288);
  });

  it('centers inside scroll-padding, where snapping centers', async () => {
    // A 36px header over the list: the center is 108px from its top.
    const wheel = mount({
      selected: 4,
      style: 'scroll-padding-top: 36px; padding-block: 90px 54px',
    });
    expect(wheel.scroll()).toBe(144);
    expect(wheel.offsets()[4]).toBe('0');
    wheel.list.scrollTop = 36 * 6 + 3;
    await wheel.restsOn(6);
    expect(wheel.value()).toBe(6);
  });

  it('runs a horizontal list from the right in right-to-left text', async () => {
    const wheel = mount({
      selected: 3,
      isHorizontal: true,
      isRightToLeft: true,
    });
    expect(wheel.list.scrollLeft).toBeLessThanOrEqual(0);
    expect(wheel.scroll()).toBe(108);
    const center = wheel.list.getBoundingClientRect();
    const option = wheel.items[3]!.getBoundingClientRect();
    expect(Math.round(option.left + option.width / 2)).toBe(
      Math.round(center.left + center.width / 2),
    );
    // Toward the end: later options.
    wheel.list.scrollLeft = -(36 * 6 + 2);
    await wheel.restsOn(6);
    expect(wheel.value()).toBe(6);
  });

  it('stops listening once unbound', async () => {
    const wheel = mount({ selected: 0 });
    wheel.unbind();
    wheel.list.scrollTop = 72;
    await wait(300);
    expect(wheel.log).toEqual([]);
    expect(wheel.offsets()[2]).toBe('');
  });
});
