import { describe, expect, it, vi } from 'vitest';

import { isHeard, withChangeSource } from './change';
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

describe('isHeard', () => {
  /** A percent whose owner keeps it as text, in whole numbers. */
  const composer = defineBehavior({
    name: 'composer',
    parts: ['root'],
    props: { text: bindable('50%') },
    setup(ctx) {
      const inner = ctx.use(
        defineBehavior({
          name: 'number',
          parts: ['root'],
          props: { value: bindable(0) },
          setup: ({ props }) => ({ set: props.value.set }),
          connect: () => ({ root: { attrs: {} } }),
        }),
        () => ({
          value: Number.parseFloat(ctx.props.text.get()),
          onValueChange: (next: number, details: ChangeDetails) =>
            ctx.props.text.set(`${Math.round(next)}%`, details),
        }),
      );
      return { set: inner.api.set, batch: ctx.batch };
    },
    expose: ({ props }) => ({ text: props.text.get() }),
    connect: () => ({ root: { attrs: {} } }),
  });
  const mount = (onTextChange = vi.fn()) => ({
    onTextChange,
    api: createInstance(composer, { props: { text: '50%', onTextChange } }).api,
  });

  it('is true for a change its owner is told of', () => {
    const { api, onTextChange } = mount();
    expect(isHeard(() => api.set(60))).toBe(true);
    expect(onTextChange).toHaveBeenCalledTimes(1);
  });

  it('is false for one that a bindable drops, its own or a composer’s', () => {
    const { api, onTextChange } = mount();
    expect(isHeard(() => api.set(50))).toBe(false);
    // Another number, and the same text.
    expect(isHeard(() => api.set(50.2))).toBe(false);
    expect(onTextChange).not.toHaveBeenCalled();
  });

  it('is true for one the owner cancels: it was told', () => {
    const { api } = mount(
      vi.fn((_text: string, details: ChangeDetails) => details.cancel()),
    );
    expect(isHeard(() => api.set(60))).toBe(true);
  });

  it('is the same inside a batch', () => {
    const { api } = mount();
    expect(isHeard(() => api.batch(() => void api.set(50.2)))).toBe(false);
    expect(isHeard(() => api.batch(() => void api.set(60)))).toBe(true);
    api.batch(() => {
      expect(isHeard(() => api.set(50.2))).toBe(false);
      expect(isHeard(() => api.set(60))).toBe(true);
    });
  });

  it('is true when one of several changes is told, and when none is asked for', () => {
    const { api } = mount();
    expect(
      isHeard(() => {
        api.set(50.2);
        api.set(60);
      }),
    ).toBe(true);
    // An owner without a bindable, which nobody can see.
    expect(isHeard(vi.fn())).toBe(true);
  });

  it('tells the one around it, and ends with an error', () => {
    const { api } = mount();
    expect(isHeard(() => void isHeard(() => api.set(50.2)))).toBe(false);
    expect(isHeard(() => void isHeard(() => api.set(60)))).toBe(true);
    expect(() =>
      isHeard(() => {
        throw new Error('no');
      }),
    ).toThrow('no');
    expect(isHeard(() => api.set(50.2))).toBe(false);
  });
});
