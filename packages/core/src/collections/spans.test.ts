import { describe, expect, it } from 'vitest';

import { fitSpan, isSpanFree, spanValueOnGrid, stackSpans } from './spans';

const range = { min: 0, max: 1440, step: 15 };
const span = { id: 'a', track: 'mon', start: 540, end: 600 };

describe('spanValueOnGrid', () => {
  it('snaps from the range’s start, inside it, with the rounding given', () => {
    expect(spanValueOnGrid(547, range)).toBe(540);
    expect(spanValueOnGrid(548, range)).toBe(555);
    expect(spanValueOnGrid(554, range, Math.floor)).toBe(540);
    expect(spanValueOnGrid(541, range, Math.ceil)).toBe(555);
    expect(spanValueOnGrid(-30, range)).toBe(0);
    expect(spanValueOnGrid(2000, range)).toBe(1440);
    // From the start of the range, not from 0.
    expect(spanValueOnGrid(14, { min: 5, max: 100, step: 10 })).toBe(15);
    expect(
      spanValueOnGrid(0.30000000000000004, { min: 0, max: 1, step: 0.1 }),
    ).toBe(0.3);
  });
});

describe('fitSpan', () => {
  it('keeps the start and moves the end to the size limits', () => {
    expect(fitSpan({ ...span, end: 545 }, 'start', range)).toMatchObject({
      start: 540,
      end: 555,
    });
    expect(
      fitSpan({ ...span, end: 900 }, 'start', { ...range, maxSize: 120 }),
    ).toMatchObject({ start: 540, end: 660 });
    expect(fitSpan({ ...span, end: 2000 }, 'start', range)).toMatchObject({
      end: 1440,
    });
  });

  it('keeps the end and moves the start, and never goes below the step', () => {
    expect(
      fitSpan({ ...span, start: 595 }, 'end', { ...range, minSize: 5 }),
    ).toMatchObject({ start: 585, end: 600 });
    expect(
      fitSpan({ ...span, start: -60 }, 'end', { ...range, minSize: 30 }),
    ).toMatchObject({ start: 0, end: 600 });
  });

  it('slides a span whole inside the range', () => {
    expect(
      fitSpan({ ...span, start: 1420, end: 1480 }, 'size', range),
    ).toMatchObject({ start: 1380, end: 1440 });
    expect(
      fitSpan({ ...span, start: -20, end: 40 }, 'size', range),
    ).toMatchObject({ start: 0, end: 60 });
  });

  it('holds a slid span to the size limits too', () => {
    expect(
      fitSpan({ ...span, start: 10, end: 11 }, 'size', {
        ...range,
        minSize: 30,
      }),
    ).toMatchObject({ start: 10, end: 40 });
    expect(
      fitSpan({ ...span, start: -100, end: 400 }, 'size', {
        min: 0,
        max: 240,
        step: 15,
      }),
    ).toMatchObject({ start: 0, end: 240 });
    expect(
      fitSpan({ ...span, start: 600, end: 900 }, 'size', {
        ...range,
        maxSize: 120,
      }),
    ).toMatchObject({ start: 600, end: 720 });
  });

  it('moves the kept edge back when the shortest span would cross the range', () => {
    const day = { min: 0, max: 240, step: 15, minSize: 30 };
    expect(
      fitSpan({ ...span, start: 225, end: 240 }, 'start', day),
    ).toMatchObject({ start: 210, end: 240 });
    expect(fitSpan({ ...span, start: 0, end: 10 }, 'end', day)).toMatchObject({
      start: 0,
      end: 30,
    });
    expect(
      fitSpan({ ...span, start: 200, end: 300 }, 'end', day),
    ).toMatchObject({ start: 200, end: 240 });
  });

  it('keeps a span inside a range shorter than its shortest', () => {
    expect(
      fitSpan({ ...span, start: 0, end: 10 }, 'size', {
        min: 0,
        max: 20,
        step: 15,
        minSize: 30,
      }),
    ).toMatchObject({ start: 0, end: 20 });
  });
});

describe('isSpanFree', () => {
  const spans = [
    span,
    { id: 'b', track: 'mon', start: 600, end: 660 },
    { id: 'c', track: 'tue', start: 540, end: 600 },
  ];

  it('lets spans touch and share a range on other tracks, but not overlap', () => {
    expect(isSpanFree(spans, span)).toBe(true);
    expect(isSpanFree(spans, { ...span, end: 615 })).toBe(false);
    expect(
      isSpanFree(spans, { ...span, track: 'tue', start: 600, end: 615 }),
    ).toBe(true);
  });
});

describe('stackSpans', () => {
  it('puts overlapping spans side by side, and lone ones alone', () => {
    const lanes = stackSpans([
      { id: 'a', track: 'mon', start: 0, end: 60 },
      { id: 'b', track: 'mon', start: 30, end: 90 },
      { id: 'c', track: 'mon', start: 60, end: 120 },
      // Touches c's end only: a group of its own.
      { id: 'd', track: 'mon', start: 120, end: 180 },
      { id: 'e', track: 'tue', start: 0, end: 60 },
    ]);
    expect(Object.fromEntries(lanes)).toEqual({
      a: { lane: 0, lanes: 2 },
      b: { lane: 1, lanes: 2 },
      // a ended at 60, so c takes its lane.
      c: { lane: 0, lanes: 2 },
      d: { lane: 0, lanes: 1 },
      e: { lane: 0, lanes: 1 },
    });
  });
});
