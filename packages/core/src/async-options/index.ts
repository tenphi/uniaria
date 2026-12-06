/**
 * `@uniaria/core/async-options` (issue #126): options loaded for what the
 * user types, for an Autocomplete or a Combobox that filters on the server.
 * Framework-free; `@uniaria/react/async-options` and
 * `@uniaria/vue/async-options` wrap it in a hook and a composable.
 */

export { createAsyncOptions } from './async-options';
export type {
  AsyncOptions,
  AsyncOptionsContext,
  AsyncOptionsLoad,
  AsyncOptionsOptions,
  AsyncOptionsResult,
  AsyncOptionsState,
  AsyncOptionsStatus,
} from './async-options';
