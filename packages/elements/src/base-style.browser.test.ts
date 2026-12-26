/**
 * UniAria's constant inline styles (`PartProps.baseStyle`) on elements whose
 * style the page writes too, before the element starts and at any time later.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';

import './one-time-code-field';
import './slider';
import './splitter';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const find = (selector: string) =>
  document.querySelector<HTMLElement>(selector)!;
const panel = (key: string) =>
  find(`[data-element="Panel"][data-key="${key}"]`);

async function showSplitter(style = '') {
  document.body.innerHTML = `<div style="--space: 10px"><uni-splitter>
    <div data-uni="splitter" style="width: 600px">
      <div data-element="Panel" data-key="a" style="${style}"></div>
      <div data-element="Handle" data-key="a" aria-label="a"></div>
      <div data-element="Panel" data-key="b"></div>
    </div>
  </uni-splitter></div>`;
  await settle();
}
const press = async () => {
  find('[role="slider"]').focus();
  await keyboard.press('ArrowRight');
};

async function showCode(style = '') {
  document.body.innerHTML = `<div style="--space: 10px"><uni-one-time-code-field>
    <div data-uni="one-time-code-field">
      <label data-element="Label">Code</label>
      <div data-element="Wrapper" style="width: 180px; height: 40px">
        <span data-element="Slot" data-key="0"></span>
        <input data-element="Input" style="${style}">
      </div>
    </div>
  </uni-one-time-code-field></div>`;
  await settle();
  return find('input') as HTMLInputElement;
}

const sides = (element: Element, name: string) => {
  const style = getComputedStyle(element);
  return ['top', 'right', 'bottom', 'left'].map((side) =>
    style.getPropertyValue(name.replace('*', side)),
  );
};

describe("a shorthand of the page's with a var(), and one part of it", () => {
  it.each([
    ['padding: var(--space); padding-left: 20px', 'padding-*'],
    ['margin: var(--space); margin-left: 20px', 'margin-*'],
    ['border: var(--space) solid; border-left-width: 20px', 'border-*-width'],
  ])('stays on a panel: "%s"', async (style, name) => {
    await showSplitter(style);
    expect(sides(panel('a'), name)).toEqual(['10px', '10px', '10px', '20px']);
    expect(getComputedStyle(panel('a')).flex).toBe('50 1 0px');
    await press();
    expect(sides(panel('a'), name)).toEqual(['10px', '10px', '10px', '20px']);
    expect(getComputedStyle(panel('a')).flex).toBe('51 1 0px');
  });

  it('stays on a panel as its flex', async () => {
    await showSplitter('--own: 2 1 0px; flex: var(--own); flex-basis: 90px');
    expect(getComputedStyle(panel('a')).flex).toBe('2 1 90px');
    await press();
    expect(getComputedStyle(panel('a')).flex).toBe('2 1 90px');
  });

  it("stays on a code's input, over the other sides of ours", async () => {
    const input = await showCode(
      'border: var(--space) solid; border-left-width: 20px; left: 5px; opacity: 0.5 !important',
    );
    expect(sides(input, 'border-*-width')).toEqual([
      '10px',
      '10px',
      '10px',
      '20px',
    ]);
    expect(getComputedStyle(input).position).toBe('absolute');
    expect(getComputedStyle(input).left).toBe('5px');
    expect(input.style.getPropertyPriority('opacity')).toBe('important');
  });

  it("stays on a slider's input, whose place it is", async () => {
    document.body.innerHTML = `<div style="--out: -4px"><uni-slider>
      <div data-uni="slider">
        <div data-element="Track" style="position: relative; width: 200px; height: 20px">
          <div data-element="Thumb" style="position: absolute; width: 20px; height: 20px">
            <input data-element="Input"
              style="padding: var(--out); padding-left: 1px; left: -4px">
          </div>
        </div>
      </div>
    </uni-slider></div>`;
    await settle();
    const input = find('input').getBoundingClientRect();
    const thumb = find('[data-element="Thumb"]').getBoundingClientRect();
    expect(input.left - thumb.left).toBe(-4);
  });
});

describe('a style that the page replaces or clears', () => {
  it.each([
    ['all of it', 'color: red'],
    ['with a flex-basis', 'flex-basis: 0px'],
  ])('a panel has its layout after the next change: %s', async (_name, css) => {
    await showSplitter();
    panel('a').style.cssText = css;
    await press();
    expect(getComputedStyle(panel('a')).flex).toBe('51 1 0px');
    expect(panel('a').offsetWidth).toBe(306);
    expect(panel('a').style.cssText).toContain(css);
  });

  it.each(['flex', 'flexGrow', 'flexBasis', 'flexShrink'] as const)(
    'a %s of the page that comes and goes',
    async (name) => {
      await showSplitter();
      const { style } = panel('a');
      style[name] = name === 'flexBasis' ? '90px' : '3';
      await press();
      style[name] = '';
      await press();
      expect(getComputedStyle(panel('a')).flex).toBe('52 1 0px');
    },
  );

  it('the root is hidden and shown', async () => {
    await showSplitter();
    const root = find('[data-uni="splitter"]');
    root.style.display = 'none';
    root.style.display = '';
    await press();
    expect(getComputedStyle(root).display).toBe('flex');
    root.style.display = 'none';
    panel('a').style.color = 'red';
    find('uni-splitter').setAttribute('orientation', 'vertical');
    await settle();
    expect(root.style.display).toBe('none');
  });

  it("a code's input lies over its slots again", async () => {
    const input = await showCode();
    input.style.cssText = 'color: red';
    await expect
      .poll(() => {
        input.focus();
        input.blur();
        return getComputedStyle(input).position;
      })
      .toBe('absolute');
  });
});

it("a panel that leaves its splitter keeps the page's flex-basis, and nothing of ours", async () => {
  await showSplitter('flex-basis: 120px');
  const files = panel('a');
  expect(getComputedStyle(files).flex).toBe('50 1 120px');
  files.remove();
  await settle();
  expect(files.style.flexBasis).toBe('120px');
  expect(getComputedStyle(files).flex).toBe('');
  const { cssText } = files.style;
  expect(cssText).toBe('flex-basis: 120px;');
});
