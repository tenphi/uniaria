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
 * scenario below them is waiting.
 */
const AHEAD: ReadonlyMap<string, number> = new Map([
  ['drawer', 56],
  ['form', 58],
  ['meter', 57],
  ['one-time-code-field', 58],
  ['progress', 57],
  ['form', 52],
  ['splitter', 65],
  ['tag-field', 59],
  ['combobox', 59],
  ['command-palette', 58],
]);

/** The phase a component has reached, by its name. */
export const phaseOf = (component: string): number =>
  AHEAD.get(component) ?? REACHED;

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
  const phase = phaseOf(component);
  const own = suites.filter((suite) => suite.component === component);
  if (own.length === 0) throw new Error(`No suite names "${component}".`);
  // A run per suite, so each registers its scenarios on its own.
  for (const suite of own) {
    runConformance(reactAdapter, [suite], { phase, exports });
  }
}
