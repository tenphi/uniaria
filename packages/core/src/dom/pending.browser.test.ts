import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createInstance, defineBehavior, prop } from '../runtime';
import { destroyAnnouncer } from './announcer';
import { createPending } from './pending';

/** Tracks waits for the whole thing or per key, as Button and MenuList do. */
const pendingThing = defineBehavior({
  name: 'pending-thing',
  parts: ['root'],
  props: {
    isPending: prop(false),
    pendingAnnouncement: prop('Loading'),
  },
  setup(ctx) {
    return createPending(ctx, {
      part: 'root',
      isPending: ctx.props.isPending,
      announcement: ctx.props.pendingAnnouncement,
    });
  },
  expose: ({ api }) => ({
    isPending: api.isPending(),
    keys: api.keys(),
    isAnyPending: api.isAnyPending(),
  }),
  connect: () => ({ root: { attrs: {} } }),
});

function mount(props: { isPending?: boolean; pendingAnnouncement?: string }) {
  const root = document.createElement('div');
  document.body.append(root);
  const instance = createInstance(pendingThing, { props });
  instance.attach('root', root);
  instance.start();
  return instance;
}

function deferred() {
  let resolve!: () => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<void>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

/** What the polite region holds now. */
function said(): string[] {
  const region = document.querySelector(
    '[data-uni-live-announcer] [aria-live="polite"]',
  );
  return [...(region?.children ?? [])].map((node) => node.textContent ?? '');
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  destroyAnnouncer();
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('createPending', () => {
  it('keeps the whole thing pending until its wait settles, and resolves with whether it resolved', async () => {
    const instance = mount({});
    const work = deferred();
    const settled = instance.api.track(work.promise);
    expect(instance.getState()).toEqual({
      isPending: true,
      keys: [],
      isAnyPending: true,
    });
    work.resolve();
    await expect(settled).resolves.toBe(true);
    expect(instance.getState().isPending).toBe(false);
    expect(instance.api.track(undefined)).toBeUndefined();
  });

  it('keeps keys pending in the order they started, the same array until they change', async () => {
    const instance = mount({});
    const first = deferred();
    const second = deferred();
    instance.api.track(first.promise, 'rename');
    const settledSecond = instance.api.track(second.promise, 'move');
    const keys = instance.api.keys();
    expect(keys).toEqual(['rename', 'move']);
    expect(instance.api.isPending('rename')).toBe(true);
    expect(instance.api.isPending()).toBe(false);
    expect(instance.api.keys()).toBe(keys);
    second.resolve();
    await settledSecond;
    expect(instance.api.keys()).toEqual(['rename']);
  });

  it('handles a rejection: pending ends, it resolves false and development warns', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const instance = mount({});
    const work = deferred();
    const settled = instance.api.track(work.promise, 'rename');
    work.reject(new Error('Offline'));
    await expect(settled).resolves.toBe(false);
    expect(instance.api.keys()).toEqual([]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Offline'));
  });

  it('is pending while the isPending option is true', () => {
    const instance = mount({ isPending: true });
    expect(instance.getState()).toMatchObject({
      isPending: true,
      isAnyPending: true,
    });
    instance.setProps({ isPending: false });
    instance.sync();
    expect(instance.getState().isPending).toBe(false);
  });

  it('says the announcement politely once pending for a second, once, and nothing on settle', async () => {
    const instance = mount({});
    const work = deferred();
    const settled = instance.api.track(work.promise);
    await vi.advanceTimersByTimeAsync(900);
    expect(said()).toEqual([]);
    await vi.advanceTimersByTimeAsync(300);
    expect(said()).toEqual(['Loading']);
    await vi.advanceTimersByTimeAsync(2000);
    expect(said()).toEqual(['Loading']);
    work.resolve();
    await settled;
    await vi.advanceTimersByTimeAsync(2000);
    expect(said()).toEqual(['Loading']);
  });

  it('says nothing for a wait that settles sooner, after stopping, or with an empty announcement', async () => {
    const quick = mount({});
    const work = deferred();
    const settled = quick.api.track(work.promise);
    await vi.advanceTimersByTimeAsync(500);
    work.resolve();
    await settled;

    const stopped = mount({});
    stopped.api.track(new Promise(() => undefined));
    stopped.stop();

    const silent = mount({ isPending: true, pendingAnnouncement: '' });

    await vi.advanceTimersByTimeAsync(3000);
    expect(said()).toEqual([]);
    expect(silent.getState().isPending).toBe(true);
  });

  it('announces a custom text for the isPending option, from the start', async () => {
    mount({ isPending: true, pendingAnnouncement: 'Saving' });
    await vi.advanceTimersByTimeAsync(1200);
    expect(said()).toEqual(['Saving']);
  });
});
