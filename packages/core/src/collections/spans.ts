/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/direct-manipulation/spans.ts):
 * Copyright 2026 Vercel, Inc.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * The math of spans on tracks (issue #123), DOM-free: events in a week
 * calendar's days, bars in a Gantt chart's rows, clips on a video editor's
 * layers. A span runs from `start` to `end` on its track, in the track's
 * own units, like minutes from midnight. UI SDK's span helpers.
 *
 * - **Fitting.** `fitSpan` holds a span inside the track's range and its
 *   size limits, keeping the edge that didn't move, or its size for a move.
 * - **Lanes.** `stackSpans` puts spans that overlap side by side, so
 *   overlapping events share their day's width. Spans that only touch
 *   don't overlap.
 */

/** A range on a track, from `start` to `end` in the track's units. */
export interface Span {
  readonly id: string;
  readonly track: string;
  readonly start: number;
  readonly end: number;
}

/** The range every track runs, its grid, and how long a span may be. */
export interface SpanRange {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** The shortest a span can be; the step, and never less. */
  readonly minSize?: number;
  /** The longest a span can be; the whole range. */
  readonly maxSize?: number;
}

/** Where a span sits beside the spans it overlaps: lane `lane` of `lanes`, from 0. */
export interface SpanLane {
  readonly lane: number;
  readonly lanes: number;
}

/**
 * `value` on the grid of `range`, counted from its `min`, and inside it.
 * `round` picks the line: `Math.floor` for the one before.
 */
export function spanValueOnGrid(
  value: number,
  range: Pick<SpanRange, 'min' | 'max' | 'step'>,
  round: (steps: number) => number = Math.round,
): number {
  const { min, max, step } = range;
  const snapped = min + round((value - min) / step) * step;
  // Without the float noise of 0.1 steps.
  return Math.min(max, Math.max(min, Math.round(snapped * 1e6) / 1e6));
}

/**
 * `span` inside the range and its size limits: `keep: 'start'` moves its
 * end, `'end'` its start, and `'size'` slides it whole. The kept edge moves
 * too when the shortest span from it would leave the range, and a range
 * shorter than the shortest span holds a span the range's length.
 */
export function fitSpan<S extends Span>(
  span: S,
  keep: 'start' | 'end' | 'size',
  range: SpanRange,
): S {
  let { start, end } = span;
  const { min, max } = range;
  const whole = max - min;
  const shortest = Math.min(
    whole,
    Math.max(range.minSize ?? range.step, range.step),
  );
  const longest = Math.max(shortest, Math.min(range.maxSize ?? whole, whole));
  const sized = (size: number) => Math.min(longest, Math.max(shortest, size));
  if (keep === 'size') {
    const size = sized(end - start);
    start = Math.min(Math.max(start, min), max - size);
    end = start + size;
  } else if (keep === 'start') {
    start = Math.min(Math.max(start, min), max - shortest);
    end = Math.min(max, start + sized(end - start));
  } else {
    end = Math.max(Math.min(end, max), min + shortest);
    start = Math.max(min, end - sized(end - start));
  }
  return { ...span, start, end };
}

/** Whether `span` overlaps no other span on its track. */
export function isSpanFree(spans: readonly Span[], span: Span): boolean {
  return spans.every(
    (other) =>
      other.id === span.id ||
      other.track !== span.track ||
      other.end <= span.start ||
      other.start >= span.end,
  );
}

/**
 * Each span's lane beside the spans it overlaps on its track, by id.
 * Spans that overlap one another, directly or through others, share a
 * lane count; each takes the first lane free at its start.
 */
export function stackSpans(spans: readonly Span[]): Map<string, SpanLane> {
  const result = new Map<string, { lane: number; lanes: number }>();
  const byTrack = new Map<string, Span[]>();
  for (const span of spans) {
    const track = byTrack.get(span.track);
    if (track) track.push(span);
    else byTrack.set(span.track, [span]);
  }
  for (const track of byTrack.values()) {
    track.sort((a, b) => a.start - b.start || b.end - a.end);
    let group: Span[] = [];
    let lanes: number[] = [];
    let groupEnd = -Infinity;
    const close = () => {
      for (const span of group) result.get(span.id)!.lanes = lanes.length;
      group = [];
      lanes = [];
    };
    for (const span of track) {
      if (span.start >= groupEnd) close();
      let lane = lanes.findIndex((end) => end <= span.start);
      if (lane === -1) lane = lanes.push(span.end) - 1;
      else lanes[lane] = span.end;
      result.set(span.id, { lane, lanes: 0 });
      group.push(span);
      groupEnd = Math.max(groupEnd, span.end);
    }
    close();
  }
  return result;
}
