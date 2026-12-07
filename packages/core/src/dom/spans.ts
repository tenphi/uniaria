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
 * Spans on tracks (issue #123): events in a week calendar's days, bars in
 * a Gantt chart's rows, clips on a video editor's layers, bookings on a
 * room's timeline. UI SDK's `createSpans`, on `createDrag` and the span
 * math in `collections/`.
 *
 * - **Pointer.** A press on an empty stretch of a track that moves 3 px
 *   draws a span (`create()`); a click makes one `size()` long. A press on
 *   a span moves it, along its track and to the track under the pointer,
 *   and one on an `edge` part resizes it. Every value lands on the
 *   `step()` grid. The spans live in a draft the definition renders as it
 *   changes, since a span moves between tracks, and only the drop asks for
 *   them, once (reason `drag`). Escape puts them back. Near a scroller's
 *   edge, a drag scrolls it (`createAutoScroll`).
 * - **Keyboard.** On a focused span, the arrows along the tracks move it a
 *   step, with Shift they move its end, and the arrows across move it to
 *   the next track (reason `step`); Delete and Backspace delete it (reason
 *   `clear`, `allowsDelete()`). Each key asks at once, as a slider's does.
 *   The arrows across follow the reading direction, and so do those along
 *   tracks that run across.
 * - **Placement.** Each span part carries `--span-start` and `--span-size`,
 *   fractions of its track, and `--span-lane` and `--span-lanes`, which
 *   put overlapping spans side by side (`stackSpans`), so one CSS rule
 *   places every span.
 * - **Overlap.** With `allowsOverlap()` false, a drag stops where the span
 *   would overlap another, and a key that would does nothing.
 * - **Spans that change** while one is dragged keep it where the drag put
 *   it; if it goes, or would overlap one put there, the drag ends.
 * - **Focus.** A span a key moved to another track keeps focus there, once
 *   the framework rendered it.
 * - **Announcements.** Each change is announced (`spansMessage`, English,
 *   or `message()`), with the span's `label()`.
 *
 * Where it differs from UI SDK: placement is custom properties the binder
 * writes, lanes included, not an inline style; edges are an item part
 * rather than `data-span-edge` markup, and get `touch-action: none`;
 * Delete reports `clear` and `allowsDelete()` turns it off; a click that
 * makes a span reports `press`; tracks mark the one a moving span is over
 * (`data-drop-target`), as `createTransfer`'s lists do; and keys, presses
 * and text fields are handled as in `createMove`. React Aria and Cube UI
 * Kit have no spans.
 */

import type { Span } from '../collections';
import {
  fitSpan,
  isSpanFree,
  spanValueOnGrid,
  stackSpans,
} from '../collections';
import type { ChangeDetails, ChangeOptions } from '../runtime';
import { announce } from './announcer';
import { createAutoScroll } from './auto-scroll';
import type { AutoScroll, AutoScrollSettings } from './auto-scroll';
import { changeOf, requestChange } from './change';
import { createDrag } from './drag';
import { isComposing } from './events';
import { isRtl } from './locale';
import type { ReorderContext } from './reorder';
import { isTextEntry } from './shortcuts';
import type { DomHandlers, DomPartProps } from './types';
import { mergeHandlers } from './types';

/** What spans need of `setup()`'s context. */
export type SpansContext = ReorderContext;

/** What changed a span. */
export type SpanAction = 'draw' | 'move' | 'resize' | 'delete';

/** The edge of a span an `edge` part resizes. */
export type SpanEdge = 'start' | 'end';

/** The spans as they show while a pointer drags. */
export interface SpansDraft<S extends Span = Span> {
  /** The span being drawn, moved or resized. */
  readonly id: string;
  readonly action: Exclude<SpanAction, 'delete'>;
  /** The edge being dragged, for a resize. */
  readonly edge?: SpanEdge;
  /** Every span as it shows now. */
  readonly spans: readonly S[];
}

/** A change, for the message screen readers hear. */
export interface SpansMessage<S extends Span = Span> {
  /** `cancel` when Escape put a moved or resized span back. */
  readonly type: SpanAction | 'cancel';
  readonly span: S;
  /** What the span is called: `label(span)`. */
  readonly label: string;
}

/** The span a change was for, and what happened to it. */
export interface SpanChange {
  readonly id: string;
  readonly action: SpanAction;
}

export interface SpansOptions<S extends Span = Span> {
  /** The track part, an item part keyed by track. */
  readonly track: string;
  /** The span part, an item part keyed by span id. */
  readonly item: string;
  /** The part inside a span to resize it by, keyed by `edgeKey()`. */
  readonly edge?: string;
  /** The key of a span's edge among the edge part's items; `` `${id}:${edge}` ``. */
  edgeKey?(id: string, edge: SpanEdge): string;
  /** Every span now. */
  spans(): readonly S[];
  /**
   * Asks for new spans, once per drop, key or call. Pass `change` on to a
   * bindable's `set()`. `details` says which span changed, and how.
   * Cancelling it refuses the change: `change.cancel()` here, or the
   * bindable's owner cancelling the details it got. A controlled value
   * that arrives on the next render isn't a refusal.
   */
  onSpansChange(
    spans: readonly S[],
    change: ChangeDetails,
    details: SpanChange,
  ): void;
  /** Where tracks start, in their units; 0. */
  min?(): number;
  /** Where tracks end; 100. */
  max?(): number;
  /** What every start and end lands on, and what an arrow moves; 1. */
  step?(): number;
  /** The shortest a span can be; the step, and never less. */
  minSize?(): number;
  /** The longest a span can be. */
  maxSize?(): number;
  /** The way tracks run: `y` down, like a calendar's days, or `x` across, like a Gantt chart's rows; `y`. */
  axis?(): 'x' | 'y';
  /** The tracks in the order the arrows across go through; the rendered tracks in document order. */
  tracks?(): readonly string[];
  /** Whether spans on one track may overlap; `true`. */
  allowsOverlap?(): boolean;
  /** Whether Delete and Backspace delete a span; `true`. */
  allowsDelete?(): boolean;
  /**
   * Makes the span a press on a track draws, with a new `id` and anything
   * else it needs, like a title, or `null` to draw nothing. Without it, a
   * press on a track draws nothing.
   */
  create?(span: Span): S | null;
  /** How long a span a click on a track makes; without it, a click makes none. */
  size?(): number | undefined;
  /** A span the user can't change. */
  isDisabled?(span: S): boolean;
  /** What screen readers call a span, like "Standup, Tuesday 9:00 to 9:30"; its track and range by default. */
  label?(span: S): string;
  /**
   * What screen readers hear after a change, in the page's language;
   * `spansMessage` (English) by default. `''` says nothing.
   */
  message?(message: SpansMessage<S>): string;
  /**
   * How a drag scrolls near a scroller's edge (`createAutoScroll`);
   * `false` turns it off.
   */
  readonly autoScroll?: AutoScrollSettings | false;
}

export interface Spans<S extends Span = Span> {
  /** The spans to render: the draft's while a pointer drags, else the value. */
  spans(): readonly S[];
  /** One track's spans, from `spans()`. */
  spansOn(track: string): readonly S[];
  /** What a pointer is doing now, or `null`. */
  draft(): SpansDraft<S> | null;
  /** What a pointer is doing to a span, if anything. */
  action(id: string): SpansDraft['action'] | undefined;
  /** A track's props: `data-drop-target` while a moving span is over it, and its handlers. */
  trackProps(track: string, handlers?: DomHandlers): DomPartProps;
  /**
   * A span's props: `--span-start`, `--span-size`, `--span-lane`,
   * `--span-lanes`, `data-dragging`, `data-resizing` or `data-drawing`
   * while a pointer does that, and its handlers. Pass its other handlers in.
   */
  itemProps(id: string, handlers?: DomHandlers): DomPartProps;
  /** An edge's props: `data-edge`, and `data-resizing` while it drags. */
  edgeProps(id: string, edge: SpanEdge): DomPartProps;
  /** The value under a point on a track, on the grid: for a hover line or a "new event at" menu. */
  valueAt(track: string, x: number, y: number): number;
  /**
   * Changes a span at once, inside the limits; the reason is `action` by
   * default. Returns `false` when nothing changes or the change is
   * cancelled.
   */
  update(
    id: string,
    patch: Partial<Omit<S, 'id'>>,
    change?: ChangeOptions,
  ): boolean;
  /** Deletes a span; the reason is `action` by default. */
  remove(id: string, change?: ChangeOptions): boolean;
  /** Ends a drag and puts the spans back. */
  cancel(): void;
}

/** The English messages `createSpans` announces unless you pass `message`. */
export function spansMessage({ type, label }: SpansMessage): string {
  if (type === 'draw') return `Added ${label}.`;
  if (type === 'delete') return `Deleted ${label}.`;
  if (type === 'cancel') return `Put back ${label}.`;
  return `${label}.`;
}

/** A span's place in its track, as fractions, and its lane. */
interface Place {
  readonly from: number;
  readonly size: number;
  readonly lane: number;
  readonly lanes: number;
}

/** What a press would drag. */
type Pressed<S> =
  | {
      readonly kind: 'move';
      readonly span: S;
      readonly grabbed: number;
      readonly element: HTMLElement | null;
    }
  | {
      readonly kind: 'resize';
      readonly span: S;
      readonly edge: SpanEdge;
      readonly element: HTMLElement | null;
    }
  | {
      readonly kind: 'draw';
      readonly track: string;
      readonly at: number;
      readonly base: S;
      readonly element: HTMLElement | null;
    };

const fraction = (value: number) => String(Math.round(value * 1e6) / 1e6);

export function createSpans<S extends Span = Span>(
  ctx: SpansContext,
  options: SpansOptions<S>,
): Spans<S> {
  const draft = ctx.state<SpansDraft<S> | null>(null);
  let pressed: Pressed<S> | null = null;
  /**
   * A press the drag hasn't taken yet: it becomes `pressed` only in
   * `shouldStart`, so a second finger or another pointer the drag turns
   * away never replaces the press a drag runs from.
   */
  let offered: {
    readonly element: HTMLElement | null;
    take(): Pressed<S> | null;
  } | null = null;
  /** A press on an empty track, for the click that makes a span. */
  let drawPress: { track: string; at: number; base: S } | null = null;
  /** The last presses an edge and a span took, so the parts around leave them. */
  let edgePointer: Event | null = null;
  let spanPointer: Event | null = null;
  const tracks = new Map<string, HTMLElement>();

  const value = () => options.spans();
  const min = () => options.min?.() ?? 0;
  const max = () => options.max?.() ?? 100;
  const step = () => options.step?.() || 1;
  const axis = () => options.axis?.() ?? 'y';
  const range = () => ({
    min: min(),
    max: max(),
    step: step(),
    ...(options.minSize ? { minSize: options.minSize() } : {}),
    ...(options.maxSize ? { maxSize: options.maxSize() } : {}),
  });
  const snap = (n: number, round?: (steps: number) => number) =>
    spanValueOnGrid(n, range(), round);
  const fit = (span: S, keep: 'start' | 'end' | 'size') =>
    fitSpan(span, keep, range());
  const find = (spans: readonly S[], id: string) =>
    spans.find((span) => span.id === id);
  const isDisabled = (span: S) => options.isDisabled?.(span) ?? false;
  const element = (id: string) =>
    (ctx.itemElement(options.item, id) as HTMLElement | null) ?? null;
  const trackElement = (track: string) =>
    tracks.get(track) ??
    (ctx.itemElement(options.track, track) as HTMLElement | null) ??
    null;
  const edgeKey = (id: string, edge: SpanEdge) =>
    options.edgeKey?.(id, edge) ?? `${id}:${edge}`;
  const shown = () => draft.get()?.spans ?? value();
  const allowed = (spans: readonly S[], span: S) =>
    (options.allowsOverlap?.() ?? true) || isSpanFree(spans, span);
  /** The spans with `span` in place of the one with its id, or added. */
  const replaced = (spans: readonly S[], span: S) =>
    spans.some((other) => other.id === span.id)
      ? spans.map((other) => (other.id === span.id ? span : other))
      : [...spans, span];

  ctx.itemEffect(options.track, (key, node) => {
    tracks.set(key, node as HTMLElement);
    return () => {
      if (tracks.get(key) === node) tracks.delete(key);
    };
  });

  // A finger on an edge resizes rather than scrolls. Spans keep touch
  // scrolling, so a finger can still scroll a timeline full of them.
  if (options.edge !== undefined) {
    ctx.itemEffect(options.edge, (_key, node) => {
      const target = node as HTMLElement;
      if (target.style.touchAction !== '') return;
      target.style.touchAction = 'none';
      return () => {
        if (target.style.touchAction === 'none') {
          target.style.removeProperty('touch-action');
        }
      };
    });
  }

  let cache: {
    spans: readonly S[];
    min: number;
    max: number;
    places: ReadonlyMap<string, Place>;
  } | null = null;
  /** Every shown span's place, kept until the spans or the range change. */
  const places = () => {
    const spans = shown();
    const lo = min();
    const hi = max();
    if (cache?.spans === spans && cache.min === lo && cache.max === hi) {
      return cache.places;
    }
    const lanes = stackSpans(spans);
    const length = hi - lo || 1;
    const result = new Map<string, Place>();
    for (const span of spans) {
      const lane = lanes.get(span.id)!;
      result.set(span.id, {
        from: (span.start - lo) / length,
        size: (span.end - span.start) / length,
        lane: lane.lane,
        lanes: lane.lanes,
      });
    }
    cache = { spans, min: lo, max: hi, places: result };
    return result;
  };

  const actionOf = (id: string) => {
    const current = draft.get();
    return current?.id === id ? current.action : undefined;
  };
  /** The track a moving span is over. */
  const targetTrack = () => {
    const current = draft.get();
    if (current?.action !== 'move') return null;
    return find(current.spans, current.id)?.track ?? null;
  };

  /** What the parts show now, to write again only what changed. */
  let shownPlaces: ReadonlyMap<string, Place> | null = null;
  let marked: { readonly id: string; readonly edge?: SpanEdge } | null = null;
  let shownTarget: string | null = null;

  /**
   * Marks the spans whose place changed, and the parts whose drag state
   * did. Run after every change of the draft rather than only in a
   * watcher, which doesn't run once the instance has stopped, as when it
   * stops mid-drag.
   */
  const refresh = () => {
    const keys = new Set<string>();
    const now = places();
    if (now !== shownPlaces) {
      for (const id of new Set([
        ...now.keys(),
        ...(shownPlaces?.keys() ?? []),
      ])) {
        const a = now.get(id);
        const b = shownPlaces?.get(id);
        if (
          !shownPlaces ||
          a?.from !== b?.from ||
          a?.size !== b?.size ||
          a?.lane !== b?.lane ||
          a?.lanes !== b?.lanes
        ) {
          keys.add(id);
        }
      }
      shownPlaces = now;
    }
    const current = draft.get();
    if (
      current?.id !== marked?.id ||
      current?.edge !== marked?.edge ||
      (current === null) !== (marked === null)
    ) {
      for (const each of [marked, current]) {
        if (!each) continue;
        keys.add(each.id);
        if (each.edge) keys.add(edgeKey(each.id, each.edge));
      }
      marked = current
        ? { id: current.id, ...(current.edge ? { edge: current.edge } : {}) }
        : null;
    }
    const target = targetTrack();
    if (target !== shownTarget) {
      for (const track of [target, shownTarget]) if (track) keys.add(track);
      shownTarget = target;
    }
    if (keys.size) ctx.invalidateItems(keys);
  };

  const setDraft = (next: SpansDraft<S> | null) => {
    draft.set(next);
    refresh();
  };

  // The spans changed from outside: their bindable, or props.
  ctx.watch(places, refresh);

  const label = (span: S) =>
    options.label?.(span) ?? `${span.track}, ${span.start} to ${span.end}`;
  const say = (type: SpansMessage['type'], span: S) => {
    const text = (options.message ?? spansMessage)({
      type,
      span,
      label: label(span),
    });
    if (!text) return;
    const node = element(span.id) ?? trackElement(span.track);
    announce(text, node ? { document: node.ownerDocument } : {});
  };

  const commit = (
    spans: readonly S[],
    change: ChangeOptions,
    details: SpanChange,
  ) => {
    const span = find(spans, details.id) ?? find(value(), details.id);
    const isTaken = requestChange(change, (asked) =>
      options.onSpansChange(spans, asked, details),
    );
    if (!isTaken) return false;
    if (span) say(details.action, span);
    return true;
  };

  /** The value under a point on a track, along its axis, off the grid. */
  const rawValueAt = (track: string, x: number, y: number) => {
    const node = trackElement(track);
    if (!node) return min();
    const rect = node.getBoundingClientRect();
    let at =
      axis() === 'y'
        ? rect.height
          ? (y - rect.top) / rect.height
          : 0
        : rect.width
          ? (x - rect.left) / rect.width
          : 0;
    if (axis() === 'x' && isRtl(node)) at = 1 - at;
    return min() + Math.min(1, Math.max(0, at)) * (max() - min());
  };

  /** The track under a point across the axis: the one holding it, else the nearest. */
  const trackAt = (x: number, y: number) => {
    let best: { track: string; distance: number } | undefined;
    for (const [track, node] of tracks) {
      if (!node.isConnected) continue;
      const rect = node.getBoundingClientRect();
      const [at, from, to] =
        axis() === 'y'
          ? [x, rect.left, rect.right]
          : [y, rect.top, rect.bottom];
      const distance = at < from ? from - at : at > to ? at - to : 0;
      if (!best || distance < best.distance) best = { track, distance };
    }
    return best?.track;
  };

  const order = () => {
    const given = options.tracks?.();
    if (given) return given;
    return (
      [...tracks.entries()]
        .filter(([, node]) => node.isConnected)
        // DOCUMENT_POSITION_FOLLOWING: `b` comes after `a`.
        .sort(([, a], [, b]) => (a.compareDocumentPosition(b) & 4 ? -1 : 1))
        .map(([track]) => track)
    );
  };

  /** Puts focus back on a span a key moved, once it's rendered in its new track. */
  const keepFocus = (id: string) => {
    const restore = () => {
      const node = element(id);
      if (!node?.isConnected) return;
      const doc = node.ownerDocument;
      const active = doc.activeElement;
      if (active === node) return;
      if (active !== null && active !== doc.body) return;
      node.focus({ preventScroll: true });
      node.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    };
    ctx.afterFlush(restore);
    setTimeout(restore);
  };

  /** The drag's pointer, to place it again as content scrolls. */
  let follow: {
    x: number;
    y: number;
    hasMoved: boolean;
    readonly before: readonly S[];
    readonly scroll: AutoScroll | null;
  } | null = null;

  const stopFollowing = () => {
    follow?.scroll?.stop();
    follow = null;
  };

  /** The span the press makes at a point. */
  const spanAt = (press: Pressed<S>, x: number, y: number): S => {
    if (press.kind === 'draw') {
      const { base, track, at } = press;
      const v = rawValueAt(track, x, y);
      return v >= at
        ? fit({ ...base, track, start: at, end: snap(v, Math.ceil) }, 'start')
        : fit(
            { ...base, track, start: snap(v, Math.floor), end: at + step() },
            'end',
          );
    }
    const { span } = press;
    if (press.kind === 'resize') {
      const v = snap(rawValueAt(span.track, x, y));
      return press.edge === 'start'
        ? fit({ ...span, start: v }, 'end')
        : fit({ ...span, end: v }, 'start');
    }
    const track = trackAt(x, y) ?? span.track;
    const start = snap(rawValueAt(track, x, y) - press.grabbed);
    return fit(
      { ...span, track, start, end: start + span.end - span.start },
      'size',
    );
  };

  /** Sets the draft for the pointer, unless the span would overlap another. */
  const update = () => {
    const current = draft.get();
    if (!current || !follow || !pressed) return;
    const span = spanAt(pressed, follow.x, follow.y);
    const spans = replaced(current.spans, span);
    if (!allowed(spans, span)) return;
    const was = find(current.spans, span.id);
    if (
      was &&
      was.track === span.track &&
      was.start === span.start &&
      was.end === span.end
    ) {
      return;
    }
    follow.hasMoved = true;
    setDraft({ ...current, spans });
  };

  const drag = createDrag(ctx, {
    element: () => (offered ? offered.element : (pressed?.element ?? null)),
    threshold: 3,
    allowsKeyboard: () => false,
    shouldCancelOnEscape: () => true,
    // A press a control inside the span handled, or one in a text field,
    // where it places the caret, stays theirs.
    shouldStart: (event) => {
      if (
        !offered ||
        draft.get() !== null ||
        event.defaultPrevented ||
        isTextEntry(event.composedPath?.()[0] ?? event.target)
      ) {
        return false;
      }
      const press = offered.take();
      if (!press) return false;
      pressed = press;
      return true;
    },
    onDragStart: () => {
      const press = pressed;
      if (!press) return false;
      drawPress = null;
      const id = press.kind === 'draw' ? press.base.id : press.span.id;
      setDraft({
        id,
        action: press.kind,
        ...(press.kind === 'resize' ? { edge: press.edge } : {}),
        spans: value(),
      });
      const settings = options.autoScroll;
      const node = press.element;
      follow = {
        x: 0,
        y: 0,
        hasMoved: false,
        before: value(),
        scroll:
          settings === false || !node
            ? null
            : createAutoScroll({
                ...settings,
                document: node.ownerDocument,
                ignore: () => element(id),
                // The tracks moved under a pointer at rest.
                onScroll: () => ctx.batch(update),
              }),
      };
      return true;
    },
    onDrag: (detail) => {
      if (!follow) return;
      follow.x = detail.x;
      follow.y = detail.y;
      follow.scroll?.update(detail.x, detail.y);
      update();
    },
    onDragEnd: (detail) => {
      const started = follow;
      stopFollowing();
      pressed = null;
      const current = draft.get();
      if (!current || !started) return;
      setDraft(null);
      if (detail.isCanceled) {
        const span = find(started.before, current.id);
        if (span && current.action !== 'draw') say('cancel', span);
        return;
      }
      if (!started.hasMoved) return;
      commit(current.spans, changeOf('drag', detail.event), {
        id: current.id,
        action: current.action,
      });
    },
  });

  // Stopping mid-drag puts the spans back.
  ctx.effect(() => () => {
    if (draft.get()) setDraft(null);
    drag.cancel();
    stopFollowing();
    pressed = null;
    drawPress = null;
  });

  // Spans that change while one is dragged: the draft takes them, with the
  // dragged one where the drag put it, or ends if it went or would overlap
  // one put there.
  ctx.watch(value, (now) => {
    const current = draft.get();
    if (!current || !follow) return;
    const ends = () => {
      setDraft(null);
      drag.cancel();
    };
    if (current.action !== 'draw' && !find(now, current.id)) return ends();
    const span = follow.hasMoved ? find(current.spans, current.id) : undefined;
    const spans = span ? replaced(now, span) : now;
    if (span && !allowed(spans, span)) return ends();
    if (
      spans.length === current.spans.length &&
      spans.every((other, index) => other === current.spans[index])
    ) {
      return;
    }
    setDraft({ ...current, spans });
  });

  /** The element with `data-edge` a press went through, for the drag to hold. */
  const edgeElement = (event: Event, edge: SpanEdge) => {
    for (const node of event.composedPath?.() ?? []) {
      const each = node as Element;
      if (each.getAttribute?.('data-edge') === edge) return each as HTMLElement;
    }
    return null;
  };

  /** Hands a press to the drag, which takes it through `shouldStart` or not. */
  const offer = (
    event: PointerEvent,
    element: HTMLElement | null,
    take: () => Pressed<S> | null,
  ) => {
    offered = { element, take };
    try {
      drag.handlers.pointerdown?.(event as never);
    } finally {
      offered = null;
    }
  };

  const onSpanPointerDown = (id: string, event: PointerEvent) => {
    spanPointer = event;
    if (event === edgePointer) return;
    const span = find(value(), id);
    if (!span || isDisabled(span)) return;
    offer(event, element(id), () => ({
      kind: 'move',
      span,
      grabbed:
        rawValueAt(span.track, event.clientX, event.clientY) - span.start,
      element: element(id),
    }));
  };

  const onEdgePointerDown = (
    id: string,
    edge: SpanEdge,
    event: PointerEvent,
  ) => {
    edgePointer = event;
    spanPointer = event;
    const span = find(value(), id);
    if (!span || isDisabled(span)) return;
    const node = edgeElement(event, edge) ?? element(id);
    offer(event, node, () => ({ kind: 'resize', span, edge, element: node }));
  };

  const onTrackPointerDown = (track: string, event: PointerEvent) => {
    drawPress = null;
    if (event === spanPointer || !options.create) return;
    const node = trackElement(track);
    if (!node) return;
    offer(event, node, () => {
      const at = snap(
        rawValueAt(track, event.clientX, event.clientY),
        Math.floor,
      );
      const base = options.create?.({
        id: '',
        track,
        start: at,
        end: at + step(),
      });
      if (!base) return null;
      drawPress = { track, at, base };
      return { kind: 'draw', track, at, base, element: node };
    });
  };

  const onTrackClick = (track: string, event: MouseEvent) => {
    const press = drawPress;
    drawPress = null;
    if (!press || press.track !== track || event.defaultPrevented) return;
    const size = options.size?.();
    if (size === undefined) return;
    const span = fit(
      { ...press.base, start: press.at, end: press.at + size },
      'size',
    );
    const next = replaced(value(), span);
    if (!allowed(next, span)) return;
    commit(next, changeOf('press', event), { id: span.id, action: 'draw' });
  };

  const onSpanKeyDown = (id: string, event: KeyboardEvent) => {
    const span = find(value(), id);
    if (
      !span ||
      event.defaultPrevented ||
      draft.get() ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      isComposing(event) ||
      isTextEntry(event.composedPath?.()[0] ?? event.target) ||
      isDisabled(span)
    ) {
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (!(options.allowsDelete?.() ?? true)) return;
      event.preventDefault();
      commit(
        value().filter((other) => other.id !== id),
        changeOf('clear', event),
        { id, action: 'delete' },
      );
      return;
    }
    const isRtlNow = isRtl(element(id));
    const [back, forward, before, after] =
      axis() === 'y'
        ? [
            'ArrowUp',
            'ArrowDown',
            isRtlNow ? 'ArrowRight' : 'ArrowLeft',
            isRtlNow ? 'ArrowLeft' : 'ArrowRight',
          ]
        : [
            isRtlNow ? 'ArrowRight' : 'ArrowLeft',
            isRtlNow ? 'ArrowLeft' : 'ArrowRight',
            'ArrowUp',
            'ArrowDown',
          ];
    let next: S | undefined;
    let action: SpanAction = 'move';
    if (event.key === back || event.key === forward) {
      const by = event.key === forward ? step() : -step();
      if (event.shiftKey) {
        action = 'resize';
        next = fit({ ...span, end: span.end + by }, 'start');
      } else {
        next = fit(
          { ...span, start: span.start + by, end: span.end + by },
          'size',
        );
      }
    } else if (
      (event.key === before || event.key === after) &&
      !event.shiftKey
    ) {
      const names = order();
      const track =
        names[names.indexOf(span.track) + (event.key === after ? 1 : -1)];
      if (track !== undefined) next = { ...span, track };
    }
    if (!next) return;
    event.preventDefault();
    if (
      next.start === span.start &&
      next.end === span.end &&
      next.track === span.track
    ) {
      return;
    }
    const spans = replaced(value(), next);
    if (!allowed(spans, next)) return;
    if (
      commit(spans, changeOf('step', event), { id, action }) &&
      next.track !== span.track
    ) {
      keepFocus(id);
    }
  };

  const edgeHandlers = new Map<string, DomHandlers>();
  const trackHandlers = new Map<string, DomHandlers>();

  return {
    spans: shown,
    spansOn: (track) => shown().filter((span) => span.track === track),
    draft: () => draft.get(),
    action: actionOf,
    trackProps(track, handlers = {}) {
      let on = trackHandlers.get(track);
      if (!on) {
        on = {
          pointerdown: (event) => onTrackPointerDown(track, event),
          click: (event) => onTrackClick(track, event),
        } satisfies DomHandlers;
        trackHandlers.set(track, on);
      }
      return {
        attrs: {
          'data-drop-target': targetTrack() === track ? '' : undefined,
        },
        on: mergeHandlers(on, handlers),
      };
    },
    itemProps(id, handlers = {}) {
      const place = places().get(id);
      const action = actionOf(id);
      const span = find(value(), id);
      const { keydown, ...rest } = handlers;
      return {
        attrs: {
          'data-dragging': action === 'move' ? '' : undefined,
          'data-resizing': action === 'resize' ? '' : undefined,
          'data-drawing': action === 'draw' ? '' : undefined,
          'data-disabled': span && isDisabled(span) ? '' : undefined,
        },
        style: {
          '--span-start': place ? fraction(place.from) : undefined,
          '--span-size': place ? fraction(place.size) : undefined,
          '--span-lane': place ? String(place.lane) : undefined,
          '--span-lanes': place ? String(place.lanes) : undefined,
        },
        on: {
          ...mergeHandlers(
            { pointerdown: (event) => onSpanPointerDown(id, event) },
            rest,
          ),
          keydown: (event) => {
            const wasPrevented = event.defaultPrevented;
            onSpanKeyDown(id, event);
            if (event.defaultPrevented && !wasPrevented) return;
            keydown?.(event);
          },
        },
      };
    },
    edgeProps(id, edge) {
      const key = edgeKey(id, edge);
      let on = edgeHandlers.get(key);
      if (!on) {
        on = {
          pointerdown: (event) => onEdgePointerDown(id, edge, event),
        } satisfies DomHandlers;
        edgeHandlers.set(key, on);
      }
      const current = draft.get();
      return {
        attrs: {
          'data-edge': edge,
          'data-resizing':
            current?.id === id && current.edge === edge ? '' : undefined,
        },
        on,
      };
    },
    valueAt: (track, x, y) => snap(rawValueAt(track, x, y)),
    update(id, patch, change = { reason: 'action' }) {
      const span = find(value(), id);
      if (!span) return false;
      const keep =
        patch.start === undefined
          ? 'start'
          : patch.end === undefined
            ? 'end'
            : 'size';
      // On the grid, as a key or a drag puts it.
      const next = fit(
        {
          ...span,
          ...patch,
          ...(patch.start === undefined ? {} : { start: snap(patch.start) }),
          ...(patch.end === undefined ? {} : { end: snap(patch.end) }),
        },
        keep,
      );
      const spans = replaced(value(), next);
      if (!allowed(spans, next)) return false;
      const action =
        next.end - next.start === span.end - span.start ? 'move' : 'resize';
      return commit(spans, change, { id, action });
    },
    remove(id, change = { reason: 'action' }) {
      if (!find(value(), id)) return false;
      return commit(
        value().filter((span) => span.id !== id),
        change,
        { id, action: 'delete' },
      );
    },
    cancel: () => drag.cancel(),
  };
}
