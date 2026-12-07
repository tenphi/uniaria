import { describe, expect, it } from 'vitest';

import { arrowDirection, navigationIntent } from './navigation';

describe('arrowDirection', () => {
  it('moves with the arrows of its axis only', () => {
    expect(arrowDirection('ArrowDown', { axis: 'vertical' })).toBe(1);
    expect(arrowDirection('ArrowUp', { axis: 'vertical' })).toBe(-1);
    expect(arrowDirection('ArrowRight', { axis: 'vertical' })).toBeNull();
    expect(arrowDirection('ArrowRight', { axis: 'horizontal' })).toBe(1);
    expect(arrowDirection('ArrowDown', { axis: 'horizontal' })).toBeNull();
  });

  it('takes all four arrows on both axes', () => {
    expect(
      ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].map((key) =>
        arrowDirection(key, { axis: 'both' }),
      ),
    ).toEqual([1, 1, -1, -1]);
  });

  it('swaps Left and Right right to left, never Up and Down', () => {
    expect(arrowDirection('ArrowRight', { axis: 'both', isRtl: true })).toBe(
      -1,
    );
    expect(
      arrowDirection('ArrowLeft', { axis: 'horizontal', isRtl: true }),
    ).toBe(1);
    expect(arrowDirection('ArrowDown', { axis: 'both', isRtl: true })).toBe(1);
  });

  it('ignores other keys', () => {
    expect(arrowDirection('Home', { axis: 'both' })).toBeNull();
  });
});

describe('navigationIntent', () => {
  const press = (
    key: string,
    modifiers: Partial<
      Record<'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey', boolean>
    > = {},
  ) => ({
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...modifiers,
  });
  const neither = { isExtending: false, isFocusOnly: false };

  it('extends with Shift and moves focus alone with Ctrl', () => {
    expect(navigationIntent(press('ArrowDown'))).toEqual(neither);
    expect(navigationIntent(press('ArrowDown', { shiftKey: true }))).toEqual({
      isExtending: true,
      isFocusOnly: false,
    });
    expect(navigationIntent(press('ArrowDown', { ctrlKey: true }))).toEqual({
      isExtending: false,
      isFocusOnly: true,
    });
    expect(
      navigationIntent(press('ArrowUp', { ctrlKey: true, shiftKey: true })),
    ).toEqual({ isExtending: true, isFocusOnly: true });
  });

  it('leaves Ctrl with a Page key to the browser, which switches tabs', () => {
    expect(navigationIntent(press('PageDown', { ctrlKey: true }))).toBe(
      undefined,
    );
    expect(
      navigationIntent(press('PageUp', { ctrlKey: true, shiftKey: true })),
    ).toBe(undefined);
    expect(
      navigationIntent(press('PageUp', { ctrlKey: true }), { isApple: true }),
    ).toBe(undefined);
    expect(navigationIntent(press('PageUp', { shiftKey: true }))).toEqual({
      isExtending: true,
      isFocusOnly: false,
    });
  });

  it('moves focus alone with Alt on Apple devices', () => {
    const apple = { isApple: true };
    expect(
      navigationIntent(press('ArrowDown', { altKey: true }), apple),
    ).toEqual({ isExtending: false, isFocusOnly: true });
    expect(
      navigationIntent(press('Home', { altKey: true, shiftKey: true }), apple),
    ).toEqual({ isExtending: true, isFocusOnly: true });
  });

  it('takes Ctrl and Meta with Home and End, to the corners', () => {
    expect(navigationIntent(press('Home', { ctrlKey: true }))).toEqual(neither);
    expect(
      navigationIntent(press('End', { metaKey: true, shiftKey: true }), {
        isApple: true,
      }),
    ).toEqual({ isExtending: true, isFocusOnly: false });
  });

  it('leaves the modifiers the page keeps', () => {
    expect(navigationIntent(press('ArrowLeft', { altKey: true }))).toBe(
      undefined,
    );
    expect(navigationIntent(press('ArrowLeft', { metaKey: true }))).toBe(
      undefined,
    );
    expect(
      navigationIntent(press('ArrowLeft', { metaKey: true }), {
        isApple: true,
      }),
    ).toBeUndefined();
    expect(
      navigationIntent(press('ArrowUp', { ctrlKey: true }), { isApple: true }),
    ).toBeUndefined();
  });
});
