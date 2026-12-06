import { describe, expect, it } from 'vitest';

import { resizeBox, resizeMessage } from './resize';

const box = { x: 100, y: 100, width: 200, height: 100 };

describe('resizeBox', () => {
  it('moves the edges a handle holds, and keeps the others', () => {
    expect(resizeBox(box, 'se', 30, 20)).toEqual({
      x: 100,
      y: 100,
      width: 230,
      height: 120,
    });
    expect(resizeBox(box, 'nw', 30, 20)).toEqual({
      x: 130,
      y: 120,
      width: 170,
      height: 80,
    });
    // An edge ignores the other axis.
    expect(resizeBox(box, 'e', 30, 20)).toEqual({
      x: 100,
      y: 100,
      width: 230,
      height: 100,
    });
    expect(resizeBox(box, 'n', 30, -20)).toEqual({
      x: 100,
      y: 80,
      width: 200,
      height: 120,
    });
  });

  it('stops at the smallest and largest size, keeping the anchored edge', () => {
    const limits = {
      min: { width: 50, height: 40 },
      max: { width: 250, height: 150 },
    };
    expect(resizeBox(box, 'w', 500, 0, limits)).toEqual({
      x: 250,
      y: 100,
      width: 50,
      height: 100,
    });
    expect(resizeBox(box, 'se', 500, 500, limits)).toEqual({
      x: 100,
      y: 100,
      width: 250,
      height: 150,
    });
    // 1 by 1 without a minimum.
    expect(resizeBox(box, 'e', -500, 0).width).toBe(1);
  });

  it('keeps the box inside its bounds, moving or resizing', () => {
    const bounds = { left: 0, top: 0, right: 400, bottom: 300 };
    expect(resizeBox(box, 'se', 500, 500, { bounds })).toEqual({
      x: 100,
      y: 100,
      width: 300,
      height: 200,
    });
    expect(resizeBox(box, 'move', 500, -500, { bounds })).toEqual({
      x: 200,
      y: 0,
      width: 200,
      height: 100,
    });
  });

  it('keeps a ratio: a corner follows the edge that moved further, an edge grows about the middle', () => {
    expect(resizeBox(box, 'se', 100, 10, { aspect: 2 })).toEqual({
      x: 100,
      y: 100,
      width: 300,
      height: 150,
    });
    expect(resizeBox(box, 'se', 10, 100, { aspect: 2 })).toEqual({
      x: 100,
      y: 100,
      width: 400,
      height: 200,
    });
    expect(resizeBox(box, 'e', 100, 0, { aspect: 2 })).toEqual({
      x: 100,
      y: 75,
      width: 300,
      height: 150,
    });
    expect(resizeBox(box, 's', 0, 50, { aspect: 2 })).toEqual({
      x: 50,
      y: 100,
      width: 300,
      height: 150,
    });
  });

  it('fits a ratio inside the bounds on both axes', () => {
    const bounds = { left: 0, top: 0, right: 1000, bottom: 250 };
    // The bottom has 150 px of room, so the width stops at 300.
    expect(resizeBox(box, 'se', 600, 0, { aspect: 2, bounds })).toEqual({
      x: 100,
      y: 100,
      width: 300,
      height: 150,
    });
    // An edge grows the height about the middle, which has 100 px above.
    expect(resizeBox(box, 'e', 600, 0, { aspect: 2, bounds })).toEqual({
      x: 100,
      y: 50,
      width: 400,
      height: 200,
    });
  });
});

describe('resizeMessage', () => {
  it('says the new size, or the new place for a move', () => {
    expect(
      resizeMessage({
        key: 'a',
        label: 'Mail',
        handle: 'se',
        box: { x: 0, y: 0, width: 240, height: 160 },
      }),
    ).toBe('Mail resized to 240 by 160.');
    expect(
      resizeMessage({
        key: 'a',
        label: 'Mail',
        handle: 'move',
        box: { x: 10, y: 20, width: 240, height: 160 },
      }),
    ).toBe('Mail moved to 10, 20.');
  });
});
