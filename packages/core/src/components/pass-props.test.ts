/**
 * Passing props to a composed definition (`passProps()`), and the gate on
 * what reading them costs: a composition that computes every prop to read
 * one multiplies with each level around it.
 */

import { describe, expect, it } from 'vitest';
import { createInstance } from '../runtime';
import { definitions, folderCount } from './definitions.fixture';
import { passProps } from './pass-props';

describe('passProps', () => {
  it('computes only the prop that is read, afresh each time', () => {
    const calls: string[] = [];
    let step = 1;
    const read = passProps(
      {
        step: () => {
          calls.push('step');
          return step;
        },
        label: () => {
          calls.push('label');
          return 'Amount';
        },
      },
      ['step', 'label'],
      {
        get value() {
          calls.push('value');
          return step * 10;
        },
      },
    );
    expect(read().step).toBe(1);
    step = 2;
    expect(read().step).toBe(2);
    expect(read().value).toBe(20);
    expect(calls).toEqual(['step', 'step', 'value']);
  });
});

/**
 * How many times one `connect()` and one `getState()` may read the props a
 * consumer passed. Combobox, the deepest composition, reads about 1,000;
 * before `passProps()` it read 448,000, 43 ms for each change of state.
 * Going over means a composed definition's props are computed all at once
 * somewhere: pass them with `passProps()` instead of raising this.
 */
const MAX_PROP_READS = 2500;

describe('prop reads', () => {
  it('covers every component', () => {
    expect(definitions.length).toBeGreaterThanOrEqual(folderCount);
  });

  it.each(definitions)(
    '%s reads its props a bounded number of times',
    (_name, definition) => {
      let reads = 0;
      const items = Array.from({ length: 10 }, (_, index) => ({
        key: `item-${index}`,
        label: `Item ${index}`,
      }));
      const props = new Proxy<Record<string, unknown>>(
        {
          items,
          getKey: (item: { key: string }) => item.key,
          getTextValue: (item: { label: string }) => item.label,
        },
        {
          get(target, key) {
            reads++;
            return Reflect.get(target, key);
          },
        },
      );
      const instance = createInstance(definition, {
        props: props as never,
        id: 'test',
      });
      reads = 0;
      instance.connect();
      instance.getState();
      expect(reads).toBeLessThan(MAX_PROP_READS);
    },
  );
});
