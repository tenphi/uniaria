import { describe, expect, it } from 'vitest';

import {
  boundsOf,
  carryLayout,
  endDelta,
  fitLayout,
  handleBounds,
  homeDelta,
  initialLayout,
  isAbsolute,
  isCollapsed,
  isSameLayout,
  keepLocked,
  keepPixels,
  resizeAt,
  resizePanel,
  settle,
  toPercent,
  toggleTarget,
} from './layout';
import type { PanelBounds, PanelSizes } from './layout';

const bounds = (...sizes: PanelSizes[]): PanelBounds[] =>
  sizes.map((each) => boundsOf(each, 400));

function expectLayout(actual: readonly number[], expected: number[]): void {
  expect(actual).toHaveLength(expected.length);
  expected.forEach((size, index) => expect(actual[index]).toBeCloseTo(size, 6));
}

describe('sizes', () => {
  it('reads numbers and plain text as percent, px and rem against the space', () => {
    expect(toPercent(30, 400)).toBe(30);
    expect(toPercent('30' as never, 400)).toBe(30);
    expect(toPercent('100px', 400)).toBe(25);
    expect(toPercent('16rem', 512)).toBe(50);
    expect(toPercent('10rem', 400, 20)).toBe(50);
    expect(toPercent(' 80px ' as never, 400)).toBe(20);
  });

  it('leaves pixel sizes unknown until the space is measured', () => {
    expect(toPercent('100px', 0)).toBeUndefined();
    expect(toPercent(undefined, 400)).toBeUndefined();
    expect(toPercent('wide' as never, 400)).toBeUndefined();
    expect(isAbsolute('240px')).toBe(true);
    expect(isAbsolute('16rem')).toBe(true);
    expect(isAbsolute(30)).toBe(false);
  });

  it('keeps bounds inside 0 to 100, the maximum above the minimum and the collapsed size below it', () => {
    expect(
      boundsOf({ minSize: 30, maxSize: 20, collapsedSize: 40 }, 400),
    ).toEqual({
      min: 30,
      max: 30,
      isCollapsible: false,
      collapsed: 30,
      initial: undefined,
    });
    expect(boundsOf({ defaultSize: 140, minSize: -5 }, 400)).toMatchObject({
      min: 0,
      max: 100,
      initial: 100,
    });
  });
});

describe('settle', () => {
  const panel = boundsOf({ minSize: 20, isCollapsible: true }, 400);

  it('collapses past half the way from the minimum for a pointer', () => {
    expect(settle(panel, 15, 50)).toBe(20);
    expect(settle(panel, 9, 50)).toBe(0);
    expect(settle(panel, 11, 0)).toBe(20);
    expect(settle(panel, 9, 0)).toBe(0);
  });

  it('collapses one step past the minimum for keys', () => {
    expect(settle(panel, 19, 20, 1)).toBe(0);
    expect(settle(panel, 1, 0, 1)).toBe(20);
  });

  it('stops a panel that can’t collapse at its minimum', () => {
    expect(settle(boundsOf({ minSize: 20 }, 400), 5, 50)).toBe(20);
  });
});

describe('resizeAt', () => {
  it('grows the panel on the side the handle moves away from', () => {
    const panels = bounds({}, {});
    expectLayout(resizeAt([50, 50], panels, 0, 10), [60, 40]);
    expectLayout(resizeAt([50, 50], panels, 0, -10), [40, 60]);
  });

  it('passes the rest to the next panel past one at its minimum', () => {
    const panels = bounds({ minSize: 10 }, { minSize: 30 }, { minSize: 10 });
    expectLayout(resizeAt([25, 50, 25], panels, 0, 25), [50, 30, 20]);
    expectLayout(resizeAt([25, 50, 25], panels, 0, 80), [60, 30, 10]);
    expectLayout(resizeAt([25, 50, 25], panels, 1, -40), [10, 30, 60]);
  });

  it('stops at the growing panel’s maximum', () => {
    const panels = bounds({ maxSize: 60 }, {});
    expectLayout(resizeAt([50, 50], panels, 0, 30), [60, 40]);
  });

  it('returns the same layout when nothing can move', () => {
    const layout = [10, 90];
    const panels = bounds({ minSize: 10 }, {});
    expect(resizeAt(layout, panels, 0, -5)).toBe(layout);
    expect(resizeAt(layout, panels, 0, 0)).toBe(layout);
    expect(resizeAt(layout, panels, 1, 5)).toBe(layout);
  });

  it('collapses and opens a collapsible panel by the threshold', () => {
    const panels = bounds({ minSize: 20, isCollapsible: true }, {});
    expectLayout(resizeAt([50, 50], panels, 0, -35), [20, 80]);
    expectLayout(resizeAt([50, 50], panels, 0, -42.5), [0, 100]);
    expectLayout(resizeAt([20, 80], panels, 0, -1, 1), [0, 100]);
    expectLayout(resizeAt([0, 100], panels, 0, 1, 1), [20, 80]);
  });
});

describe('locked handles', () => {
  const three = bounds({}, {}, {});

  it('moves nothing at a locked handle', () => {
    const layout = [30, 40, 30];
    expect(resizeAt(layout, three, 0, 10, 0.5, [true, false])).toBe(layout);
    expectLayout(
      resizeAt(layout, three, 1, 10, 0.5, [true, false]),
      [30, 50, 20],
    );
  });

  it('shrinks no panel past a locked handle', () => {
    const panels = bounds({}, { minSize: 10 }, {});
    // Unlocked, the rest would come out of the last panel.
    expectLayout(resizeAt([30, 40, 30], panels, 0, 50), [80, 10, 10]);
    expectLayout(
      resizeAt([30, 40, 30], panels, 0, 50, 0.5, [false, true]),
      [60, 10, 30],
    );
    expectLayout(
      resizeAt([30, 40, 30], panels, 1, -50, 0.5, [true, false]),
      [30, 10, 60],
    );
  });

  it('gives a locked handle the range it would have, and the others theirs up to it', () => {
    expect(handleBounds([30, 40, 30], three, 0, [true, false])).toEqual({
      min: 0,
      max: 100,
    });
    expect(handleBounds([30, 40, 30], three, 0, [false, true])).toEqual({
      min: 0,
      max: 70,
    });
    expect(handleBounds([30, 40, 30], three, 1, [true, false])).toEqual({
      min: 0,
      max: 70,
    });
  });

  it('resizes a panel only through a handle that isn’t locked', () => {
    expectLayout(
      resizePanel([30, 40, 30], three, 1, 50, 1, [true, false]),
      [30, 50, 20],
    );
    const layout = [30, 40, 30];
    expect(resizePanel(layout, three, 0, 50, 1, [true, false])).toBe(layout);
  });
});

describe('keepLocked', () => {
  const three = bounds({}, {}, {});

  it('passes a layout through without a locked handle', () => {
    const next = [20, 50, 30];
    expect(keepLocked([30, 40, 30], next, [false, false], three, 0.5)).toBe(
      next,
    );
  });

  it('refuses a layout that moves a locked handle', () => {
    expect(
      keepLocked([30, 40, 30], [40, 30, 30], [true, false], three, 0.5),
    ).toBe(null);
  });

  it('puts a locked handle back where it sits, scaling the panels on each side', () => {
    // The first handle sits at 30.2 in the second layout: within tolerance.
    expectLayout(
      keepLocked([30, 40, 30], [30.2, 19.8, 50], [true, false], three, 0.5)!,
      [30, (19.8 / 69.8) * 70, (50 / 69.8) * 70],
    );
    expectLayout(
      keepLocked(
        [25, 25, 25, 25],
        [25, 10, 40, 25],
        [true, false, true],
        bounds({}, {}, {}, {}),
        0.5,
      )!,
      [25, 10, 40, 25],
    );
  });

  it('refuses a layout whose scaled panels would leave their bounds', () => {
    // Editor, at its minimum of 10, would scale to 10 / 70.4 * 70.
    expect(
      keepLocked(
        [30, 40, 30],
        [29.6, 10, 60.4],
        [true, false],
        bounds({}, { minSize: 10 }, {}),
        0.5,
      ),
    ).toBe(null);
  });
});

describe('Home, End and bounds', () => {
  const panels = bounds({ minSize: 10, maxSize: 60 }, {});

  it('Home and End move the panel before to its smallest and largest', () => {
    expect(homeDelta([25, 75], panels, 0)).toBe(-15);
    expect(endDelta([25, 75], panels, 0)).toBe(35);
  });

  it('a handle’s bounds are what its panel can reach from here', () => {
    expect(handleBounds([25, 75], panels, 0)).toEqual({ min: 10, max: 60 });
    const three = bounds({ minSize: 10 }, { minSize: 30 }, { minSize: 10 });
    expect(handleBounds([25, 50, 25], three, 0)).toEqual({ min: 10, max: 60 });
    expect(handleBounds([25, 50, 25], three, 1)).toEqual({ min: 30, max: 65 });
  });

  it('a collapsible panel’s smallest is collapsed', () => {
    const collapsible = bounds({ minSize: 20, isCollapsible: true }, {});
    expect(handleBounds([50, 50], collapsible, 0)).toEqual({
      min: 0,
      max: 100,
    });
  });
});

describe('fitLayout and initialLayout', () => {
  it('scales to 100 and settles each size into its bounds', () => {
    expectLayout(fitLayout([1, 3], bounds({}, {})), [25, 75]);
    expectLayout(fitLayout([80, 20], bounds({ maxSize: 60 }, {})), [60, 40]);
  });

  it('keeps a collapsed panel collapsed', () => {
    const panels = bounds({ minSize: 20, isCollapsible: true }, {}, {});
    expectLayout(fitLayout([0, 40, 40], panels), [0, 50, 50]);
  });

  it('starts panels at their default size, the others sharing the rest', () => {
    expectLayout(
      initialLayout(bounds({ defaultSize: 30 }, {}, { defaultSize: 20 })),
      [30, 50, 20],
    );
    expectLayout(initialLayout(bounds({}, {}, {})), [
      100 / 3,
      100 / 3,
      100 / 3,
    ]);
    expectLayout(initialLayout(bounds({ defaultSize: '100px' }, {})), [25, 75]);
  });
});

describe('carryLayout', () => {
  const panels = bounds({}, {}, { defaultSize: 20 });

  it('takes a layout by key as it is when every panel is in it', () => {
    expectLayout(
      carryLayout(
        { files: 30, editor: 50, preview: 20 },
        ['files', 'editor', 'preview'],
        panels,
      ),
      [30, 50, 20],
    );
  });

  it('keeps the shares of the panels that stay and starts a new one at its size', () => {
    expectLayout(
      carryLayout(
        { files: 25, editor: 75 },
        ['files', 'editor', 'preview'],
        panels,
      ),
      [20, 60, 20],
    );
  });

  it('shares the space of a panel that went', () => {
    expectLayout(
      carryLayout(
        { files: 25, editor: 50, preview: 25 },
        ['files', 'editor'],
        bounds({}, {}),
      ),
      [100 / 3, 200 / 3],
    );
  });

  it('starts over when no panel stays, and ignores what isn’t a size', () => {
    expectLayout(
      carryLayout(
        { other: 50, files: Number.NaN },
        ['files', 'editor'],
        bounds({}, {}),
      ),
      [50, 50],
    );
  });
});

describe('resizePanel and toggleTarget', () => {
  it('resizes through the handle after a panel, or before the last one', () => {
    const panels = bounds({}, {}, {});
    expectLayout(resizePanel([30, 40, 30], panels, 0, 10), [10, 60, 30]);
    expectLayout(resizePanel([30, 40, 30], panels, 2, 10), [30, 60, 10]);
  });

  it('toggles the panel before, else the panel after when only it collapses', () => {
    expect(
      toggleTarget(bounds({ isCollapsible: true }, { isCollapsible: true }), 0),
    ).toBe(0);
    expect(toggleTarget(bounds({}, { isCollapsible: true }), 0)).toBe(1);
    expect(toggleTarget(bounds({}, {}), 0)).toBeNull();
  });

  it('is collapsed only at a collapsed size below the minimum', () => {
    const [panel] = bounds({ minSize: 20, isCollapsible: true });
    expect(isCollapsed(panel!, 0)).toBe(true);
    expect(isCollapsed(panel!, 20)).toBe(false);
    const [flat] = bounds({ isCollapsible: true });
    expect(isCollapsed(flat!, 0)).toBe(false);
  });
});

describe('keepPixels', () => {
  it('keeps a panel’s pixels and shares the difference by size', () => {
    expectLayout(keepPixels([25, 75], [true, false], 400, 800), [12.5, 87.5]);
    expectLayout(
      keepPixels([20, 40, 40], [true, false, false], 400, 200),
      [40, 30, 30],
    );
  });

  it('changes nothing without a panel that keeps its size or a space', () => {
    expect(keepPixels([25, 75], [false, false], 400, 800)).toEqual([25, 75]);
    expect(keepPixels([25, 75], [true, false], 0, 800)).toEqual([25, 75]);
  });

  it('compares layouts to a millionth', () => {
    expect(isSameLayout([50, 50], [50 + 1e-9, 50 - 1e-9])).toBe(true);
    expect(isSameLayout([50, 50], [51, 49])).toBe(false);
    expect(isSameLayout([50, 50], [50, 50, 0])).toBe(false);
  });
});
