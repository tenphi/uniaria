import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createSafeArea } from './safe-area';

/** A popup box at `left`, `top`, `width` × `height`. */
function popup(left: number, top: number, width = 140, height = 100) {
  return {
    isConnected: true,
    getBoundingClientRect: () => ({
      left,
      top,
      right: left + width,
      bottom: top + height,
      width,
      height,
    }),
  } as unknown as Element;
}

describe('createSafeArea', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('holds back a hover inside the triangle that comes closer to the popup', () => {
    const area = createSafeArea();
    const onRest = vi.fn();
    // A submenu beside its trigger item, from (200, 100) down.
    area.start({ x: 150, y: 110 }, popup(200, 100));
    expect(area.isActive()).toBe(true);
    expect(area.contains({ x: 160, y: 120 }, onRest)).toBe(true);
    expect(area.contains({ x: 175, y: 135 }, onRest)).toBe(true);
    expect(onRest).not.toHaveBeenCalled();
  });

  it('lets a hover outside the triangle through', () => {
    const area = createSafeArea();
    const onRest = vi.fn();
    area.start({ x: 150, y: 110 }, popup(200, 100));
    // Straight down, away from the popup's edge.
    expect(area.contains({ x: 120, y: 160 }, onRest)).toBe(false);
    // Above the popup's top corner and its slack.
    expect(area.contains({ x: 190, y: 80 }, onRest)).toBe(false);
  });

  it('lets a hover through once the pointer moves away from the popup', () => {
    const area = createSafeArea();
    const onRest = vi.fn();
    area.start({ x: 150, y: 110 }, popup(200, 100));
    expect(area.contains({ x: 180, y: 130 }, onRest)).toBe(true);
    expect(area.contains({ x: 170, y: 128 }, onRest)).toBe(false);
  });

  it('takes the hover it held back once the pointer rests, and ends', () => {
    const area = createSafeArea({ restTimeout: 300 });
    const onRest = vi.fn();
    area.start({ x: 150, y: 110 }, popup(200, 100));
    expect(area.contains({ x: 160, y: 120 }, onRest)).toBe(true);
    vi.advanceTimersByTime(200);
    // Another move restarts the rest.
    expect(area.contains({ x: 170, y: 125 }, onRest)).toBe(true);
    vi.advanceTimersByTime(200);
    expect(onRest).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(onRest).toHaveBeenCalledTimes(1);
    expect(area.isActive()).toBe(false);
    expect(area.contains({ x: 175, y: 128 }, onRest)).toBe(false);
  });

  it('reaches a popup on the other side, right to left or flipped', () => {
    const area = createSafeArea();
    const onRest = vi.fn();
    // The popup ends at 100, left of the pointer.
    area.start({ x: 150, y: 110 }, popup(-40, 100));
    expect(area.contains({ x: 140, y: 120 }, onRest)).toBe(true);
    expect(area.contains({ x: 160, y: 120 }, onRest)).toBe(false);
  });

  it('works along y for a popup below its trigger', () => {
    const area = createSafeArea();
    const onRest = vi.fn();
    area.start({ x: 100, y: 50 }, popup(60, 100, 200, 100), 'y');
    expect(area.contains({ x: 110, y: 70 }, onRest)).toBe(true);
    expect(area.contains({ x: 0, y: 80 }, onRest)).toBe(false);
  });

  it('holds back nothing after stop() or once the popup is gone', () => {
    const area = createSafeArea();
    const onRest = vi.fn();
    area.start({ x: 150, y: 110 }, popup(200, 100));
    area.stop();
    expect(area.isActive()).toBe(false);
    expect(area.contains({ x: 160, y: 120 }, onRest)).toBe(false);

    const gone = popup(200, 100);
    area.start({ x: 150, y: 110 }, gone);
    Object.assign(gone, { isConnected: false });
    expect(area.contains({ x: 160, y: 120 }, onRest)).toBe(false);
    vi.runAllTimers();
    expect(onRest).not.toHaveBeenCalled();
  });
});
