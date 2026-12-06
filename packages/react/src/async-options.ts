/**
 * `@uniaria/react/async-options` (issue #126): `useAsyncOptions`, options
 * loaded for what the user types, through `createAsyncOptions` from
 * `@uniaria/core/async-options`. Pass `items` and `status === 'loading'`
 * (as `isLoading`) to an Autocomplete or a Combobox with `filter: false`,
 * and `setQuery` as `onInputChange`.
 *
 * The component re-renders on each change of the state, which holds the
 * items it renders: the one hook that reads a store's whole state, since
 * that state is data, not a component's internal state (React adapter's
 * AGENTS.md).
 *
 * Adapted from UI SDK (https://github.com/vercel-labs/ui),
 * packages/react/src/async-options.ts, at 0.1.0-beta.24.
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
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

const useIsomorphicLayoutEffect =
  typeof document === 'undefined' ? useEffect : useLayoutEffect;

/** What `useAsyncOptions` returns: the state, and how to load. */
export interface UseAsyncOptionsResult<Item> extends AsyncOptionsState<Item> {
  readonly setQuery: AsyncOptions<Item>['setQuery'];
  readonly reload: AsyncOptions<Item>['reload'];
  readonly loadMore: AsyncOptions<Item>['loadMore'];
}

/**
 * Options loaded for what the user types, latest first. It always calls
 * the latest `load`, starts an `isImmediate` load only once mounted (never
 * while rendering or on the server), and cancels on unmount.
 */
export function useAsyncOptions<Item>(
  load: AsyncOptionsLoad<Item>,
  options?: AsyncOptionsOptions,
): UseAsyncOptionsResult<Item> {
  const latest = useRef(load);
  useIsomorphicLayoutEffect(() => {
    latest.current = load;
  });
  // Nothing loads while rendering, which React may repeat or throw away,
  // or on the server: an immediate load starts once mounted.
  const [{ helper, isImmediate, initial }] = useState(() => {
    const created = createAsyncOptions<Item>(
      (query, context) => latest.current(query, context),
      { ...options, isImmediate: false },
    );
    return {
      helper: created,
      isImmediate: !!options?.isImmediate,
      initial: created.getState(),
    };
  });
  // Cancels on unmount only: StrictMode unmounts and mounts again at once,
  // which keeps the first load.
  const isMounted = useRef(false);
  useEffect(() => {
    isMounted.current = true;
    const { status, items } = helper.getState();
    if (isImmediate && status === 'idle' && items.length === 0) {
      helper.reload();
    }
    return () => {
      isMounted.current = false;
      queueMicrotask(() => {
        if (!isMounted.current) helper.cancel();
      });
    };
  }, [helper, isImmediate]);
  const state = useSyncExternalStore(
    helper.subscribe,
    helper.getState,
    helper.getState,
  );
  return {
    ...state,
    // Until it starts, an immediate load reads as loading, so nothing says
    // "no match" first.
    ...(isImmediate && state === initial ? { status: 'loading' as const } : {}),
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
