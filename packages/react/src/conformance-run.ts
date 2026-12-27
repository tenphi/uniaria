/**
 * Runs one component's conformance suites against the React adapter, up to
 * the roadmap phase it has reached. Each
 * `conformance/<component>.browser.test.ts` calls it for its component and
 * passes only the definitions its scenarios render, so a change to one
 * component reaches its files alone (`vitest --changed`), and a file per
 * component is what CI's shards balance (`scripts/test-shards.mjs`).
 */

import type { AnyDefinition } from '@uniaria/core';
import { suites } from '@uniaria/conformance';
import type { ConformanceSuite } from '@uniaria/testing';
import type { RunExports } from '@uniaria/testing/browser';
import { runConformance } from '@uniaria/testing/browser';

import { reactAdapter, registerDefinitions } from './conformance-adapter';

/**
 * The roadmap phase every component has reached. The nightly run with real
 * screen readers goes up to it too (`conformance.screen-reader.test.ts`).
 */
export const REACHED = 50;

/**
 * Components ahead of `REACHED`, by name, while others are behind: new
 * scenarios take the next free phase, and the change that implements them
 * adds its component here. Raise `REACHED` and drop the entries once no
 * scenario below them is waiting. An object, so that a component a merge
 * leaves here twice is a type error: of two entries in a `Map` the later
 * one wins, and scenarios are skipped with nobody the wiser.
 */
const AHEAD: Readonly<Record<string, number>> = {
  autocomplete: 85,
  checkbox: 81,
  'color-area': 71,
  'color-channel-field': 76,
  'color-field': 73,
  'color-picker': 76,
  'color-slider': 77,
  'color-swatch-group': 74,
  combobox: 85,
  'command-list': 85,
  'command-palette': 58,
  'date-field': 80,
  'date-picker': 84,
  dialog: 86,
  drawer: 56,
  'file-field': 62,
  form: 68,
  menu: 87,
  meter: 57,
  'number-field': 81,
  popover: 85,
  'one-time-code-field': 69,
  progress: 57,
  rating: 60,
  select: 87,
  slider: 81,
  splitter: 78,
  'tag-field': 82,
  'text-field': 85,
  'time-field': 80,
};

/**
 * The phase the component a suite waits for has reached: its own, or the one
 * its `phaseOf` names.
 */
export const phaseOf = (
  suite: Pick<ConformanceSuite<unknown, unknown>, 'component' | 'phaseOf'>,
): number => AHEAD[suite.phaseOf ?? suite.component] ?? REACHED;

/**
 * Runs every suite of a definition's component, in roadmap order. `nested`
 * holds the definitions its scenarios nest or put around it, `exports` what
 * they create beside it.
 */
export function runComponent(
  definition: AnyDefinition,
  nested: readonly AnyDefinition[] = [],
  exports: RunExports = {},
): void {
  registerDefinitions([definition, ...nested]);
  const component = definition.name;
  const own = suites.filter((suite) => suite.component === component);
  if (own.length === 0) throw new Error(`No suite names "${component}".`);
  // A run per suite, so each registers its scenarios on its own.
  for (const suite of own) {
    runConformance(reactAdapter, [suite], { phase: phaseOf(suite), exports });
  }
}
