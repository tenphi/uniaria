/**
 * Which components a real screen reader checks (nightly, VoiceOver and
 * NVDA, `conformance.screen-reader.test.ts`): a component without a scenario
 * is checked by the virtual one alone, and nothing said so (#458).
 */

import { suites } from '@uniaria/conformance';
import type { Scenario, ScenarioGroup } from '@uniaria/testing';
import { expect, it } from 'vitest';

/**
 * Components without a scenario yet (#458). Remove one as it gets its
 * scenario; add none.
 */
const MISSING: readonly string[] = [
  'disclosure',
  'disclosure-group',
  'field',
  'fieldset',
  'form',
  'menu',
  'menu-list',
  'slider',
  'splitter',
  'tabs',
  'tag-field',
  'tag-group',
  'toolbar',
  'tree',
];

type Child = Scenario<never, never> | ScenarioGroup<never, never>;

const isForScreenReader = (child: Child): boolean =>
  child.kind === 'group'
    ? child.children.some(isForScreenReader)
    : child.needs.includes('screenReader');

it('every component has a scenario for a real screen reader', () => {
  const covered = new Set(
    suites
      .filter((suite) => suite.children.some(isForScreenReader))
      .map((suite) => suite.component),
  );
  const without = suites
    .map((suite) => suite.component)
    .filter((component) => !covered.has(component));
  expect(Array.from(new Set(without)).sort()).toEqual(MISSING);
});
