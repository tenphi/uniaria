/**
 * What mounting one more of a component costs. A page has thousands of
 * buttons, and a map each might need is 200 bytes and garbage collection on
 * all of them: Button once made twenty, nearly all empty, and took twice
 * React Aria's memory and time to mount (#457). Times and heap sizes vary
 * too much to test, so this counts the objects that made the difference.
 *
 * When a count goes up: create the map as something goes in it
 * (`(map ??= new Map())`), keep what every instance shares once per
 * definition, and share an observer per window. Raise a limit only for
 * something every instance uses.
 */

import { afterEach, expect, it, vi } from 'vitest';

import { createBinder } from '../dom';
import type { AnyDefinition } from '../runtime';
import { createInstance } from '../runtime';
import { definitions } from './definitions.fixture';

/** Maps, sets and observers each instance makes, for what pages have many of. */
const LIMITS: Readonly<Record<string, number>> = {
  button: 3,
  calendar: 19,
  checkbox: 4,
  disclosure: 4,
  field: 3,
  radio: 4,
  switch: 4,
  'text-field': 5,
  'toggle-button': 4,
  tooltip: 3,
};

const COUNTED = [
  'Map',
  'Set',
  'WeakMap',
  'WeakSet',
  'MutationObserver',
  'ResizeObserver',
  'IntersectionObserver',
] as const;

const stops: (() => void)[] = [];
afterEach(() => {
  vi.unstubAllGlobals();
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

function mount(definition: AnyDefinition): void {
  const root = document.createElement('div');
  document.body.append(root);
  const instance = createInstance(definition);
  const binder = createBinder(instance);
  binder.attach('root', root);
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
}

it.each(Object.entries(LIMITS))(
  'one more %s creates at most %i maps, sets and observers',
  (name, limit) => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const definition = definitions.find(([each]) => each === name)![1];
    // The first one makes what the page shares.
    mount(definition);

    const made: string[] = [];
    for (const type of COUNTED) {
      const Original = globalThis[type] as new (...args: never[]) => object;
      vi.stubGlobal(
        type,
        new Proxy(Original, {
          construct(target, args, self) {
            made.push(type);
            return Reflect.construct(target, args, self) as object;
          },
        }),
      );
    }
    mount(definition);
    vi.unstubAllGlobals();
    expect(made.length, made.join(', ')).toBeLessThanOrEqual(limit);
  },
);
