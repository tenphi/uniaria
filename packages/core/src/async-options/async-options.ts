/**
 * Options loaded for what the user typed, like a search on the server
 * (composition spec, Autocomplete's Async options; owner, 2026-12-06,
 * #126). It waits until typing pauses, aborts a load a newer one replaces,
 * so only the latest answer lands, and keeps the last items while the next
 * load runs. Framework-free: pass `items` and `status === 'loading'` to an
 * Autocomplete or a Combobox with `filter: false`, and `setQuery` the text
 * from `inputChange`.
 *
 * Adapted from UI SDK (https://github.com/vercel-labs/ui),
 * packages/core/src/foundation/lists/async-options.ts, at 0.1.0-beta.24.
 * Copyright Vercel, Inc. Licensed under the Apache License, Version 2.0:
 * https://www.apache.org/licenses/LICENSE-2.0
 */

/** Whether options are loading, loaded or failed. */
export type AsyncOptionsStatus = 'idle' | 'loading' | 'error';

/** What async options hold. A new object on every change. */
export interface AsyncOptionsState<Item> {
  /** The text the items are for, or are loading for. */
  readonly query: string;
  /** The loaded items. The previous ones stay while the next load runs. */
  readonly items: readonly Item[];
  /** Whether a load waits for typing to pause or runs, or the last failed. */
  readonly status: AsyncOptionsStatus;
  /** Why the last load failed. */
  readonly error: unknown;
  /**
   * Whether `loadMore()` has another page to load for the current text.
   * False from the moment the text changes until its first page loads, so
   * one list never mixes pages of two texts (#213).
   */
  readonly hasMore: boolean;
}

/** What `load` receives besides the text. */
export interface AsyncOptionsContext {
  /** Aborted when a newer load replaces this one. Pass it to `fetch`. */
  readonly signal: AbortSignal;
  /** Which page to load: 0 first, then 1, 2… from `loadMore()`. */
  readonly page: number;
}

/** What `load` returns: the items, or a page of them. */
export type AsyncOptionsResult<Item> =
  | readonly Item[]
  | { readonly items: readonly Item[]; readonly hasMore?: boolean };

/** Loads the items for a text. */
export type AsyncOptionsLoad<Item> = (
  query: string,
  context: AsyncOptionsContext,
) => Promise<AsyncOptionsResult<Item>>;

/** The options `createAsyncOptions` takes. */
export interface AsyncOptionsOptions {
  /** Milliseconds typing must pause before a load starts. 200 by default. */
  readonly debounce?: number;
  /** The text to load for at first. `''` by default. */
  readonly query?: string;
  /** Whether to load for the first text at once, before anyone types. */
  readonly isImmediate?: boolean;
  /**
   * How many characters the trimmed text needs before anything loads.
   * Shorter text clears the items and loads nothing. 0 by default.
   */
  readonly minLength?: number;
}

/** What `createAsyncOptions` returns. */
export interface AsyncOptions<Item> {
  /** The current items, text and status. */
  getState(): AsyncOptionsState<Item>;
  /** Runs `listener` after every change. Returns an unsubscribe. */
  subscribe(listener: () => void): () => void;
  /**
   * Loads for new text once typing pauses, replacing any load still
   * running. `undefined` is `''`, so it takes a Combobox's `onInputChange`
   * as it is. UI SDK's `composing` flag stays out: the pause already
   * covers text an input method is composing.
   */
  setQuery(text: string | undefined): void;
  /** Loads the current text again, now. */
  reload(): void;
  /** Loads the next page and appends it, when `load` said there is more. */
  loadMore(): void;
  /** Stops any waiting or running load. */
  cancel(): void;
}

const DEFAULT_DEBOUNCE = 200;

/**
 * Loads options for a text, latest first. `load` returns the items, or
 * `{ items, hasMore }` for pages.
 */
export function createAsyncOptions<Item>(
  load: AsyncOptionsLoad<Item>,
  {
    debounce = DEFAULT_DEBOUNCE,
    query = '',
    isImmediate = false,
    minLength = 0,
  }: AsyncOptionsOptions = {},
): AsyncOptions<Item> {
  let state: AsyncOptionsState<Item> = {
    query,
    items: [],
    status: 'idle',
    error: undefined,
    hasMore: false,
  };
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | undefined;
  let page = 0;

  const set = (patch: Partial<AsyncOptionsState<Item>>) => {
    state = { ...state, ...patch };
    for (const listener of [...listeners]) listener();
  };

  const stop = () => {
    clearTimeout(timer);
    timer = undefined;
    controller?.abort();
    controller = undefined;
  };

  const isTooShort = (text: string) => text.trim().length < minLength;

  const clear = (text: string) => {
    stop();
    set({
      query: text,
      items: [],
      status: 'idle',
      error: undefined,
      hasMore: false,
    });
  };

  const run = (next: number) => {
    if (isTooShort(state.query)) {
      clear(state.query);
      return;
    }
    controller?.abort();
    const current = new AbortController();
    controller = current;
    // A page that fails or stops leaves `loadMore()` asking for it again.
    page = next - 1;
    set({ status: 'loading', error: undefined });
    let loading: Promise<AsyncOptionsResult<Item>>;
    try {
      loading = load(state.query, { signal: current.signal, page: next });
    } catch (error) {
      loading = Promise.reject(error);
    }
    loading.then(
      (result) => {
        if (current.signal.aborted) return;
        controller = undefined;
        page = next;
        // The type rules it out, but a loader that resolves to nothing
        // shouldn't leave the list loading.
        const isList = Array.isArray(result);
        const items: readonly Item[] = isList
          ? (result as readonly Item[])
          : ((result as { items?: readonly Item[] } | undefined)?.items ?? []);
        const hasMore =
          !isList && !!(result as { hasMore?: boolean } | undefined)?.hasMore;
        set({
          items: next === 0 ? items : [...state.items, ...items],
          status: 'idle',
          hasMore,
        });
      },
      (error: unknown) => {
        if (current.signal.aborted) return;
        controller = undefined;
        set({ status: 'error', error });
      },
    );
  };

  if (isImmediate) run(0);

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setQuery(text) {
      const next = text ?? '';
      if (
        next === state.query &&
        (state.status === 'loading' || timer !== undefined)
      ) {
        return;
      }
      if (isTooShort(next)) {
        clear(next);
        return;
      }
      stop();
      // Loading from the first key press: while typing pauses, the last
      // items aren't an answer to the new text, so nothing says "no match".
      // Their pages are the old text's: a `cancel()` before the pause ends
      // mustn't let `loadMore()` append the new text's next page to them.
      set({
        query: next,
        status: 'loading',
        error: undefined,
        hasMore: next === state.query && state.hasMore,
      });
      timer = setTimeout(() => {
        timer = undefined;
        run(0);
      }, debounce);
    },
    reload() {
      stop();
      run(0);
    },
    loadMore() {
      if (state.status === 'loading' || !state.hasMore) return;
      run(page + 1);
    },
    cancel() {
      stop();
      if (state.status === 'loading') set({ status: 'idle' });
    },
  };
}
