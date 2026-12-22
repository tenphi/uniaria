import { afterEach, describe, expect, it } from 'vitest';

import { createInstance, defineBehavior } from '../runtime';
import type { ChangeOptions } from '../runtime';
import { createHostBinder } from './host-binder';
import { createConnect } from './connect';
import type {
  Connect,
  ConnectDraft,
  ConnectMessage,
  ConnectOptions,
} from './connect';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

interface Edge {
  readonly from: string;
  readonly to: string;
}

/** Ports by key, and where their middles sit in the flow, in px. */
const PORTS: Record<string, readonly [number, number]> = {
  'a:in': [0, 120],
  'a:out': [100, 120],
  'b:in': [250, 20],
  'b:out': [350, 20],
  'c:in': [250, 200],
  'c:out': [350, 200],
};

const nodeOf = (port: string) => port.split(':')[0]!;

/**
 * A flow of three nodes, A on the left and B and C on the right, each with
 * an `in` and an `out` port 10 px square. An `out` connects to another
 * node's `in`, once.
 */
function mount(options: Partial<ConnectOptions> = {}) {
  const connections: { from: string; to: string; change: ChangeOptions }[] = [];
  const messages: ConnectMessage[] = [];
  const drafts: (ConnectDraft | null)[] = [];
  const nodePresses: boolean[] = [];
  let edges: Edge[] = [];
  const definition = defineBehavior({
    name: 'flow',
    parts: ['root'],
    itemParts: ['node', 'port'],
    props: {},
    setup(ctx) {
      return createConnect(ctx, {
        port: 'port',
        canConnect: (from, to) =>
          from.endsWith(':out') &&
          to.endsWith(':in') &&
          nodeOf(from) !== nodeOf(to) &&
          !edges.some((edge) => edge.from === from && edge.to === to),
        onConnect: (from, to, change) => {
          connections.push({ from, to, change });
          edges = [...edges, { from, to }];
        },
        message: (message) => {
          messages.push(message);
          return '';
        },
        onDraftChange: (draft) => drafts.push(draft),
        ...options,
      });
    },
    expose: () => ({}),
    connect: () => ({ root: { attrs: {} } }),
    connectItem: ({ api }, part, key) =>
      part === 'port'
        ? api.portProps(key)
        : {
            attrs: {},
            on: {
              pointerdown: (event: Event) =>
                nodePresses.push(event.defaultPrevented),
            },
          },
  });
  const host = document.createElement('uni-flow');
  const root = document.createElement('div');
  root.setAttribute(
    'style',
    'position: fixed; left: 0; top: 0; width: 600px; height: 300px',
  );
  const nodes = new Map<string, HTMLElement>();
  for (const [name, x, y] of [
    ['a', 0, 95],
    ['b', 250, -5],
    ['c', 250, 175],
  ] as const) {
    const node = document.createElement('div');
    node.tabIndex = 0;
    node.setAttribute(
      'style',
      `position: absolute; left: ${x}px; top: ${y}px; width: 100px; height: 50px`,
    );
    root.append(node);
    nodes.set(name, node);
  }
  const ports = new Map<string, HTMLElement>();
  for (const [key, [x, y]] of Object.entries(PORTS)) {
    const port = document.createElement('div');
    port.setAttribute(
      'aria-label',
      `${nodeOf(key).toUpperCase()} ${key.split(':')[1]}`,
    );
    port.setAttribute(
      'style',
      `position: fixed; left: ${x - 5}px; top: ${y - 5}px; width: 10px; height: 10px`,
    );
    nodes.get(nodeOf(key))!.append(port);
    ports.set(key, port);
  }
  host.append(root);
  document.body.append(host);
  const instance = createInstance(definition, { props: {} });
  const binder = createHostBinder(instance, host);
  binder.attach('root', root);
  for (const [name, node] of nodes) binder.attachItem('node', name, node);
  for (const [key, port] of ports) binder.attachItem('port', key, port);
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  return {
    instance,
    api: instance.api as unknown as Connect,
    nodes,
    ports,
    connections,
    messages,
    drafts,
    nodePresses,
    roles: () =>
      Object.fromEntries(
        [...ports].map(([key, port]) => [
          key,
          port.getAttribute('data-connect'),
        ]),
      ),
  };
}

function pointer(
  type: string,
  [x, y]: readonly [number, number],
  on: EventTarget = document,
  init: PointerEventInit = {},
) {
  const event = new PointerEvent(type, {
    pointerId: 4,
    pointerType: 'mouse',
    isPrimary: true,
    ...init,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    bubbles: true,
    cancelable: true,
    composed: true,
    clientX: x,
    clientY: y,
  });
  on.dispatchEvent(event);
  return event;
}

function key(target: EventTarget, name: string, init: KeyboardEventInit = {}) {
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

describe('createConnect with a pointer', () => {
  it('drags a loose line out of a port, snaps it onto a port that takes it, and connects on release', () => {
    const { api, ports, connections, messages, roles, nodePresses } = mount();
    const down = pointer('pointerdown', PORTS['a:out']!, ports.get('a:out'));
    // Prevented, so a node's own drag leaves it.
    expect(down.defaultPrevented).toBe(true);
    expect(nodePresses).toEqual([true]);
    pointer('pointermove', [150, 150]);
    expect(api.draft()).toEqual({
      from: 'a:out',
      to: null,
      x: 150,
      y: 150,
      isKeyboard: false,
    });
    expect(roles()).toEqual({
      'a:in': null,
      'a:out': 'source',
      'b:in': 'candidate',
      'b:out': null,
      'c:in': 'candidate',
      'c:out': null,
    });
    // Within 28 px of B's in: the loose end sits on it.
    pointer('pointermove', [235, 30]);
    expect(api.draft()).toMatchObject({ to: 'b:in', x: 250, y: 20 });
    expect(roles()['b:in']).toBe('target');
    pointer('pointerup', [235, 30]);
    expect(connections).toEqual([
      {
        from: 'a:out',
        to: 'b:in',
        change: expect.objectContaining({ reason: 'drag' }),
      },
    ]);
    expect(messages.at(-1)).toEqual({
      type: 'connect',
      from: 'a:out',
      to: 'b:in',
      fromLabel: 'A out',
      toLabel: 'B in',
    });
    expect(api.draft()).toBeNull();
    expect(Object.values(roles()).every((role) => role === null)).toBe(true);
  });

  it('draws from the port the first finger holds when a second lands on another', () => {
    const { ports, connections } = mount();
    const first = { pointerId: 1, pointerType: 'touch', isPrimary: true };
    const second = { pointerId: 2, pointerType: 'touch', isPrimary: false };
    pointer('pointerdown', PORTS['a:out']!, ports.get('a:out'), first);
    pointer('pointerdown', PORTS['b:out']!, ports.get('b:out'), second);
    pointer('pointermove', [150, 150], document, first);
    pointer('pointermove', [245, 195], document, first);
    pointer('pointerup', [245, 195], document, first);
    expect(connections.map(({ from, to }) => [from, to])).toEqual([
      ['a:out', 'c:in'],
    ]);
  });

  it('connects nothing released away from a port, or after Escape', () => {
    const { api, ports, connections, messages } = mount();
    pointer('pointerdown', PORTS['a:out']!, ports.get('a:out'));
    pointer('pointermove', [235, 30]);
    pointer('pointermove', [180, 100]);
    expect(api.draft()).toMatchObject({ to: null, x: 180, y: 100 });
    pointer('pointerup', [180, 100]);
    expect(connections).toEqual([]);
    pointer('pointerdown', PORTS['a:out']!, ports.get('a:out'));
    pointer('pointermove', [235, 30]);
    expect(key(document.body, 'Escape').defaultPrevented).toBe(true);
    expect(api.draft()).toBeNull();
    pointer('pointerup', [235, 30]);
    expect(connections).toEqual([]);
    // A pointer that lets go says nothing: the line going away shows it.
    expect(messages).toEqual([]);
  });

  it('connects nothing to a port that went mid-drag', () => {
    const { api, nodes, ports, connections } = mount();
    pointer('pointerdown', PORTS['a:out']!, ports.get('a:out'));
    pointer('pointermove', [150, 150]);
    // Another person deletes B: its in no longer takes the line.
    nodes.get('b')!.remove();
    pointer('pointermove', [248, 22]);
    expect(api.draft()).toMatchObject({ to: null });
    pointer('pointerup', [248, 22]);
    // C goes after the line snapped onto its in, before the release.
    pointer('pointerdown', PORTS['a:out']!, ports.get('a:out'));
    pointer('pointermove', [150, 150]);
    pointer('pointermove', [248, 198]);
    expect(api.draft()).toMatchObject({ to: 'c:in' });
    nodes.get('c')!.remove();
    pointer('pointerup', [248, 198]);
    expect(api.draft()).toBeNull();
    expect(connections).toEqual([]);
  });

  it('connects nothing from a port that went mid-drag', () => {
    const { api, nodes, ports, connections } = mount();
    pointer('pointerdown', PORTS['a:out']!, ports.get('a:out'));
    pointer('pointermove', [150, 150]);
    pointer('pointermove', [248, 22]);
    expect(api.draft()).toMatchObject({ to: 'b:in' });
    nodes.get('a')!.remove();
    pointer('pointerup', [248, 22]);
    expect(api.draft()).toBeNull();
    expect(connections).toEqual([]);
  });

  it('draws nothing for a press that never moves', () => {
    const { api, ports, drafts } = mount();
    pointer('pointerdown', PORTS['a:out']!, ports.get('a:out'));
    pointer('pointerup', PORTS['a:out']!);
    expect(api.draft()).toBeNull();
    expect(drafts).toEqual([]);
  });

  it('puts the loose end in point()’s units, and snaps within radius()', () => {
    const { api, ports } = mount({
      point: (x, y) => ({ x: x / 2, y: y / 2 }),
      radius: () => 5,
    });
    pointer('pointerdown', PORTS['a:out']!, ports.get('a:out'));
    pointer('pointermove', [240, 30]);
    expect(api.draft()).toMatchObject({ to: null, x: 120, y: 15 });
    pointer('pointermove', [248, 22]);
    expect(api.draft()).toMatchObject({ to: 'b:in', x: 125, y: 10 });
  });

  it('tells onDraftChange every step, and null at the end', () => {
    const { ports, drafts } = mount();
    pointer('pointerdown', PORTS['a:out']!, ports.get('a:out'));
    pointer('pointermove', [150, 150]);
    pointer('pointermove', [235, 30]);
    pointer('pointerup', [235, 30]);
    expect(drafts.map((draft) => (draft ? draft.to : 'ended'))).toEqual([
      null,
      null,
      'b:in',
      'ended',
    ]);
  });

  it('gives ports touch-action, and lets go when the instance stops', () => {
    const { api, instance, ports } = mount();
    expect(ports.get('a:out')!.style.touchAction).toBe('none');
    pointer('pointerdown', PORTS['a:out']!, ports.get('a:out'));
    pointer('pointermove', [150, 150]);
    instance.stop();
    expect(api.draft()).toBeNull();
    expect(ports.get('a:out')!.hasAttribute('data-connect')).toBe(false);
  });
});

describe('createConnect with the keyboard', () => {
  it('starts at a port, arrows through the ports that take it, and connects with Enter', () => {
    const { api, nodes, connections, messages } = mount();
    const node = nodes.get('a')!;
    node.focus();
    expect(api.start('a:out')).toBe(true);
    expect(api.draft()).toEqual({
      from: 'a:out',
      to: null,
      x: 100,
      y: 120,
      isKeyboard: true,
    });
    expect(messages.at(-1)).toMatchObject({
      type: 'start',
      fromLabel: 'A out',
    });
    // Right: C's in is nearer the line ahead than B's.
    expect(api.keydown(key(node, 'ArrowRight'))).toBe(true);
    expect(api.draft()).toMatchObject({ to: 'c:in', x: 250, y: 200 });
    expect(messages.at(-1)).toMatchObject({ type: 'target', toLabel: 'C in' });
    const up = new KeyboardEvent('keydown', {
      key: 'ArrowUp',
      cancelable: true,
    });
    expect(api.keydown(up)).toBe(true);
    expect(up.defaultPrevented).toBe(true);
    expect(api.draft()!.to).toBe('b:in');
    // Nothing further up: it stays.
    api.keydown(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    expect(api.draft()!.to).toBe('b:in');
    const enter = new KeyboardEvent('keydown', {
      key: 'Enter',
      cancelable: true,
    });
    expect(api.keydown(enter)).toBe(true);
    expect(connections).toEqual([
      {
        from: 'a:out',
        to: 'b:in',
        change: expect.objectContaining({ reason: 'option', event: enter }),
      },
    ]);
    expect(api.isActive()).toBe(false);
    expect(document.activeElement).toBe(node);
  });

  it('leaves out a connection already made, and lets go with Escape or Tab', () => {
    const { api, connections, messages } = mount();
    api.start('a:out');
    api.target('b:in');
    api.commit();
    expect(connections[0]!.change).toMatchObject({ reason: 'action' });
    api.start('a:out');
    api.keydown(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    api.keydown(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    // B's in already has the connection, so up finds nothing.
    expect(api.draft()!.to).toBe('c:in');
    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      cancelable: true,
    });
    expect(api.keydown(escape)).toBe(true);
    expect(escape.defaultPrevented).toBe(true);
    expect(api.draft()).toBeNull();
    expect(messages.at(-1)).toMatchObject({ type: 'cancel' });
    api.start('a:out');
    const tab = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
    expect(api.keydown(tab)).toBe(true);
    // Tab still moves focus on.
    expect(tab.defaultPrevented).toBe(false);
    expect(api.isActive()).toBe(false);
  });

  it('starts only from a port some port takes, and points only at those', () => {
    const { api } = mount();
    expect(api.start('a:in')).toBe(false);
    expect(api.start('nowhere')).toBe(false);
    expect(api.target('c:in')).toBe(false);
    api.start('a:out');
    expect(api.target('b:out')).toBe(false);
    expect(api.target('c:in')).toBe(true);
    expect(api.target(null)).toBe(true);
    expect(api.commit()).toBe(false);
    expect(api.isActive()).toBe(false);
  });

  it('connects nothing with Enter to a port that went, and arrows on from the start', () => {
    const { api, nodes, connections } = mount();
    api.start('a:out');
    api.target('b:in');
    nodes.get('b')!.remove();
    const enter = new KeyboardEvent('keydown', {
      key: 'Enter',
      cancelable: true,
    });
    expect(api.keydown(enter)).toBe(true);
    expect(connections).toEqual([]);
    expect(api.isActive()).toBe(true);
    api.keydown(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(api.draft()!.to).toBe('c:in');
  });

  it('lets go of a keyboard connection when a press lands anywhere', () => {
    const { api, nodes, messages } = mount();
    api.start('a:out');
    pointer('pointerdown', [500, 280], nodes.get('c')!);
    expect(api.isActive()).toBe(false);
    expect(messages.at(-1)).toMatchObject({ type: 'cancel' });
  });

  it('leaves keys alone while nothing, or a pointer, draws', () => {
    const { api, ports } = mount();
    expect(api.keydown(new KeyboardEvent('keydown', { key: 'Enter' }))).toBe(
      false,
    );
    pointer('pointerdown', PORTS['a:out']!, ports.get('a:out'));
    pointer('pointermove', [150, 150]);
    expect(
      api.keydown(new KeyboardEvent('keydown', { key: 'ArrowRight' })),
    ).toBe(false);
    api.start('a:out');
    expect(
      api.keydown(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true })),
    ).toBe(false);
  });
});
