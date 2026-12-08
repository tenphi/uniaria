import { afterEach, describe, expect, it } from 'vitest';

import { directionBetween, indicatorStyle, measureBox } from './indicator';

/**
 * A list 400px wide with a 2px border and padding 5px 30px 5px 10px, and
 * three tabs of 60px by 20px with 4px before each.
 */
function list(options: { dir?: string; around?: string; list?: string } = {}) {
  const box = document.createElement('div');
  box.dir = options.dir ?? 'ltr';
  box.setAttribute('style', options.around ?? '');
  box.innerHTML =
    `<div style="display: flex; width: 400px; margin: 0; padding: 5px 30px 5px 10px; border: 2px solid; ${options.list ?? ''}">` +
    ['a', 'b', 'c']
      .map(
        (name) =>
          `<button data-name="${name}" style="flex: none; width: 60px; height: 20px; margin: 0; margin-inline-start: 4px; padding: 0; border: 0; box-sizing: border-box">${name}</button>`,
      )
      .join('') +
    '</div>';
  document.body.append(box);
  const container = box.firstElementChild as HTMLElement;
  const tab = (name: string) =>
    container.querySelector<HTMLElement>(`[data-name="${name}"]`)!;
  return { box, container, tab };
}

afterEach(() => {
  document.body.replaceChildren();
});

const rounded = (box: ReturnType<typeof measureBox>) =>
  Object.fromEntries(
    Object.entries(box).map(([side, value]) => [side, Math.round(value)]),
  );

describe('measureBox', () => {
  it("measures a tab's border box against the list's padding box", () => {
    const { container, tab } = list();
    expect(rounded(measureBox(tab('b'), container))).toEqual({
      start: 78,
      end: 302,
      top: 5,
      bottom: 5,
      width: 60,
      height: 20,
    });
  });

  it('measures start and end from the right in right-to-left text', () => {
    const { container, tab } = list({ dir: 'rtl' });
    expect(rounded(measureBox(tab('a'), container))).toMatchObject({
      start: 34,
      end: 346,
    });
  });

  it('leaves out a scale around the list and a transform on the tab', () => {
    const { container, tab } = list({
      around: 'transform: scale(0.5); transform-origin: 0 0',
    });
    tab('c').style.transform = 'scale(0.8)';
    expect(rounded(measureBox(tab('c'), container))).toMatchObject({
      start: 142,
      width: 60,
      height: 20,
    });
  });

  it("measures over a scrolled list's content", () => {
    const { container, tab } = list({ list: 'width: 100px; overflow: auto' });
    container.scrollLeft = 50;
    expect(rounded(measureBox(tab('c'), container)).start).toBe(142);
  });

  it('keeps right to left right in a scrolled list', () => {
    const { container, tab } = list({
      dir: 'rtl',
      list: 'width: 100px; overflow: auto',
    });
    container.scrollLeft = -50;
    expect(rounded(measureBox(tab('c'), container)).start).toBe(162);
  });
});

describe('directionBetween', () => {
  it('is physical along the orientation, and none without both', () => {
    const { tab } = list();
    expect(directionBetween(tab('a'), tab('c'), 'horizontal')).toBe('right');
    expect(directionBetween(tab('c'), tab('a'), 'horizontal')).toBe('left');
    expect(directionBetween(tab('a'), tab('a'), 'horizontal')).toBe('none');
    expect(directionBetween(null, tab('a'), 'horizontal')).toBe('none');
    document.body.replaceChildren();
    const rtl = list({ dir: 'rtl' });
    expect(directionBetween(rtl.tab('a'), rtl.tab('b'), 'horizontal')).toBe(
      'left',
    );
  });

  it('is up or down in a column', () => {
    const { tab } = list({ list: 'flex-direction: column' });
    expect(directionBetween(tab('a'), tab('b'), 'vertical')).toBe('down');
    expect(directionBetween(tab('c'), tab('a'), 'vertical')).toBe('up');
  });
});

describe('indicatorStyle', () => {
  it('writes the box in pixels, and removes it without one', () => {
    expect(
      indicatorStyle('tabs-indicator', {
        start: 14.0000001,
        end: 1,
        top: 2,
        bottom: 3,
        width: 60.25,
        height: 20,
      }),
    ).toEqual({
      '--tabs-indicator-start': '14px',
      '--tabs-indicator-end': '1px',
      '--tabs-indicator-top': '2px',
      '--tabs-indicator-bottom': '3px',
      '--tabs-indicator-width': '60.25px',
      '--tabs-indicator-height': '20px',
    });
    expect(indicatorStyle('x', null)['--x-start']).toBeUndefined();
  });
});
