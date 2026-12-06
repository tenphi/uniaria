/**
 * `@uniaria/vue/async-options` (issue #126): `useAsyncOptions`, options
 * loaded for what the user types, through `createAsyncOptions` from
 * `@uniaria/core/async-options`. Bind `state.value.items` and
 * `state.value.status === 'loading'` (as `isLoading`) to an Autocomplete
 * or a Combobox with `filter: false`, and call `setQuery` on `inputChange`.
 *
 * Adapted from UI SDK (https://github.com/vercel-labs/ui),
 * packages/vue/src/async-options.ts, at 0.1.0-beta.24.
 * Copyright Vercel, Inc. Licensed under the Apache License, Version 2.0:
 * https://www.apache.org/licenses/LICENSE-2.0
 */

import { createAsyncOptions } from '@uniaria/core/async-options';
import type {
  AsyncOptions,
  AsyncOptionsLoad,
  AsyncOptionsOptions,
  AsyncOptionsState,
} from '@uniaria/core/async-options';
import type { ShallowRef } from 'vue';
import {
  getCurrentInstance,
  getCurrentScope,
  onMounted,
  onScopeDispose,
  shallowRef,
} from 'vue';

/** What `useAsyncOptions` returns: the state as a shallow ref, and how to load. */
export interface UseAsyncOptionsResult<Item> {
  readonly state: Readonly<ShallowRef<AsyncOptionsState<Item>>>;
  readonly setQuery: AsyncOptions<Item>['setQuery'];
  readonly reload: AsyncOptions<Item>['reload'];
  readonly loadMore: AsyncOptions<Item>['loadMore'];
}

/**
 * Options loaded for what the user types, latest first. Call it in
 * `setup()`. An `isImmediate` load starts once mounted, never on the
 * server; the load is cancelled when the scope ends.
 */
export function useAsyncOptions<Item>(
  load: AsyncOptionsLoad<Item>,
  options?: AsyncOptionsOptions,
): UseAsyncOptionsResult<Item> {
  const helper = createAsyncOptions<Item>(load, {
    ...options,
    isImmediate: false,
  });
  const isImmediate = !!options?.isImmediate;
  const initial = helper.getState();
  // Until it starts, an immediate load reads as loading, so nothing says
  // "no match" first.
  const state = shallowRef<AsyncOptionsState<Item>>(
    isImmediate ? { ...initial, status: 'loading' } : initial,
  );
  const unsubscribe = helper.subscribe(() => {
    state.value = helper.getState();
  });
  const start = () => {
    if (isImmediate && helper.getState() === initial) helper.reload();
  };
  // A component that has mounted already won't mount again, and outside a
  // component nothing mounts: both start now, in the browser only.
  const instance = getCurrentInstance();
  if (instance && !instance.isMounted) onMounted(start);
  else if (typeof document !== 'undefined') start();
  if (getCurrentScope()) {
    onScopeDispose(() => {
      unsubscribe();
      helper.cancel();
    });
  }
  return {
    state,
    setQuery: helper.setQuery,
    reload: helper.reload,
    loadMore: helper.loadMore,
  };
}

export { createAsyncOptions };
export type {
  AsyncOptions,
  AsyncOptionsContext,
  AsyncOptionsLoad,
  AsyncOptionsOptions,
  AsyncOptionsResult,
  AsyncOptionsState,
  AsyncOptionsStatus,
} from '@uniaria/core/async-options';
