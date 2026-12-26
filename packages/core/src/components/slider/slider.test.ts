import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ChangeDetails } from '../../runtime';
import { createInstance } from '../../runtime';
import { slider } from './slider';

type Part = 'input' | 'endInput' | 'output' | 'root' | 'thumb' | 'endThumb';

/** A started slider that records its changes and commits. */
function start(props: Record<string, unknown> = {}) {
  const changes: { value: unknown; reason: string; source?: string }[] = [];
  const commits: unknown[] = [];
  const commitReasons: string[] = [];
  const callbacks = {
    onValueChange: (value: unknown, change: ChangeDetails) =>
      changes.push({ value, reason: change.reason, source: change.source }),
    onValueCommit: (value: unknown, change: ChangeDetails) => {
      commits.push(value);
      commitReasons.push(change.reason);
    },
  };
  const instance = createInstance(slider, {
    props: { ...callbacks, ...props } as never,
  });
  /** Renders new props as a consumer does, keeping the callbacks. */
  const rerender = (next: Record<string, unknown>) => {
    instance.setProps({ ...callbacks, ...next } as never);
    instance.sync();
  };
  instance.start();
  const part = (name: Part) =>
    (instance.connect() as unknown as Record<Part, PartLike>)[name];
  /** Calls a part's handler as the binder does, in a batch. */
  const fire = (name: Part, type: string, event: object) =>
    instance.batch(() => part(name).on?.[type]?.(event as never));
  return { instance, changes, commits, commitReasons, part, fire, rerender };
}

interface PartLike {
  readonly attrs: Record<string, string | undefined>;
  readonly style?: Record<string, string | undefined>;
  readonly properties?: Record<string, unknown>;
  readonly on?: Record<string, ((event: never) => void) | undefined>;
}

/** A key event as the input's handlers read it. */
function key(name: string, init: { shiftKey?: boolean } = {}) {
  const event = {
    key: name,
    shiftKey: init.shiftKey ?? false,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    defaultPrevented: false,
    preventDefault() {
      event.defaultPrevented = true;
    },
  };
  return event;
}

describe('the value', () => {
  it('starts at the minimum, on the step, and comes out in its shape', () => {
    expect(start().instance.getState().value).toBe(0);
    expect(
      start({ defaultValue: 52.4, step: 5 }).instance.getState().value,
    ).toBe(50);
    expect(start({ defaultValue: [80, 20] }).instance.getState().value).toEqual(
      [20, 80],
    );
  });

  it('keeps the same pair while the numbers are the same', () => {
    const { instance } = start({ value: [20, 80] });
    const first = instance.getState().value;
    instance.setProps({ value: [20, 80] } as never);
    instance.sync();
    expect(instance.getState().value).toBe(first);
  });
});

describe('the keys', () => {
  it('step with the reason step, and commit once the key comes up', () => {
    const { fire, changes, commits, commitReasons, instance } = start({
      defaultValue: 50,
    });
    const press = key('ArrowRight');
    fire('input', 'keydown', press);
    expect(press.defaultPrevented).toBe(true);
    expect(changes).toMatchObject([{ value: 51, reason: 'step' }]);
    expect(commits).toEqual([]);
    expect(instance.getState().isDragging).toBe(true);
    fire('input', 'keyup', {});
    expect(commits).toEqual([51]);
    // The commit carries its change's details, as the change does.
    expect(commitReasons).toEqual(['step']);
    expect(instance.getState().isDragging).toBe(false);
  });

  it('commit once for a held key, and once more when focus leaves', () => {
    const { fire, changes, commits } = start({ defaultValue: 50 });
    for (let repeat = 0; repeat < 3; repeat++) {
      fire('input', 'keydown', key('ArrowUp'));
    }
    expect(changes.map(({ value }) => value)).toEqual([51, 52, 53]);
    fire('input', 'focusout', {});
    fire('input', 'keyup', {});
    expect(commits).toEqual([53]);
  });

  it('move only their own thumb, between its bounds', () => {
    const { fire, changes, commits } = start({
      defaultValue: [20, 80],
      minStepsBetweenThumbs: 10,
    });
    fire('endInput', 'keydown', key('Home'));
    fire('endInput', 'keyup', {});
    expect(changes.map(({ value }) => value)).toEqual([[20, 30]]);
    expect(commits).toEqual([[20, 30]]);
  });

  it('step by a step written with an exponent', () => {
    const { fire, changes } = start({ maxValue: 0.000001, step: 1e-7 });
    fire('input', 'keydown', key('ArrowUp'));
    fire('input', 'keydown', key('ArrowUp'));
    fire('input', 'keydown', key('PageUp'));
    expect(changes.map(({ value }) => value)).toEqual([1e-7, 2e-7, 3e-7]);
  });

  it('read-only: are prevented, and move nothing', () => {
    const { fire, changes, commits } = start({
      defaultValue: 50,
      isReadOnly: true,
    });
    const press = key('PageUp');
    fire('input', 'keydown', press);
    fire('input', 'keyup', {});
    expect(press.defaultPrevented).toBe(true);
    expect(changes).toEqual([]);
    expect(commits).toEqual([]);
  });

  it('leave other keys and modified keys to the page', () => {
    const { fire, changes } = start({ defaultValue: 50 });
    const tab = key('Tab');
    fire('input', 'keydown', tab);
    const copy = { ...key('ArrowUp'), ctrlKey: true };
    fire('input', 'keydown', copy);
    expect(tab.defaultPrevented).toBe(false);
    expect(copy.defaultPrevented).toBe(false);
    expect(changes).toEqual([]);
  });

  it('only request a controlled value', () => {
    const { fire, changes, commits, instance } = start({ value: 50 });
    fire('input', 'keydown', key('ArrowUp'));
    fire('input', 'keyup', {});
    expect(changes.map(({ value }) => value)).toEqual([51]);
    expect(instance.getState().value).toBe(50);
    // Nothing moved, so nothing commits.
    expect(commits).toEqual([]);
  });
});

describe('the agent', () => {
  it('sets the value with the reason action, and commits it', () => {
    const { instance, changes, commits, commitReasons } = start({
      defaultValue: 50,
      step: 5,
    });
    const isSet = instance.batch(() => instance.api.setFromAgent(72));
    expect(isSet).toBe(true);
    // The bridge adds the source `agent` around the action.
    expect(changes).toMatchObject([{ value: 70, reason: 'action' }]);
    expect(commits).toEqual([70]);
    expect(commitReasons).toEqual(['action']);
  });

  it('commits a controlled value once the consumer passes it back', () => {
    const { instance, changes, commits, commitReasons, rerender } = start({
      value: 50,
    });
    instance.batch(() => instance.api.setFromAgent(70));
    expect(changes.map(({ value }) => value)).toEqual([70]);
    expect(commits).toEqual([]);
    rerender({ value: 70 });
    expect(commits).toEqual([70]);
    expect(commitReasons).toEqual(['action']);
  });

  it('commits the value that a consumer with a limit sets at once', () => {
    const { instance, commits, commitReasons, rerender } = start({ value: 50 });
    instance.batch(() => instance.api.setFromAgent(70));
    rerender({ value: 60 });
    rerender({ value: 70 });
    expect(commits).toEqual([60]);
    expect(commitReasons).toEqual(['action']);
  });

  it('commits nothing for a controlled value refused, and set later', async () => {
    const { instance, commits, rerender } = start({ value: 50 });
    instance.batch(() => instance.api.setFromAgent(70));
    rerender({ value: 50 });
    await new Promise((resolve) => setTimeout(resolve, 150));
    rerender({ value: 60 });
    rerender({ value: 70 });
    expect(commits).toEqual([]);
  });

  it("refuses a number for a range's pair", () => {
    const { instance, changes } = start({ defaultValue: [20, 80] });
    expect(instance.batch(() => instance.api.setFromAgent(40))).toBe(false);
    expect(changes).toEqual([]);
  });
});

describe('the parts', () => {
  it('give each range thumb its own bounds, name and value text', () => {
    const { part } = start({
      defaultValue: [20, 80],
      formatOptions: { style: 'currency', currency: 'USD' },
      startThumbLabel: 'From',
    });
    expect(part('input').attrs).toMatchObject({
      type: 'range',
      min: '0',
      max: '80',
      step: '1',
      'aria-label': 'From',
      'aria-valuetext': '$20.00',
    });
    expect(part('endInput').attrs).toMatchObject({
      min: '20',
      max: '100',
      'aria-label': 'Maximum',
      'aria-valuetext': '$80.00',
    });
    expect(part('endInput').properties).toEqual({ value: '80' });
    expect(part('output').properties).toEqual({
      textContent: '$20.00 – $80.00',
    });
  });

  it('place the thumbs and the fill with CSS variables', () => {
    const { part } = start({ defaultValue: [25, 75], maxValue: 200 });
    expect(part('thumb').style).toEqual({ '--slider-position': '12.5%' });
    expect(part('endThumb').style).toEqual({ '--slider-position': '37.5%' });
    expect(part('root').style).toEqual({
      '--slider-start': '12.5%',
      '--slider-end': '37.5%',
      '--slider-position-0': '12.5%',
      '--slider-position-1': '37.5%',
    });
    const single = start({ defaultValue: 40 });
    expect(single.part('root').style).toEqual({
      '--slider-start': '0%',
      '--slider-end': '40%',
      '--slider-position-0': '40%',
    });
  });

  it('keep compact notation’s rounding, unless the step needs more decimals', () => {
    const compact = { notation: 'compact' } as const;
    const { part } = start({
      defaultValue: 1_500_000,
      maxValue: 10_000_000,
      step: 100_000,
      formatOptions: compact,
    });
    expect(part('input').attrs['aria-valuetext']).toBe('1.5M');
    expect(part('output').properties).toEqual({ textContent: '1.5M' });
    const halves = start({
      defaultValue: 12.5,
      step: 0.5,
      formatOptions: compact,
    });
    expect(halves.part('input').attrs['aria-valuetext']).toBe('12.5');
  });

  it('read equal range ends as a range, not as an approximation', () => {
    const { part } = start({ defaultValue: [40, 40] });
    expect(part('output').properties).toEqual({ textContent: '40 – 40' });
  });

  it('mark read-only on the input, which a native range ignores', () => {
    const { part } = start({ isReadOnly: true });
    expect(part('input').attrs['aria-readonly']).toBe('true');
    expect(part('input').attrs['data-readonly']).toBe('');
    expect(part('root').attrs.role).toBe('group');
  });
});

describe('any number of thumbs', () => {
  // Three thumbs without names warn in development.
  let warnings: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warnings = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => warnings.mockRestore());

  /** An indexed part's props, as the binder reads them. */
  const item = (
    instance: ReturnType<typeof start>['instance'],
    name: 'indexedThumb' | 'indexedInput',
    index: number,
  ) => instance.connectItem(name, String(index)) as unknown as PartLike;
  /** Calls an indexed input's handler in a batch. */
  const fireItem = (
    instance: ReturnType<typeof start>['instance'],
    index: number,
    type: string,
    event: object,
  ) =>
    instance.batch(() =>
      item(instance, 'indexedInput', index).on?.[type]?.(event as never),
    );

  it('sorts the values and keeps each pair of neighbours the gap apart', () => {
    const { instance } = start({
      defaultValue: [80, 20, 50, 52],
      minStepsBetweenThumbs: 5,
    });
    expect(instance.getState().value).toEqual([20, 50, 55, 80]);
    // At the top there is no room above, so the thumbs below give way.
    const top = start({
      defaultValue: [100, 99, 98],
      minStepsBetweenThumbs: 5,
    });
    expect(top.instance.getState().value).toEqual([90, 95, 100]);
  });

  it('reads an array of one as one thumb, still reported as an array', () => {
    expect(start({ defaultValue: [30] }).instance.getState().value).toEqual([
      30,
    ]);
    expect(
      start({
        defaultValue: [],
        minValue: 10,
        maxValue: 20,
      }).instance.getState().value,
    ).toEqual([10]);
  });

  it('bound each indexed thumb by its neighbours and the gap', () => {
    const { instance } = start({
      defaultValue: [20, 50, 80],
      minStepsBetweenThumbs: 5,
    });
    const bounds = [0, 1, 2].map((index) => {
      const { attrs } = item(instance, 'indexedInput', index);
      return [attrs.min, attrs.max];
    });
    expect(bounds).toEqual([
      ['0', '45'],
      ['25', '75'],
      ['55', '100'],
    ]);
  });

  it('give the indexed inputs the named inputs’ ids, then their own', () => {
    const { instance } = start({ defaultValue: [20, 50, 80] });
    const ids = [0, 1, 2].map(
      (index) => item(instance, 'indexedInput', index).attrs.id,
    );
    expect(ids[0]).toBe(instance.connect().input.attrs.id);
    expect(ids[1]).toBe(instance.connect().endInput.attrs.id);
    expect(new Set(ids).size).toBe(3);
    expect(instance.connect().output.attrs.for).toBe(ids.join(' '));
  });

  it('leave a key without a value, or no index, alone', () => {
    const { instance } = start({ defaultValue: [20, 50, 80] });
    expect(item(instance, 'indexedInput', 3).attrs).toEqual({
      'data-element': 'IndexedInput',
    });
    expect(
      (instance.connectItem('indexedThumb', 'x') as unknown as PartLike).style,
    ).toBeUndefined();
  });

  it('place every thumb, and the fill from the first to the last', () => {
    const { instance, part } = start({
      defaultValue: [20, 50, 80],
      maxValue: 200,
    });
    expect(item(instance, 'indexedThumb', 1).style).toEqual({
      '--slider-position': '25%',
    });
    expect(part('root').style).toEqual({
      '--slider-start': '10%',
      '--slider-end': '40%',
      '--slider-position-0': '10%',
      '--slider-position-1': '25%',
      '--slider-position-2': '40%',
    });
  });

  it('join three values and more in the output', () => {
    const { part } = start({
      defaultValue: [20, 50, 80],
      formatOptions: { style: 'currency', currency: 'USD' },
    });
    expect(part('output').properties).toEqual({
      textContent: '$20.00 – $50.00 – $80.00',
    });
  });

  it('name each thumb from thumbLabels, then the label', () => {
    const { instance } = start({
      defaultValue: [20, 50, 80],
      thumbLabels: ['Low', 'Medium', 'High'],
      labelledBy: 'heading',
    });
    const input = item(instance, 'indexedInput', 2).attrs;
    expect(input['aria-label']).toBe('High');
    expect(input['aria-labelledby']).toBe(`${input.id} heading`);
    const unnamed = start({
      defaultValue: [20, 50, 80],
      labelledBy: 'heading',
    });
    const middle = item(unnamed.instance, 'indexedInput', 1).attrs;
    expect(middle['aria-label']).toBeUndefined();
    expect(middle['aria-labelledby']).toBe('heading');
  });

  it('warn once when three thumbs or more lack a name', () => {
    start({ defaultValue: [20, 50, 80] });
    expect(warnings).toHaveBeenCalledTimes(1);
    expect(String(warnings.mock.calls[0]?.[0])).toMatch(/slider.*thumbLabels/);
    warnings.mockClear();
    start({ defaultValue: [20, 50, 80], thumbLabels: ['Low', 'Mid', 'High'] });
    start({ defaultValue: [20, 80] });
    expect(warnings).not.toHaveBeenCalled();
  });

  it('name a pair from thumbLabels before its start and end labels', () => {
    const { part } = start({
      defaultValue: [20, 80],
      startThumbLabel: 'From',
      thumbLabels: ['Start'],
    });
    expect(part('input').attrs['aria-label']).toBe('Start');
    expect(part('endInput').attrs['aria-label']).toBe('Maximum');
    const single = start({ defaultValue: 40, thumbLabels: ['Master'] });
    expect(single.part('input').attrs['aria-label']).toBe('Master');
  });

  it('read thumbLabels only as a list, never a string', () => {
    const { part } = start({
      defaultValue: [20, 80],
      thumbLabels: 'Low' as never,
    });
    expect(part('input').attrs['aria-label']).toBe('Minimum');
    expect(part('endInput').attrs['aria-label']).toBe('Maximum');
  });

  it('move only the keyed thumb, between its neighbours', () => {
    const { instance, changes, commits } = start({
      defaultValue: [20, 50, 80],
    });
    fireItem(instance, 1, 'keydown', key('ArrowRight'));
    fireItem(instance, 1, 'keydown', key('End'));
    fireItem(instance, 1, 'keyup', key('End'));
    expect(changes.map((change) => change.value)).toEqual([
      [20, 51, 80],
      [20, 80, 80],
    ]);
    expect(commits).toEqual([[20, 80, 80]]);
  });

  it('set three values from the agent, and refuse another count', () => {
    const { instance, changes } = start({ defaultValue: [20, 50, 80] });
    expect(instance.batch(() => instance.api.setFromAgent([10, 60, 90]))).toBe(
      true,
    );
    expect(changes.map((change) => change.value)).toEqual([[10, 60, 90]]);
    expect(instance.batch(() => instance.api.setFromAgent([10, 60]))).toBe(
      false,
    );
  });
});
