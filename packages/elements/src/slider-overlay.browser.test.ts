/**
 * The consumer's inline styles on a slider's input, which UniAria lays over
 * the thumb (#616). Theirs win as they do in React, where they come after
 * UniAria's in one style: under any name (`left` and `inset-inline-start`
 * are one place) and side by side.
 */

import { afterEach, describe, expect, it } from 'vitest';

import './slider';

afterEach(() => document.body.replaceChildren());

/** The input's box against the 20 px thumb it lies over. */
function overlay(style: string, dir: 'ltr' | 'rtl') {
  document.body.innerHTML = `
    <uni-slider default-value="50" dir="${dir}">
      <div data-uni="slider">
        <span data-element="Label">Volume</span>
        <div data-element="Track" style="position: relative; width: 200px; height: 20px">
          <div data-element="Thumb" style="position: absolute; left: 90px; width: 20px; height: 20px">
            <input data-element="Input" style="${style}">
          </div>
        </div>
      </div>
    </uni-slider>`;
  const input = document.querySelector('input')!;
  const thumb = input.parentElement!.getBoundingClientRect();
  const box = input.getBoundingClientRect();
  return {
    input,
    box: [
      box.left - thumb.left,
      thumb.right - box.right,
      box.top - thumb.top,
      box.width,
      box.height,
    ].map(Math.round),
  };
}

describe.each(['ltr', 'rtl'] as const)('in a page from %s', (dir) => {
  const isRtl = dir === 'rtl';
  /** From the left, from the right, from the top, width, height. */
  const sides = (start: number, width = 20) =>
    isRtl ? [20 - start - width, start] : [start, 20 - start - width];

  it.each([
    ['', [0, 0, 0, 20, 20]],
    // Their size is in the way of the opposite side, as always in CSS.
    ['inset-inline-start: -4px', [...sides(-4), 0, 20, 20]],
    [isRtl ? 'right: -4px' : 'left: -4px', [...sides(-4), 0, 20, 20]],
    ['inset: -4px', [...sides(-4), -4, 20, 20]],
    ['top: -4px', [0, 0, -4, 20, 20]],
    ['inset-block-start: -4px', [0, 0, -4, 20, 20]],
    ['width: 44px', [...sides(0, 44), 0, 44, 20]],
    ['inline-size: 44px', [...sides(0, 44), 0, 44, 20]],
    ['height: 44px', [0, 0, 0, 20, 44]],
    ['block-size: 44px', [0, 0, 0, 20, 44]],
    ['margin-top: 3px', [0, 0, 3, 20, 20]],
    ['margin-inline-start: 3px', [...sides(3), 0, 20, 20]],
    [
      'inset: -12px; width: auto; height: auto; inline-size: 44px; block-size: 44px',
      [-12, -12, -12, 44, 44],
    ],
  ] as const)('"%s"', (style, expected) => {
    expect(overlay(style, dir).box).toEqual(expected);
  });
});

describe('what the page writes and reads', () => {
  const left = (input: HTMLElement) =>
    Math.round(
      input.getBoundingClientRect().left -
        input.parentElement!.getBoundingClientRect().left,
    );

  it.each([
    ['left', '4px'],
    ['inset-inline-start', '4px'],
    ['margin-left', '4px'],
  ])('a %s set later wins', (name, value) => {
    const { input } = overlay('', 'ltr');
    input.style.setProperty(name, value);
    expect(left(input)).toBe(4);
  });

  it('nothing writes to it as the value changes', async () => {
    const { input } = overlay('inset-inline-start: 4px', 'ltr');
    const records: MutationRecord[] = [];
    const observer = new MutationObserver((list) => records.push(...list));
    observer.observe(input, { attributeFilter: ['style'] });
    const host = document.querySelector('uni-slider')!;
    for (const value of [10, 60, 90]) {
      host.value = value;
      await Promise.resolve();
    }
    expect(input.value).toBe('90');
    expect(records).toEqual([]);
    observer.disconnect();
  });

  it('keeps their !important, variables and shorthands with one', () => {
    const { input } = overlay(
      '--side: 4px; margin: var(--side); opacity: 0.2 !important',
      'ltr',
    );
    const { style } = input;
    expect(style.getPropertyValue('--side')).toBe('4px');
    expect(style.margin).toBe('var(--side)');
    expect(style.opacity).toBe('0.2');
    expect(style.getPropertyPriority('opacity')).toBe('important');
    expect(left(input)).toBe(4);
    expect(input.getAttribute('style')).toMatch(
      /^position: absolute;.*--side: 4px; margin: var\(--side\); opacity: 0\.2 !important;$/,
    );
  });
});
