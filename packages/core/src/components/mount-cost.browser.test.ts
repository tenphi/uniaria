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
 *
 * And what a group's members cost together (#612). Every member follows its
 * group, so a change to the group's state as each one joins runs all of them
 * again: 300 radios took seconds. The group collects what joins, and tells
 * its members once, also of those checked in their markup (#633).
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createBinder } from '../dom';
import type { AnyDefinition, Instance } from '../runtime';
import { createInstance } from '../runtime';
import { checkbox } from './checkbox';
import { checkboxGroup } from './checkbox-group';
import { definitions } from './definitions.fixture';
import { radio } from './radio';
import { radioGroup } from './radio-group';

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
  vi.restoreAllMocks();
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

const MEMBERS = 60;
/** How often a member may run `connect()` on average as all of them join. */
const PER_MEMBER = 6;

const GROUPS: readonly (readonly [
  name: string,
  group: AnyDefinition,
  member: AnyDefinition,
  options: {
    readonly defaultValue?: unknown;
    readonly hasParent?: boolean;
    /** Every member is checked in its markup, so the group takes them all. */
    readonly isChecked?: boolean;
  },
])[] = [
  ['radios', radioGroup, radio, {}],
  ['radios with a value', radioGroup, radio, { defaultValue: '30' }],
  ['checkboxes', checkboxGroup, checkbox, {}],
  ['checkboxes with a parent', checkboxGroup, checkbox, { hasParent: true }],
  ['checked checkboxes', checkboxGroup, checkbox, { isChecked: true }],
];

describe.each(GROUPS)(
  '%s',
  (_name, group, member, { defaultValue, hasParent, isChecked = false }) => {
    /** Members start before their group in React and Vue, after it as elements. */
    it.each(['before', 'after'] as const)(
      `mounting ${MEMBERS} of them, started %s their group, and taking them away runs each a few times`,
      async (order) => {
        const connect = vi.spyOn(member, 'connect');
        const root = document.createElement('div');
        document.body.append(root);
        const owner = createInstance(group, { props: { defaultValue } });
        const parts = createBinder(owner);
        parts.attach('root', root);
        const start = (instance: Instance, binder: typeof parts) => {
          instance.start();
          binder.start();
          return () => {
            binder.stop();
            instance.stop();
          };
        };
        const join = (props: object) => {
          const input = document.createElement('input');
          input.type = member === radio ? 'radio' : 'checkbox';
          input.defaultChecked = isChecked;
          root.append(input);
          const instance = createInstance(member, { props });
          instance.link(owner);
          const binder = createBinder(instance);
          binder.attach('input', input);
          return start(instance, binder);
        };
        /** Runs `act`, and returns how often members ran `connect()`. */
        const count = async (act: () => void) => {
          connect.mockClear();
          act();
          await new Promise((resolve) => setTimeout(resolve));
          return connect.mock.calls.length;
        };

        const leaves: (() => void)[] = [];
        const mounting = await count(() => {
          if (order === 'after') stops.push(start(owner, parts));
          if (hasParent) leaves.push(join({ isParent: true }));
          for (let index = 0; index < MEMBERS; index++) {
            leaves.push(join({ value: String(index) }));
          }
          if (order === 'before') stops.push(start(owner, parts));
        });
        const oneMore = await count(() => leaves.push(join({ value: 'more' })));
        const leaving = await count(() => {
          for (const leave of leaves) leave();
        });
        expect(mounting).toBeLessThanOrEqual(MEMBERS * PER_MEMBER);
        expect(oneMore).toBeLessThanOrEqual(MEMBERS * PER_MEMBER);
        expect(leaving).toBeLessThanOrEqual(MEMBERS * PER_MEMBER);
      },
    );
  },
);
