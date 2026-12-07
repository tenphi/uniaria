import { afterEach, describe, expect, it } from 'vitest';

import { defineBehavior } from './define';
import { createInstance } from './instance';
import { observeChanges } from './observe';
import type { ObservedChange } from './observe';
import { bindable, event } from './schema';

/** A slider-like value that changes in steps and commits at the end. */
const meter = defineBehavior({
  name: 'meter',
  parts: ['root'],
  props: { value: bindable(0) },
  events: {
    valueCommit: event<number>({ hasDetails: true }),
    // No details: the runtime doesn't report it as a commit.
    valueDone: event<number>(),
  },
  setup(ctx) {
    return {
      step: (value: number) =>
        ctx.props.value.set(value, { reason: 'drag', source: 'mouse' }),
      commit: () =>
        ctx.emit('valueCommit', ctx.props.value.get(), {
          reason: 'drag',
          source: 'mouse',
        }),
      done: () => ctx.emit('valueDone', ctx.props.value.get()),
    };
  },
  expose: ({ props }) => ({ value: props.value.get() }),
  connect: () => ({ root: { attrs: {} } }),
});

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
});

const observe = () => {
  const changes: ObservedChange[] = [];
  stops.push(observeChanges((change) => changes.push(change)));
  return changes;
};

describe('observeChanges', () => {
  it('reports each change, then a <key>Commit event as the commit of key', () => {
    const changes = observe();
    const instance = createInstance(meter, { props: {} });
    instance.api.step(10);
    instance.api.step(20);
    instance.api.commit();
    expect(changes).toMatchObject([
      { key: 'value', previous: 0, value: 10 },
      { key: 'value', previous: 10, value: 20 },
      {
        instance,
        key: 'value',
        previous: 20,
        value: 20,
        isCommit: true,
        details: { reason: 'drag', source: 'mouse' },
      },
    ]);
    expect(changes[0]!.isCommit).toBeUndefined();
  });

  it('reports a commit with no callback for it, and not an event without details', () => {
    const changes = observe();
    const instance = createInstance(meter, { props: {} });
    instance.api.done();
    instance.api.commit();
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ isCommit: true });
  });

  it('still calls the commit callback with its details', () => {
    const commits: unknown[] = [];
    const instance = createInstance(meter, {
      props: {
        onValueCommit: (value: number, details: unknown) =>
          commits.push(value, details),
      },
    });
    instance.api.step(5);
    instance.api.commit();
    expect(commits).toMatchObject([5, { reason: 'drag', source: 'mouse' }]);
  });
});
