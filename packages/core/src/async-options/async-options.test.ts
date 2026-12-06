import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createAsyncOptions } from './async-options';
import type { AsyncOptionsContext, AsyncOptionsResult } from './async-options';

interface Call {
  readonly query: string;
  readonly context: AsyncOptionsContext;
  resolve(result: AsyncOptionsResult<string>): void;
  reject(error: unknown): void;
}

/** A loader whose every call waits until the test settles it. */
function deferred() {
  const calls: Call[] = [];
  const load = (query: string, context: AsyncOptionsContext) =>
    new Promise<AsyncOptionsResult<string>>((resolve, reject) => {
      calls.push({ query, context, resolve, reject });
    });
  return { calls, load };
}

const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('createAsyncOptions', () => {
  it('starts idle with no items and loads nothing until asked', () => {
    const { calls, load } = deferred();
    const options = createAsyncOptions(load);
    expect(options.getState()).toEqual({
      query: '',
      items: [],
      status: 'idle',
      error: undefined,
      hasMore: false,
    });
    expect(calls).toHaveLength(0);
  });

  it('loads once typing pauses for the debounce, loading from the first call', async () => {
    const { calls, load } = deferred();
    const options = createAsyncOptions(load, { debounce: 100 });
    options.setQuery('a');
    expect(options.getState()).toMatchObject({ query: 'a', status: 'loading' });
    await vi.advanceTimersByTimeAsync(60);
    options.setQuery('ap');
    await vi.advanceTimersByTimeAsync(60);
    expect(calls).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(40);
    expect(calls.map((call) => call.query)).toEqual(['ap']);
    expect(calls[0]!.context.page).toBe(0);
    calls[0]!.resolve(['apple', 'apricot']);
    await flush();
    expect(options.getState()).toMatchObject({
      query: 'ap',
      items: ['apple', 'apricot'],
      status: 'idle',
      hasMore: false,
    });
  });

  it('aborts a load a newer one replaces and drops its answer, keeping the last items meanwhile', async () => {
    const { calls, load } = deferred();
    const options = createAsyncOptions(load, { debounce: 0 });
    options.setQuery('a');
    await flush();
    calls[0]!.resolve(['apple']);
    await flush();
    options.setQuery('b');
    await flush();
    options.setQuery('c');
    await flush();
    expect(calls[1]!.context.signal.aborted).toBe(true);
    expect(options.getState()).toMatchObject({
      items: ['apple'],
      status: 'loading',
    });
    calls[1]!.resolve(['banana']);
    await flush();
    expect(options.getState().items).toEqual(['apple']);
    calls[2]!.resolve(['cherry']);
    await flush();
    expect(options.getState()).toMatchObject({
      query: 'c',
      items: ['cherry'],
      status: 'idle',
    });
  });

  it('reports a failure with its error, and drops one from an aborted load', async () => {
    const { calls, load } = deferred();
    const options = createAsyncOptions(load, { debounce: 0 });
    options.setQuery('a');
    await flush();
    options.setQuery('b');
    await flush();
    calls[0]!.reject(new Error('stale'));
    await flush();
    expect(options.getState().status).toBe('loading');
    const error = new Error('offline');
    calls[1]!.reject(error);
    await flush();
    expect(options.getState()).toMatchObject({ status: 'error', error });
  });

  it('turns a loader that throws at once into a failure', async () => {
    const error = new Error('bad');
    const options = createAsyncOptions<string>(
      () => {
        throw error;
      },
      { debounce: 0 },
    );
    options.setQuery('a');
    await flush();
    expect(options.getState()).toMatchObject({ status: 'error', error });
  });

  it('clears the items and loads nothing for text shorter than minLength', async () => {
    const { calls, load } = deferred();
    const options = createAsyncOptions(load, { debounce: 0, minLength: 2 });
    options.setQuery('ap');
    await flush();
    calls[0]!.resolve(['apple']);
    await flush();
    options.setQuery(' a ');
    await flush();
    expect(calls).toHaveLength(1);
    expect(options.getState()).toMatchObject({
      query: ' a ',
      items: [],
      status: 'idle',
    });
  });

  it('ignores the same text while it loads or waits, and reads undefined as empty', async () => {
    const { calls, load } = deferred();
    const options = createAsyncOptions(load, { debounce: 50 });
    options.setQuery('a');
    options.setQuery('a');
    await vi.advanceTimersByTimeAsync(50);
    options.setQuery('a');
    expect(calls).toHaveLength(1);
    options.setQuery(undefined);
    expect(options.getState().query).toBe('');
  });

  it('loads more pages and appends them while the last answer had more', async () => {
    const { calls, load } = deferred();
    const options = createAsyncOptions(load, { debounce: 0 });
    options.setQuery('a');
    await flush();
    calls[0]!.resolve({ items: ['apple'], hasMore: true });
    await flush();
    expect(options.getState().hasMore).toBe(true);
    options.loadMore();
    options.loadMore();
    expect(calls).toHaveLength(2);
    expect(calls[1]!.context.page).toBe(1);
    calls[1]!.reject(new Error('flaky'));
    await flush();
    options.loadMore();
    expect(calls[2]!.context.page).toBe(1);
    calls[2]!.resolve({ items: ['apricot'] });
    await flush();
    expect(options.getState()).toMatchObject({
      items: ['apple', 'apricot'],
      hasMore: false,
      status: 'idle',
    });
    options.loadMore();
    expect(calls).toHaveLength(3);
  });

  it("never appends a new text's page to the last text's items (#213)", async () => {
    const { calls, load } = deferred();
    const options = createAsyncOptions(load, {
      query: 'red',
      isImmediate: true,
      debounce: 60_000,
    });
    calls[0]!.resolve({ items: ['red-0'], hasMore: true });
    await flush();
    options.setQuery('blue');
    // The red rows stay while blue waits, but their pages aren't blue's.
    expect(options.getState()).toMatchObject({
      items: ['red-0'],
      hasMore: false,
    });
    options.cancel();
    options.loadMore();
    expect(calls.map(({ query, context }) => [query, context.page])).toEqual([
      ['red', 0],
    ]);
    // Blue pages once its first page loaded.
    options.reload();
    calls[1]!.resolve({ items: ['blue-0'], hasMore: true });
    await flush();
    options.loadMore();
    expect(calls[2]).toMatchObject({ query: 'blue', context: { page: 1 } });
    calls[2]!.resolve({ items: ['blue-1'] });
    await flush();
    expect(options.getState().items).toEqual(['blue-0', 'blue-1']);
  });

  it('stops a running page for new text, and pages none of the old items after cancel', async () => {
    const { calls, load } = deferred();
    const options = createAsyncOptions(load, { debounce: 0 });
    options.setQuery('red');
    await flush();
    calls[0]!.resolve({ items: ['red-0'], hasMore: true });
    await flush();
    options.loadMore();
    options.setQuery('blue');
    expect(calls[1]!.context.signal.aborted).toBe(true);
    options.cancel();
    options.loadMore();
    expect(calls).toHaveLength(2);
  });

  it('loads at once with isImmediate, again on reload, and stops on cancel', async () => {
    const { calls, load } = deferred();
    const options = createAsyncOptions(load, {
      query: 'fr',
      isImmediate: true,
    });
    expect(calls.map((call) => call.query)).toEqual(['fr']);
    expect(options.getState().status).toBe('loading');
    options.reload();
    expect(calls[0]!.context.signal.aborted).toBe(true);
    expect(calls).toHaveLength(2);
    options.cancel();
    expect(calls[1]!.context.signal.aborted).toBe(true);
    expect(options.getState().status).toBe('idle');
    options.setQuery('fru');
    options.cancel();
    await vi.advanceTimersByTimeAsync(500);
    expect(calls).toHaveLength(2);
  });

  it('notifies subscribers with a new state object on every change, until they unsubscribe', async () => {
    const { calls, load } = deferred();
    const options = createAsyncOptions(load, { debounce: 0 });
    const seen: unknown[] = [];
    const unsubscribe = options.subscribe(() => seen.push(options.getState()));
    options.setQuery('a');
    await flush();
    calls[0]!.resolve(['apple']);
    await flush();
    expect(seen).toHaveLength(3);
    expect(new Set(seen).size).toBe(3);
    unsubscribe();
    options.setQuery('b');
    expect(seen).toHaveLength(3);
  });
});
