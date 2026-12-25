import { afterEach, describe, expect, it } from 'vitest';

import type { Span } from '../collections';
import { createInstance, defineBehavior } from '../runtime';
import type { ChangeOptions } from '../runtime';
import { createHostBinder } from './host-binder';
import { createSpans } from './spans';
import type {
  SpanChange,
  SpanEdge,
  Spans,
  SpansMessage,
  SpansOptions,
} from './spans';
import type { DomHandlers } from './types';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

const START: readonly Span[] = [
  { id: 'a', track: 'mon', start: 60, end: 120 },
  { id: 'b', track: 'tue', start: 30, end: 90 },
];

interface MountOptions {
  readonly spans?: readonly Span[];
  readonly tracks?: readonly string[];
  readonly options?: Partial<SpansOptions>;
  /** Other handlers for each span, passed to `itemProps()`. */
  readonly handlers?: (id: string) => DomHandlers;
  /** The calendar's own style: three 100 × 240 columns by default. */
  readonly rootStyle?: string;
  readonly trackStyle?: string;
  readonly dir?: string;
}

/**
 * A week calendar: tracks side by side, 240 px tall for 0 to 240, so one
 * unit is a pixel. Spans render from `spans()` on every change, as a
 * framework would, and one that changes track is a new element there.
 */
function mount({
  spans: start = START,
  tracks: names = ['mon', 'tue', 'wed'],
  options = {},
  handlers,
  rootStyle = 'display: flex; width: 300px',
  trackStyle = 'position: relative; width: 100px; height: 240px',
  dir,
}: MountOptions = {}) {
  const changes: {
    spans: readonly Span[];
    change: ChangeOptions;
    details: SpanChange;
  }[] = [];
  const messages: SpansMessage[] = [];
  let made = 0;
  const calendar = defineBehavior({
    name: 'calendar',
    parts: ['root'],
    itemParts: ['track', 'span', 'edge'],
    props: {},
    setup(ctx) {
      const spans = ctx.state<readonly Span[]>(start);
      return {
        spans: createSpans(ctx, {
          track: 'track',
          item: 'span',
          edge: 'edge',
          spans: () => spans.get(),
          onSpansChange: (next, change, details) => {
            changes.push({ spans: next, change, details });
            spans.set(next);
          },
          min: () => 0,
          max: () => 240,
          step: () => 15,
          create: (span) => ({ ...span, id: `new${++made}` }),
          message: (message) => {
            messages.push(message);
            return '';
          },
          ...options,
        }),
        setSpans: (next: readonly Span[]) => spans.set(next),
      };
    },
    expose: () => ({}),
    connect: () => ({ root: { attrs: {} } }),
    connectItem: ({ api }, part, key) => {
      if (part === 'track') return api.spans.trackProps(key);
      if (part === 'span') return api.spans.itemProps(key, handlers?.(key));
      const at = key.lastIndexOf(':');
      return api.spans.edgeProps(
        key.slice(0, at),
        key.slice(at + 1) as SpanEdge,
      );
    },
  });
  const host = document.createElement('uni-calendar');
  const root = document.createElement('div');
  root.setAttribute('style', rootStyle);
  if (dir) root.dir = dir;
  const trackElements = new Map<string, HTMLElement>();
  for (const name of names) {
    const track = document.createElement('div');
    track.setAttribute('style', trackStyle);
    root.append(track);
    trackElements.set(name, track);
  }
  host.append(root);
  document.body.append(host);
  const instance = createInstance(calendar, { props: {} });
  const binder = createHostBinder(instance, host);
  binder.attach('root', root);
  for (const [name, track] of trackElements) {
    binder.attachItem('track', name, track);
  }
  const api = instance.api as unknown as {
    spans: Spans;
    setSpans(next: readonly Span[]): void;
  };

  const spanElements = new Map<string, HTMLElement>();
  const detach = (id: string) => {
    binder.attachItem('span', id, null);
    binder.attachItem('edge', `${id}:start`, null);
    binder.attachItem('edge', `${id}:end`, null);
    spanElements.get(id)?.remove();
    spanElements.delete(id);
  };
  let isRendering = false;
  const render = () => {
    if (isRendering) return;
    isRendering = true;
    const shown = api.spans.spans();
    const ids = new Set(shown.map((span) => span.id));
    for (const id of [...spanElements.keys()]) if (!ids.has(id)) detach(id);
    for (const span of shown) {
      const track = trackElements.get(span.track)!;
      const current = spanElements.get(span.id);
      if (current?.parentElement === track) continue;
      if (current) detach(span.id);
      const node = document.createElement('div');
      node.tabIndex = 0;
      node.textContent = `Span ${span.id}`;
      node.setAttribute(
        'style',
        'position: absolute; left: 0; right: 0; top: calc(var(--span-start) * 100%); height: calc(var(--span-size) * 100%)',
      );
      const edges = (['start', 'end'] as const).map((edge) => {
        const part = document.createElement('div');
        part.setAttribute(
          'style',
          `position: absolute; left: 0; right: 0; height: 6px; ${edge === 'start' ? 'top' : 'bottom'}: 0`,
        );
        node.append(part);
        return [edge, part] as const;
      });
      track.append(node);
      spanElements.set(span.id, node);
      binder.attachItem('span', span.id, node);
      for (const [edge, part] of edges) {
        binder.attachItem('edge', `${span.id}:${edge}`, part);
      }
    }
    isRendering = false;
  };
  render();
  const unsubscribe = instance.subscribe(render);
  instance.start();
  binder.start();
  const stop = () => {
    binder.stop();
    instance.stop();
  };
  stops.push(() => {
    unsubscribe();
    stop();
  });
  const restart = () => {
    instance.start();
    binder.start();
  };
  const span = (id: string) => spanElements.get(id)!;
  const edge = (id: string, which: SpanEdge) =>
    span(id).querySelector<HTMLElement>(`[data-edge="${which}"]`)!;
  const placed = (id: string) => {
    const style = span(id).style;
    return ['start', 'size', 'lane', 'lanes'].map((name) =>
      style.getPropertyValue(`--span-${name}`),
    );
  };
  /** A point on a track: `value` along it, and its middle across. */
  const at = (track: string, value: number) => {
    const rect = trackElements.get(track)!.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + value };
  };
  return {
    api,
    root,
    track: (name: string) => trackElements.get(name)!,
    span,
    edge,
    placed,
    at,
    changes,
    messages,
    stop,
    restart,
  };
}

function key(target: Element, name: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', {
    key: name,
    bubbles: true,
    cancelable: true,
    composed: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

function pointer(
  type: string,
  point: { x: number; y: number },
  init: PointerEventInit = {},
  on: EventTarget = document,
) {
  const event = new PointerEvent(type, {
    pointerId: 7,
    pointerType: 'mouse',
    isPrimary: true,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    bubbles: true,
    cancelable: true,
    composed: true,
    clientX: point.x,
    clientY: point.y,
    ...init,
  });
  on.dispatchEvent(event);
  return event;
}

/** Presses `on` at `from`, moves through each point, and lets go there. */
function drag(
  on: Element,
  from: { x: number; y: number },
  ...points: { x: number; y: number }[]
) {
  pointer('pointerdown', from, {}, on);
  let last = from;
  for (const point of points) {
    last = point;
    pointer('pointermove', point);
  }
  return {
    drop: () =>
      pointer(
        'pointerup',
        last,
        {},
        document.elementFromPoint(last.x, last.y) ?? on,
      ),
    // The pressed span may have moved into a new element: the page hears it.
    escape: () => key(document.body, 'Escape'),
  };
}

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve));

describe('createSpans placement', () => {
  it('places each span by fractions of its track, and puts overlapping spans side by side', () => {
    const { placed, span, track, api } = mount({
      spans: [...START, { id: 'c', track: 'mon', start: 90, end: 150 }],
    });
    expect(placed('a')).toEqual(['0.25', '0.25', '0', '2']);
    expect(placed('c')).toEqual(['0.375', '0.25', '1', '2']);
    expect(placed('b')).toEqual(['0.125', '0.25', '0', '1']);
    const top = track('mon').getBoundingClientRect().top;
    expect(span('a').getBoundingClientRect().top - top).toBe(60);
    expect(span('a').getBoundingClientRect().height).toBe(60);
    expect(api.spans.spansOn('mon').map((each) => each.id)).toEqual(['a', 'c']);
    expect(api.spans.valueAt('mon', 0, top + 68)).toBe(75);
  });
});

describe('createSpans with a pointer', () => {
  it('moves a span along and across tracks through a draft, and asks once, on the grid', () => {
    const { api, span, track, at, changes, messages } = mount();
    // Pressed 30 into the span, which keeps that offset as it moves.
    const gesture = drag(span('a'), at('mon', 90), at('mon', 92), {
      ...at('tue', 110),
    });
    expect(api.spans.draft()).toMatchObject({ id: 'a', action: 'move' });
    expect(api.spans.spans().find((each) => each.id === 'a')).toEqual({
      id: 'a',
      track: 'tue',
      start: 75,
      end: 135,
    });
    // Rendered in its new track, marked as moving, with the track marked.
    expect(span('a').parentElement).toBe(track('tue'));
    expect(span('a').hasAttribute('data-dragging')).toBe(true);
    expect(track('tue').hasAttribute('data-drop-target')).toBe(true);
    expect(track('mon').hasAttribute('data-drop-target')).toBe(false);
    expect(changes).toHaveLength(0);
    gesture.drop();
    expect(changes).toEqual([
      {
        spans: [{ id: 'a', track: 'tue', start: 75, end: 135 }, START[1]],
        change: expect.objectContaining({ reason: 'drag' }),
        details: { id: 'a', action: 'move' },
      },
    ]);
    expect(api.spans.draft()).toBe(null);
    expect(span('a').hasAttribute('data-dragging')).toBe(false);
    expect(track('tue').hasAttribute('data-drop-target')).toBe(false);
    expect(messages.map((each) => [each.type, each.label])).toEqual([
      ['move', 'tue, 75 to 135'],
    ]);
  });

  it('puts the spans back on Escape, and says so', () => {
    const { api, span, track, at, changes, messages } = mount();
    const gesture = drag(span('a'), at('mon', 90), at('tue', 120));
    expect(span('a').parentElement).toBe(track('tue'));
    gesture.escape();
    expect(api.spans.draft()).toBe(null);
    expect(span('a').parentElement).toBe(track('mon'));
    gesture.drop();
    expect(changes).toHaveLength(0);
    expect(messages.map((each) => [each.type, each.label])).toEqual([
      ['cancel', 'mon, 60 to 120'],
    ]);
  });

  it('resizes from an edge, which gets touch-action, holding the size limits', () => {
    const { api, span, edge, at, changes } = mount({
      options: { minSize: () => 30 },
    });
    const end = edge('a', 'end');
    expect(end.style.touchAction).toBe('none');
    expect(span('a').style.touchAction).toBe('');
    const gesture = drag(end, at('mon', 117), at('mon', 147));
    expect(api.spans.draft()).toMatchObject({
      id: 'a',
      action: 'resize',
      edge: 'end',
    });
    expect(span('a').hasAttribute('data-resizing')).toBe(true);
    expect(edge('a', 'end').hasAttribute('data-resizing')).toBe(true);
    expect(edge('a', 'start').hasAttribute('data-resizing')).toBe(false);
    gesture.drop();
    expect(changes[0]!.spans[0]).toEqual({
      id: 'a',
      track: 'mon',
      start: 60,
      end: 150,
    });
    expect(changes[0]!.details).toEqual({ id: 'a', action: 'resize' });
    // The start edge stops 30 before the end.
    drag(edge('a', 'start'), at('mon', 63), at('mon', 200)).drop();
    expect(changes[1]!.spans[0]).toMatchObject({ start: 120, end: 150 });
  });

  it('draws a span from a press on an empty track, down or up', () => {
    const { api, track, at, span, changes, messages } = mount();
    const gesture = drag(
      track('wed'),
      at('wed', 30),
      at('wed', 34),
      at('wed', 100),
    );
    expect(api.spans.draft()).toMatchObject({ id: 'new1', action: 'draw' });
    expect(span('new1').hasAttribute('data-drawing')).toBe(true);
    gesture.drop();
    expect(changes[0]!.spans.at(-1)).toEqual({
      id: 'new1',
      track: 'wed',
      start: 30,
      end: 105,
    });
    expect(changes[0]!.details).toEqual({ id: 'new1', action: 'draw' });
    expect(messages.at(-1)).toMatchObject({
      type: 'draw',
      label: 'wed, 30 to 105',
    });
    // Up from 100, which counts from the line before it.
    drag(track('wed'), at('wed', 200), at('wed', 140)).drop();
    expect(changes[1]!.spans.at(-1)).toEqual({
      id: 'new2',
      track: 'wed',
      start: 135,
      end: 210,
    });
  });

  it('makes a span size() long on a click, and nothing without size() or create()', async () => {
    // The click a drag in the test before let go of is prevented until
    // the next task.
    await nextTask();
    const sized = mount({ options: { size: () => 30 } });
    const wed = sized.track('wed');
    pointer('pointerdown', sized.at('wed', 50), {}, wed);
    pointer('pointerup', sized.at('wed', 50), {}, wed);
    wed.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
    expect(sized.changes[0]!.spans.at(-1)).toEqual({
      id: 'new1',
      track: 'wed',
      start: 45,
      end: 75,
    });
    expect(sized.changes[0]!.change).toMatchObject({ reason: 'press' });

    const plain = mount({ options: { create: () => null } });
    const track = plain.track('wed');
    drag(track, plain.at('wed', 50), plain.at('wed', 120)).drop();
    track.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
    expect(plain.changes).toHaveLength(0);
    expect(plain.api.spans.draft()).toBe(null);
  });

  it('leaves a press on a span to the span, not the track it sits on', async () => {
    await nextTask();
    const { span, at, changes } = mount({ options: { size: () => 30 } });
    const a = span('a');
    pointer('pointerdown', at('mon', 90), {}, a);
    pointer('pointerup', at('mon', 90), {}, a);
    a.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
    expect(changes).toHaveLength(0);
  });

  it('stops a drag where the span would overlap another, with allowsOverlap() false', () => {
    const { api, span, at, changes } = mount({
      options: { allowsOverlap: () => false },
    });
    // b runs 30 to 90 on Tuesday. At 135 the span is clear of it; at 75
    // it would overlap, so it stays where it was.
    const gesture = drag(
      span('a'),
      at('mon', 90),
      at('tue', 165),
      at('tue', 105),
    );
    expect(api.spans.spans()[0]).toMatchObject({ track: 'tue', start: 135 });
    gesture.drop();
    expect(changes[0]!.spans[0]).toEqual({
      id: 'a',
      track: 'tue',
      start: 135,
      end: 195,
    });
  });

  it('starts nothing on a disabled span', () => {
    const { span, edge, at, changes } = mount({
      options: { isDisabled: (each) => each.id === 'a' },
    });
    expect(span('a').hasAttribute('data-disabled')).toBe(true);
    drag(span('a'), at('mon', 90), at('mon', 150)).drop();
    drag(edge('a', 'end'), at('mon', 117), at('mon', 150)).drop();
    expect(key(span('a'), 'ArrowDown').defaultPrevented).toBe(false);
    expect(changes).toHaveLength(0);
  });

  it('keeps the dragged span where it is when others change, and ends quietly when it goes', () => {
    const { api, span, at, changes, messages } = mount();
    const gesture = drag(span('a'), at('mon', 90), at('mon', 120));
    api.setSpans([...START, { id: 'c', track: 'wed', start: 0, end: 30 }]);
    expect(api.spans.spans()).toEqual([
      { id: 'a', track: 'mon', start: 90, end: 150 },
      START[1],
      { id: 'c', track: 'wed', start: 0, end: 30 },
    ]);
    api.setSpans([START[1]!]);
    expect(api.spans.draft()).toBe(null);
    gesture.drop();
    expect(changes).toHaveLength(0);
    expect(messages).toEqual([]);
  });

  it('shows the spans that changed while the instance was stopped', () => {
    const { api, placed, stop, restart } = mount({
      spans: [
        { id: 'a', track: 'mon', start: 0, end: 60 },
        { id: 'b', track: 'mon', start: 60, end: 120 },
      ],
    });
    expect(placed('a')).toEqual(['0', '0.25', '0', '1']);
    stop();
    api.setSpans([
      { id: 'a', track: 'mon', start: 0, end: 120 },
      { id: 'b', track: 'mon', start: 60, end: 120 },
    ]);
    restart();
    expect(placed('a')).toEqual(['0', '0.5', '0', '2']);
    expect(placed('b')).toEqual(['0.25', '0.25', '1', '2']);
  });

  it('puts the spans back when the instance stops mid-drag', () => {
    const { api, span, at, placed, changes, stop, restart } = mount();
    const gesture = drag(span('a'), at('mon', 90), at('mon', 150));
    expect(placed('a')[0]).toBe('0.5');
    stop();
    expect(api.spans.draft()).toBe(null);
    gesture.drop();
    expect(changes).toHaveLength(0);
    restart();
    expect(placed('a')).toEqual(['0.25', '0.25', '0', '1']);
    expect(span('a').hasAttribute('data-dragging')).toBe(false);
  });
});

const frames = (count: number) =>
  new Promise<void>((resolve) => {
    const step = (left: number) =>
      left ? requestAnimationFrame(() => step(left - 1)) : resolve();
    step(count);
  });

describe('createSpans near a scroller edge', () => {
  it('scrolls the tracks while the pointer holds near the edge, and the span follows the content', async () => {
    const { root, api, span, at } = mount({
      rootStyle: 'display: flex; width: 300px; height: 120px; overflow: auto',
    });
    root.scrollTop = 0;
    const bottom = root.getBoundingClientRect().bottom - 4;
    const from = at('mon', 90);
    pointer('pointerdown', from, {}, span('a'));
    pointer('pointermove', { x: from.x, y: from.y + 10 });
    pointer('pointermove', { x: from.x, y: bottom });
    const before = api.spans.spans()[0]!.start;
    await frames(8);
    expect(root.scrollTop).toBeGreaterThan(20);
    expect(api.spans.spans()[0]!.start).toBeGreaterThan(before);
    pointer('pointerup', { x: from.x, y: bottom }, {}, span('a'));
  });
});

describe('createSpans with the keyboard', () => {
  it('moves a span a step along its track, and its end with Shift', () => {
    const { span, changes, messages } = mount();
    expect(key(span('a'), 'ArrowDown').defaultPrevented).toBe(true);
    expect(changes[0]!.spans[0]).toMatchObject({ start: 75, end: 135 });
    expect(changes[0]!.change).toMatchObject({ reason: 'step' });
    expect(changes[0]!.details).toEqual({ id: 'a', action: 'move' });
    key(span('a'), 'ArrowUp', { shiftKey: true });
    expect(changes[1]!.spans[0]).toMatchObject({ start: 75, end: 120 });
    expect(changes[1]!.details.action).toBe('resize');
    expect(messages.map((each) => each.label)).toEqual([
      'mon, 75 to 135',
      'mon, 75 to 120',
    ]);
  });

  it('moves a span to the next track across, and keeps focus on it there', async () => {
    const { span, track, changes } = mount();
    span('a').focus();
    key(span('a'), 'ArrowRight');
    expect(changes[0]!.spans[0]).toMatchObject({ track: 'tue' });
    await frames(1);
    expect(span('a').parentElement).toBe(track('tue'));
    expect(document.activeElement).toBe(span('a'));
    // No track before the first.
    key(span('b'), 'ArrowLeft');
    expect(changes[1]!.spans[1]).toMatchObject({ id: 'b', track: 'mon' });
    expect(key(span('b'), 'ArrowLeft').defaultPrevented).toBe(false);
  });

  it('follows the reading direction across tracks', () => {
    const { span, changes } = mount({ dir: 'rtl' });
    key(span('a'), 'ArrowLeft');
    expect(changes[0]!.spans[0]).toMatchObject({ track: 'tue' });
  });

  it('runs along x for rows, with the arrows across going up and down', () => {
    const { span, changes } = mount({
      tracks: ['mon', 'tue'],
      rootStyle: 'width: 240px',
      trackStyle: 'position: relative; width: 240px; height: 40px',
      options: { axis: () => 'x' },
    });
    key(span('a'), 'ArrowRight');
    expect(changes[0]!.spans[0]).toMatchObject({ start: 75, end: 135 });
    key(span('a'), 'ArrowDown');
    expect(changes[1]!.spans[0]).toMatchObject({ track: 'tue' });
  });

  it('does nothing when a key would overlap another span', () => {
    const { span, changes } = mount({
      spans: [
        { id: 'a', track: 'mon', start: 60, end: 120 },
        { id: 'b', track: 'mon', start: 120, end: 180 },
      ],
      options: { allowsOverlap: () => false },
    });
    expect(key(span('a'), 'ArrowDown').defaultPrevented).toBe(true);
    expect(changes).toHaveLength(0);
  });

  it('deletes with Delete or Backspace, unless allowsDelete() says no', () => {
    const { span, changes, messages } = mount();
    key(span('a'), 'Delete');
    expect(changes[0]!.spans).toEqual([START[1]]);
    expect(changes[0]!.change).toMatchObject({ reason: 'clear' });
    expect(changes[0]!.details).toEqual({ id: 'a', action: 'delete' });
    expect(messages[0]).toMatchObject({
      type: 'delete',
      label: 'mon, 60 to 120',
    });

    const kept = mount({ options: { allowsDelete: () => false } });
    expect(key(kept.span('a'), 'Backspace').defaultPrevented).toBe(false);
    expect(kept.changes).toHaveLength(0);
  });

  it('leaves keys with modifiers to the span’s other handlers', () => {
    const seen: string[] = [];
    const { span, changes } = mount({
      handlers: () => ({
        keydown: (event) => seen.push((event as KeyboardEvent).key),
      }),
    });
    key(span('a'), 'ArrowDown', { altKey: true });
    key(span('a'), 'Enter');
    expect(changes).toHaveLength(0);
    expect(seen).toEqual(['ArrowDown', 'Enter']);
  });
});

describe('createSpans from code', () => {
  it('changes a span inside the limits, or deletes it, with the reason action', () => {
    const { api, changes } = mount();
    expect(api.spans.update('a', { end: 400 })).toBe(true);
    expect(changes[0]!.spans[0]).toMatchObject({ start: 60, end: 240 });
    expect(changes[0]!.details).toEqual({ id: 'a', action: 'resize' });
    expect(changes[0]!.change).toMatchObject({ reason: 'action' });
    expect(api.spans.update('a', { start: 0, end: 180 })).toBe(true);
    expect(changes[1]!.details.action).toBe('move');
    expect(api.spans.remove('b')).toBe(true);
    expect(changes[2]!.spans).toEqual([
      { id: 'a', track: 'mon', start: 0, end: 180 },
    ]);
    expect(api.spans.remove('b')).toBe(false);
    expect(api.spans.update('zz', { start: 0 })).toBe(false);
  });

  it('puts a changed span on the grid and inside the size limits', () => {
    const { api, changes } = mount({ options: { minSize: () => 30 } });
    expect(api.spans.update('a', { start: 10, end: 11 })).toBe(true);
    expect(changes[0]!.spans[0]).toMatchObject({ start: 15, end: 45 });
    expect(api.spans.update('a', { start: -100, end: 400 })).toBe(true);
    expect(changes[1]!.spans[0]).toMatchObject({ start: 0, end: 240 });
  });
});

describe('createSpans with two pointers', () => {
  const touch = (id: number, isPrimary: boolean) => ({
    pointerId: id,
    pointerType: 'touch',
    isPrimary,
  });

  it('keeps dragging the span the first finger holds when a second lands on another', () => {
    const { api, span, at, changes } = mount();
    pointer('pointerdown', at('mon', 90), touch(1, true), span('a'));
    pointer('pointerdown', at('tue', 60), touch(2, false), span('b'));
    pointer('pointermove', at('mon', 95), touch(1, true));
    pointer('pointermove', at('mon', 135), touch(1, true));
    expect(api.spans.draft()).toMatchObject({ id: 'a', action: 'move' });
    pointer('pointerup', at('mon', 135), touch(1, true), span('a'));
    expect(changes).toHaveLength(1);
    expect(changes[0]!.details).toEqual({ id: 'a', action: 'move' });
    expect(changes[0]!.spans).toEqual([
      { id: 'a', track: 'mon', start: 105, end: 165 },
      START[1],
    ]);
  });

  it('makes nothing from a second finger on an empty track', () => {
    let made = 0;
    const { api, span, track, at, changes } = mount({
      options: { create: (each) => ({ ...each, id: `new${++made}` }) },
    });
    pointer('pointerdown', at('mon', 90), touch(1, true), span('a'));
    pointer('pointerdown', at('wed', 60), touch(2, false), track('wed'));
    expect(made).toBe(0);
    pointer('pointermove', at('mon', 95), touch(1, true));
    pointer('pointermove', at('mon', 135), touch(1, true));
    expect(api.spans.draft()).toMatchObject({ id: 'a', action: 'move' });
    pointer('pointerup', at('mon', 135), touch(1, true), span('a'));
    expect(changes).toHaveLength(1);
    expect(changes[0]!.spans.map((each) => each.id)).toEqual(['a', 'b']);
  });
});
