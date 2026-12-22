/**
 * Every component's definition, found in its folder's entry, so a test that
 * holds for all of them covers a new one by itself.
 */

import type { AnyDefinition } from '../runtime';

declare global {
  interface ImportMeta {
    /** Vite's, which Vitest runs the tests with. */
    glob(
      pattern: string,
      options: { readonly eager: true },
    ): Record<string, Record<string, unknown>>;
  }
}

const isDefinition = (value: unknown): value is AnyDefinition =>
  typeof value === 'object' &&
  value !== null &&
  'schema' in value &&
  'connect' in value;

const modules = import.meta.glob('./*/index.ts', { eager: true });

/** The component folders, one definition each at least. */
export const folderCount = Object.keys(modules).length;

export const definitions: readonly (readonly [string, AnyDefinition])[] =
  Object.values(modules)
    .flatMap((module) => Object.values(module))
    .filter(isDefinition)
    .map((definition) => [definition.name, definition]);
