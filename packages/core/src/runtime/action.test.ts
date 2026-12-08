import { describe, expect, it, vi } from 'vitest';

import { popupResult } from './action';
import type { ActionDetails } from './action';
import { withChangeSource } from './change';
import type { ChangeOptions } from './change';
import { defineBehavior } from './define';
import { createInstance } from './instance';
import { event } from './schema';

/** A button whose `press` is an action event, and a plain `hover`. */
const pressable = defineBehavior({
  name: 'pressable',
  parts: ['root'],
  props: {},
  events: {
    press: event<string>({ isAction: true }),
    hover: event<string>(),
  },
  setup(ctx) {
    return {
      press: (detail: string, change?: ChangeOptions) =>
        ctx.emit('press', detail, change),
      hover: (detail: string) => ctx.emit('hover', detail),
    };
  },
  connect: () => ({ root: { attrs: {} } }),
});

/** Composes `pressable` and passes its `press` on as its own `run`. */
const composer = defineBehavior({
  name: 'composer',
  parts: ['root'],
  props: {},
  events: { run: event<string>({ isAction: true }) },
  setup(ctx) {
    const inner = ctx.use(pressable, () => ({
      onPress: (detail: string, details: ActionDetails) =>
        ctx.emit('run', detail, details),
    }));
    return { press: (detail: string) => inner.api.press(detail) };
  },
  connect: () => ({ root: { attrs: {} } }),
});

describe('action events', () => {
  it('give the callback the source and event, and return nothing without a wait', () => {
    const onPress = vi.fn();
    const instance = createInstance(pressable, { props: { onPress } });
    const domEvent = { type: 'click' };
    const wait = instance.api.press('save', {
      reason: 'press',
      event: domEvent,
      source: 'mouse',
    });
    expect(wait).toBeUndefined();
    const [detail, details] = onPress.mock.calls[0] as [string, ActionDetails];
    expect(detail).toBe('save');
    expect(details.source).toBe('mouse');
    expect(details.event).toBe(domEvent);
    expect(details).not.toHaveProperty('reason');
  });

  it('wait for a Promise the callback returns', async () => {
    let resolve!: (value: string) => void;
    const work = new Promise<string>((done) => (resolve = done));
    const instance = createInstance(pressable, {
      props: { onPress: () => work },
    });
    const wait = instance.api.press('save');
    expect(wait).toBeInstanceOf(Promise);
    resolve('saved');
    await expect(wait).resolves.toEqual(['saved']);
  });

  it('wait for every Promise passed to waitUntil(), and for the returned one', async () => {
    const order: string[] = [];
    const later = (name: string, ms: number) =>
      new Promise<void>((done) =>
        setTimeout(() => {
          order.push(name);
          done();
        }, ms),
      );
    const instance = createInstance(pressable, {
      props: {
        onPress: (_detail: string, details: ActionDetails) => {
          details.waitUntil(later('first', 20));
          details.waitUntil(later('second', 5));
          return later('returned', 10);
        },
      },
    });
    await instance.api.press('save');
    expect(order).toEqual(['second', 'returned', 'first']);
  });

  it('settle only once every wait has, rejecting with the first rejection', async () => {
    let resolveSlow!: () => void;
    const slow = new Promise<void>((done) => (resolveSlow = done));
    const instance = createInstance(pressable, {
      props: {
        onPress: (_detail: string, details: ActionDetails) => {
          details.waitUntil(Promise.reject(new Error('first')));
          details.waitUntil(slow);
        },
      },
    });
    let isSettled = false;
    const wait = instance.api.press('save');
    const outcome = wait!.then(
      () => 'resolved',
      (error: Error) => error.message,
    );
    void outcome.then(() => (isSettled = true));
    await new Promise((done) => setTimeout(done, 10));
    // The rejected wait doesn't end it while the slow one runs.
    expect(isSettled).toBe(false);
    resolveSlow();
    expect(await outcome).toBe('first');
  });

  it('throw from waitUntil() once the callback returned', () => {
    let held: ActionDetails | undefined;
    const instance = createInstance(pressable, {
      props: {
        onPress: (_detail: string, details: ActionDetails) => {
          held = details;
        },
      },
    });
    instance.api.press('save');
    expect(() => held!.waitUntil(Promise.resolve())).toThrow(/waitUntil/);
  });

  it("don't wait for a popup's result unless it is passed to waitUntil()", async () => {
    const popup = popupResult(new Promise<void>(() => undefined));
    const returning = createInstance(pressable, {
      props: { onPress: () => popup },
    });
    expect(returning.api.press('open')).toBeUndefined();

    const passing = createInstance(pressable, {
      props: {
        onPress: (_detail: string, details: ActionDetails) =>
          details.waitUntil(popup),
      },
    });
    expect(passing.api.press('open')).toBeInstanceOf(Promise);
  });

  it('let a callback that throws throw', () => {
    const instance = createInstance(pressable, {
      props: {
        onPress: () => {
          throw new Error('Broken');
        },
      },
    });
    expect(() => instance.api.press('save')).toThrow('Broken');
  });

  it('report the agent as the source while withChangeSource() runs', () => {
    const onPress = vi.fn();
    const instance = createInstance(pressable, { props: { onPress } });
    withChangeSource('agent', () =>
      instance.api.press('save', { source: 'keyboard' }),
    );
    expect(onPress.mock.calls[0]![1]).toMatchObject({ source: 'agent' });
  });

  it("pass a composer's wait on to the composed definition", async () => {
    let resolve!: () => void;
    const work = new Promise<void>((done) => (resolve = done));
    const onRun = vi.fn(() => work);
    const instance = createInstance(composer, { props: { onRun } });
    const wait = instance.api.press('save');
    expect(onRun).toHaveBeenCalledWith(
      'save',
      expect.objectContaining({ source: 'programmatic' }),
    );
    expect(wait).toBeInstanceOf(Promise);
    resolve();
    await expect(wait).resolves.toBeDefined();
  });

  it('leave plain events as they were: no details, nothing returned', () => {
    const onHover = vi.fn(() => Promise.resolve());
    const instance = createInstance(pressable, { props: { onHover } });
    expect(instance.api.hover('save')).toBeUndefined();
    expect(onHover).toHaveBeenCalledWith('save');
  });
});
