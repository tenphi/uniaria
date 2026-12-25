import { describe, expect, it, vi } from 'vitest';

import { withChangeSource } from './change';
import type { ChangeDetails } from './change';
import { defineBehavior } from './define';
import { createInstance } from './instance';
import { bindable } from './schema';

/** A disclosure whose `isOpen` a definition sets as its handlers would. */
const disclosure = defineBehavior({
  name: 'disclosure',
  parts: ['root'],
  props: { isOpen: bindable(false) },
  setup(ctx) {
    return {
      set: (
        isOpen: boolean,
        change?: Parameters<typeof ctx.props.isOpen.set>[1],
      ) => ctx.props.isOpen.set(isOpen, change),
      reset: () => ctx.props.isOpen.reset(),
    };
  },
  expose: ({ props }) => ({ isOpen: props.isOpen.get() }),
  connect: ({ props }) => ({
    root: { attrs: { 'data-open': props.isOpen.get() ? '' : undefined } },
  }),
});

describe('change details', () => {
  it('reports the reason, event and source a definition passes', () => {
    const onOpenChange = vi.fn();
    const instance = createInstance(disclosure, { props: { onOpenChange } });
    const event = { type: 'keydown' };
    instance.api.set(true, { reason: 'trigger', event, source: 'keyboard' });
    const [value, details] = onOpenChange.mock.calls[0] as [
      boolean,
      ChangeDetails,
    ];
    expect(value).toBe(true);
    expect(details).toMatchObject({
      reason: 'trigger',
      event,
      source: 'keyboard',
      isCanceled: false,
    });
  });

  it('is an action from code without a change', () => {
    const onOpenChange = vi.fn();
    const instance = createInstance(disclosure, { props: { onOpenChange } });
    instance.api.set(true);
    expect(onOpenChange.mock.calls[0]![1]).toMatchObject({
      reason: 'action',
      source: 'programmatic',
    });
  });

  it('takes the source withChangeSource() sets, nested changes included', () => {
    const onOpenChange = vi.fn();
    const instance = createInstance(disclosure, { props: { onOpenChange } });
    withChangeSource('agent', () =>
      instance.api.set(true, { reason: 'trigger', source: 'mouse' }),
    );
    expect(onOpenChange.mock.calls[0]![1]).toMatchObject({ source: 'agent' });
    instance.api.set(false, { reason: 'trigger', source: 'mouse' });
    expect(onOpenChange.mock.calls[1]![1]).toMatchObject({ source: 'mouse' });
  });

  it('puts a cancelled uncontrolled change back before anything flushes', () => {
    const instance = createInstance(disclosure, {
      props: {
        onOpenChange: (_value: boolean, details: ChangeDetails) =>
          details.cancel(),
      },
    });
    instance.start();
    const listener = vi.fn();
    instance.subscribe(listener);
    expect(instance.api.set(true)).toBe(false);
    expect(instance.getState().isOpen).toBe(false);
    expect(instance.connect().root.attrs['data-open']).toBeUndefined();
  });

  it('lets listeners read the new value before a cancel', () => {
    let seen: boolean | undefined;
    const instance = createInstance(disclosure, {
      props: {
        onOpenChange: (_value: boolean, details: ChangeDetails) => {
          seen = instance.getState().isOpen;
          details.cancel();
        },
      },
    });
    instance.api.set(true);
    expect(seen).toBe(true);
    expect(instance.getState().isOpen).toBe(false);
  });

  it('returns whether the value took', () => {
    const uncontrolled = createInstance(disclosure);
    expect(uncontrolled.api.set(true)).toBe(true);
    expect(uncontrolled.api.set(true)).toBe(true);

    const onOpenChange = vi.fn();
    const controlled = createInstance(disclosure, {
      props: { isOpen: false, onOpenChange },
    });
    expect(controlled.api.set(true)).toBe(false);
    expect(onOpenChange).toHaveBeenCalledOnce();
    expect(controlled.getState().isOpen).toBe(false);
  });

  it('records a cancel on a controlled value and changes nothing else', () => {
    let details: ChangeDetails | undefined;
    const instance = createInstance(disclosure, {
      props: {
        isOpen: false,
        onOpenChange: (_value: boolean, given: ChangeDetails) => {
          details = given;
          given.cancel();
        },
      },
    });
    expect(instance.api.set(true)).toBe(false);
    expect(details?.isCanceled).toBe(true);
    expect(instance.getState().isOpen).toBe(false);
  });

  it('cancels the details it passes on', () => {
    const passedOn = { reason: 'trigger' as const, cancel: vi.fn() };
    const instance = createInstance(disclosure, {
      props: {
        onOpenChange: (_value: boolean, details: ChangeDetails) =>
          details.cancel(),
      },
    });
    instance.api.set(true, passedOn);
    expect(passedOn.cancel).toHaveBeenCalledOnce();
  });

  it('reports a reset with the reason reset, and can cancel it', () => {
    const changes: ChangeDetails[] = [];
    let shouldCancel = false;
    const instance = createInstance(disclosure, {
      props: {
        onOpenChange: (_value: boolean, details: ChangeDetails) => {
          changes.push(details);
          if (shouldCancel) details.cancel();
        },
      },
    });
    instance.api.set(true);
    shouldCancel = true;
    instance.api.reset();
    expect(changes[1]).toMatchObject({ reason: 'reset', isCanceled: true });
    expect(instance.getState().isOpen).toBe(true);
  });
});

describe('a report while the ones before it wait for their answer', () => {
  /** A definition that composes the disclosure and passes its details on. */
  const outer = defineBehavior({
    name: 'outer',
    parts: ['root'],
    props: { isOpen: bindable(false) },
    setup(ctx) {
      const inner = ctx.use(disclosure, () => ({
        isOpen: ctx.props.isOpen.get(),
        onOpenChange: (isOpen: boolean, details: ChangeDetails) =>
          ctx.props.isOpen.set(isOpen, details),
      }));
      return { set: inner.api.set };
    },
    expose: ({ props }) => ({ isOpen: props.isOpen.get() }),
    connect: () => ({ root: { attrs: {} } }),
  });
  const pending = { reason: 'input', hasPending: true } as const;

  it.each([
    ['its own', disclosure],
    ["a composer's", outer],
  ])(
    'reaches an owner that still holds the same value, %s',
    (_name, definition) => {
      const onOpenChange = vi.fn();
      const instance = createInstance(definition, {
        props: { isOpen: true, onOpenChange },
      });
      instance.api.set(true, { reason: 'input' });
      expect(onOpenChange).not.toHaveBeenCalled();
      instance.api.set(true, pending);
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      const [value, details] = onOpenChange.mock.calls[0]!;
      expect(value).toBe(true);
      // For definitions only.
      expect(details).not.toHaveProperty('hasPending');
      // Not a mark that stays.
      instance.api.set(true, { reason: 'input' });
      expect(onOpenChange).toHaveBeenCalledTimes(1);
    },
  );

  it('is no change where nobody has to answer', () => {
    const onOpenChange = vi.fn();
    for (const definition of [disclosure, outer]) {
      const instance = createInstance(definition, {
        props: { defaultOpen: true, onOpenChange },
      });
      expect(instance.api.set(true, pending)).toBe(true);
    }
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
