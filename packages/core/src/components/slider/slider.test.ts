import { describe, expect, it } from 'vitest';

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

  it('commits nothing for a controlled value refused, or answered with another', () => {
    const { instance, commits, rerender } = start({ value: 50 });
    instance.batch(() => instance.api.setFromAgent(70));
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
    });
    const single = start({ defaultValue: 40 });
    expect(single.part('root').style).toEqual({
      '--slider-start': '0%',
      '--slider-end': '40%',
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
