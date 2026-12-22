import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { createHostBinder } from '../../dom';
import { createInstance } from '../../runtime';
import { slider } from './slider';

const stops: (() => void)[] = [];

// The real cursor rests on an element no layout change moves: one under
// it that changes gets boundary events that would end a hover.
beforeEach(async () => {
  const rest = document.createElement('div');
  rest.dataset.rest = '';
  rest.style.cssText =
    'position: fixed; right: 0; bottom: 0; width: 8px; height: 8px';
  document.body.append(rest);
  await userEvent.hover(rest);
});

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

/** Lets the binder's element effects run after a flush. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

const thumbMarkup = (thumbs: number, isNamed: boolean) =>
  Array.from({ length: thumbs }, (_, index) =>
    isNamed
      ? `<div data-element="${index === 0 ? 'Thumb' : 'EndThumb'}">
          <input data-element="${index === 0 ? 'Input' : 'EndInput'}" type="range" />
        </div>`
      : `<div data-element="IndexedThumb" data-key="${index}">
          <input data-element="IndexedInput" data-key="${index}" type="range" />
        </div>`,
  ).join('');

/**
 * A started slider whose markup renders `thumbs` thumbs, indexed or named,
 * attached as the custom element does, with the props it starts with.
 */
function start(
  thumbs: number,
  props: Record<string, unknown>,
  { isNamed = false } = {},
) {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const host = document.createElement('div');
  host.innerHTML = `
    <div data-uni="slider">
      <span data-element="Label">Levels</span>
      <div data-element="Track" style="position: relative; width: 200px; height: 20px">
        ${thumbMarkup(thumbs, isNamed)}
      </div>
    </div>`;
  document.body.append(host);
  const instance = createInstance(slider, {
    props: props as never,
    env: { document },
  });
  const binder = createHostBinder(instance, host);
  /** Attaches the parts in `container`, as the element finds them. */
  const attachIn = (container: Element) => {
    for (const element of container.querySelectorAll<HTMLElement>(
      '[data-uni], [data-element]',
    )) {
      const name = element.dataset.element ?? 'Root';
      const part = `${name.charAt(0).toLowerCase()}${name.slice(1)}`;
      if (element.dataset.key === undefined) binder.attach(part, element);
      else binder.attachItem(part, element.dataset.key, element);
    }
  };
  attachIn(host);
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  const thumbAt = (index: number) =>
    host.querySelectorAll<HTMLElement>('[data-element$="Thumb"]')[index]!;
  const inputAt = (index: number) =>
    host.querySelectorAll<HTMLInputElement>('input')[index]!;
  const root = host.querySelector<HTMLElement>('[data-uni="slider"]')!;
  const rerender = (next: Record<string, unknown>) => {
    instance.setProps(next as never);
    instance.sync();
  };
  return { instance, host, attachIn, thumbAt, inputAt, root, rerender };
}

/** A mouse entering an element, as the browser reports it. */
const enter = (element: Element) =>
  element.dispatchEvent(
    new PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: false }),
  );

describe('a thumb whose key has no value', () => {
  it('is left alone: no inline styles, no attributes', async () => {
    const { thumbAt, inputAt } = start(4, { defaultValue: [20, 50, 80] });
    await settle();
    expect(thumbAt(2).style.touchAction).toBe('none');
    expect(inputAt(2).style.opacity).toBe('0');
    expect(thumbAt(3).style.length).toBe(0);
    expect(inputAt(3).style.length).toBe(0);
    expect(inputAt(3).hasAttribute('aria-valuetext')).toBe(false);
  });

  it('gets its styles once the value reaches it, and loses them after', async () => {
    const { thumbAt, inputAt, root, rerender } = start(4, {
      value: [20, 50, 80],
    });
    await settle();
    rerender({ value: [20, 50, 80, 90] });
    await settle();
    expect(thumbAt(3).style.touchAction).toBe('none');
    expect(inputAt(3).style.opacity).toBe('0');
    expect(thumbAt(3).style.getPropertyValue('--slider-position')).toBe('90%');
    expect(root.style.getPropertyValue('--slider-position-3')).toBe('90%');

    rerender({ value: [20, 50, 80] });
    await settle();
    expect(thumbAt(3).style.length).toBe(0);
    expect(inputAt(3).style.length).toBe(0);
    expect(root.style.getPropertyValue('--slider-position-3')).toBe('');
    expect(inputAt(3).hasAttribute('aria-valuetext')).toBe(false);
    expect(inputAt(3).hasAttribute('data-orientation')).toBe(false);
  });
});

describe('indexed parts', () => {
  it('follow every prop they copy', async () => {
    const { inputAt, thumbAt, rerender } = start(3, {
      value: [20, 50, 80],
      thumbLabels: ['Low', 'Mid', 'High'],
    });
    await settle();
    rerender({
      value: [20, 50, 80],
      thumbLabels: ['Low', 'Middle', 'High'],
      isInvalid: true,
      isReadOnly: true,
      isRequired: true,
      orientation: 'vertical',
      name: 'levels',
      formatOptions: { style: 'percent' },
      minValue: 0,
      maxValue: 1000,
    });
    await settle();
    const input = inputAt(1);
    expect(input.getAttribute('aria-label')).toBe('Middle');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-required')).toBe('true');
    expect(input.getAttribute('aria-readonly')).toBe('true');
    expect(input.getAttribute('aria-orientation')).toBe('vertical');
    expect(input.getAttribute('max')).toBe('80');
    expect(input.getAttribute('aria-valuetext')).toBe('5,000%');
    expect(thumbAt(1).hasAttribute('data-readonly')).toBe(true);
    expect(thumbAt(1).style.getPropertyValue('--slider-position')).toBe('5%');
  });
});

describe('named and indexed parts together', () => {
  it('warn once in development: render one set or the other', async () => {
    const { host, attachIn } = start(
      2,
      { defaultValue: [20, 80] },
      { isNamed: true },
    );
    const warnings = vi.mocked(console.warn);
    await settle();
    expect(warnings).not.toHaveBeenCalled();
    const extra = document.createElement('div');
    extra.innerHTML = thumbMarkup(2, false);
    host.querySelector('[data-element="Track"]')!.append(extra);
    attachIn(extra);
    await settle();
    expect(warnings).toHaveBeenCalledTimes(1);
    expect(String(warnings.mock.calls[0]?.[0])).toMatch(
      /slider: thumb 0 .*named .*indexed/,
    );
  });
});

describe('a press on the track', () => {
  it('focuses the thumb it moves without :focus-visible', async () => {
    const { instance, root, inputAt } = start(1, { defaultValue: 20 });
    await settle();
    const track = root.querySelector('[data-element="Track"]')!;
    const box = track.getBoundingClientRect();
    const press = (type: string) =>
      track.dispatchEvent(
        new PointerEvent(type, {
          pointerId: 9,
          pointerType: 'mouse',
          isPrimary: true,
          bubbles: true,
          cancelable: true,
          clientX: box.left + box.width * 0.6,
          clientY: box.top + box.height / 2,
        }),
      );
    press('pointerdown');
    expect(document.activeElement).toBe(inputAt(0));
    expect(inputAt(0).matches(':focus-visible')).toBe(false);
    press('pointerup');
    expect(instance.getState().value).toBe(60);
  });
});

describe('focus and hover as the count changes', () => {
  it('forget an indexed thumb the value no longer has', async () => {
    const { instance, thumbAt, inputAt, rerender } = start(4, {
      value: [20, 50, 80, 90],
    });
    await settle();
    inputAt(3).focus();
    enter(thumbAt(3));
    await settle();
    expect(instance.getState().focusedThumb).toBe(3);
    expect(thumbAt(3).hasAttribute('data-hovered')).toBe(true);

    rerender({ value: [20, 50, 80] });
    await settle();
    expect(instance.getState().focusedThumb).toBeNull();
    expect(inputAt(3).hasAttribute('data-focused')).toBe(false);
    expect(thumbAt(3).hasAttribute('data-hovered')).toBe(false);
    // Thumb 3 again, with the pointer elsewhere: no hover is left for it.
    inputAt(3).blur();
    rerender({ value: [20, 50, 80, 90] });
    await settle();
    expect(thumbAt(3).hasAttribute('data-hovered')).toBe(false);
    expect(instance.getState().focusedThumb).toBeNull();
  });

  it('forget a named thumb the value no longer has', async () => {
    const { instance, thumbAt, inputAt, rerender } = start(
      2,
      { value: [20, 80] },
      { isNamed: true },
    );
    await settle();
    inputAt(1).focus();
    enter(thumbAt(1));
    await settle();
    expect(instance.getState().focusedThumb).toBe(1);
    expect(thumbAt(1).hasAttribute('data-hovered')).toBe(true);

    rerender({ value: [20] });
    await settle();
    expect(instance.getState().focusedThumb).toBeNull();
    expect(inputAt(1).hasAttribute('data-focused')).toBe(false);
    expect(thumbAt(1).hasAttribute('data-hovered')).toBe(false);
  });

  it('take a thumb focused before the value reaches it', async () => {
    const { instance, inputAt, rerender } = start(4, { value: [20, 50, 80] });
    await settle();
    inputAt(3).focus();
    await settle();
    expect(instance.getState().focusedThumb).toBeNull();

    rerender({ value: [20, 50, 80, 90] });
    await settle();
    expect(instance.getState().focusedThumb).toBe(3);
    expect(inputAt(3).hasAttribute('data-focused')).toBe(true);
  });
});
