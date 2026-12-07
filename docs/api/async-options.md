---
title: Async options
description: '@uniaria/core/async-options: options loaded for what the user types, for an Autocomplete or a Combobox that filters on the server.'
---

`@uniaria/core/async-options` loads the options of an
[Autocomplete](../components/autocomplete.mdx) or a
[Combobox](../components/combobox.mdx) from a server, for the text the user
types. It waits until typing pauses, aborts a load a newer one replaces, so
only the latest answer lands, and keeps the last items while the next load
runs. It is framework-free; React and Vue get a hook around it.

```ts
import { createAsyncOptions } from '@uniaria/core/async-options';
import { useAsyncOptions } from '@uniaria/react/async-options';
import { useAsyncOptions } from '@uniaria/vue/async-options';
```

Turn the component's own filter off (`filter: false`), show the loaded
`items`, pass `status === 'loading'` as `isLoading`, and send the text from
`inputChange` to `setQuery`.

## createAsyncOptions

```ts
createAsyncOptions<Item>(load: AsyncOptionsLoad<Item>, options?: AsyncOptionsOptions): AsyncOptions<Item>
```

`load(query, { signal, page })` returns a promise of the items, or of
`{ items, hasMore }` for pages. Pass `signal` to `fetch`: it aborts when a
newer load replaces this one.

```ts
const fruit = createAsyncOptions(
  async (query, { signal, page }) => {
    const response = await fetch(`/fruit?q=${query}&page=${page}`, { signal });
    return response.json(); // Item[] or { items, hasMore }
  },
  { minLength: 1 },
);

const combobox = document.querySelector('uni-combobox');
combobox.filter = false;
fruit.subscribe(() => {
  const { items, status } = fruit.getState();
  combobox.items = items;
  combobox.isLoading = status === 'loading';
});
combobox.addEventListener('inputchange', (event) =>
  fruit.setQuery(event.detail),
);
```

### Options

| Option        | Type      | Default | What it does                                                                            |
| ------------- | --------- | ------- | --------------------------------------------------------------------------------------- |
| `debounce`    | `number`  | `200`   | Milliseconds typing must pause before a load starts.                                    |
| `query`       | `string`  | `''`    | The text to load for at first.                                                          |
| `isImmediate` | `boolean` | `false` | Load for `query` at once, before anyone types.                                          |
| `minLength`   | `number`  | `0`     | Characters the trimmed text needs before anything loads. Shorter text clears the items. |

### State

`getState()` returns the state, a new object on every change, and
`subscribe(listener)` calls `listener` after each change and returns an
unsubscribe.

| Field     | Type                             | What it holds                                                                                                        |
| --------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `query`   | `string`                         | The text the items are for, or are loading for.                                                                      |
| `items`   | `readonly Item[]`                | The loaded items. The previous ones stay while the next load runs.                                                   |
| `status`  | `'idle' \| 'loading' \| 'error'` | Loading from the first `setQuery()`, so nothing says "no match" while typing pauses.                                 |
| `error`   | `unknown`                        | Why the last load failed.                                                                                            |
| `hasMore` | `boolean`                        | Whether `loadMore()` has another page for the current text. False once the text changes, until its first page loads. |

### Methods

- **`setQuery(text)`** loads for new text once typing pauses, replacing
  any load still running. The same text while it loads or waits does
  nothing, and `undefined` reads as `''`.
- **`loadMore()`** loads the next page and appends it, when the last answer
  had `hasMore` and nothing is loading. A page that failed is asked for
  again. Call it when the list scrolls near its end.
- **`reload()`** loads the current text again, at once.
- **`cancel()`** stops a waiting or running load. The last items stay, and
  if the text changed, `loadMore()` does nothing until `reload()` loads its
  first page, so one list never mixes two texts' pages.

## useAsyncOptions

```ts
useAsyncOptions<Item>(load: AsyncOptionsLoad<Item>, options?: AsyncOptionsOptions)
```

The React hook and the Vue composable create the helper once and always
call the latest `load`. An `isImmediate` load starts once the component
mounts, never while rendering or on the server, and reads as `'loading'`
until then. Unmounting cancels the load.

In React it returns the state's fields with `setQuery`, `reload` and
`loadMore`, and the component renders again on each change:

```tsx
function FruitPicker() {
  const options = useAsyncOptions(searchFruit, { minLength: 1 });
  const fruit = useCombobox({
    items: options.items,
    filter: false,
    isLoading: options.status === 'loading',
    onInputChange: options.setQuery,
  });
  // render the parts and options.items
}
```

In Vue it returns the state as a shallow ref, with the same methods:

```ts
const options = useAsyncOptions(searchFruit, { minLength: 1 });
const fruit = useCombobox(() => ({
  items: options.state.value.items,
  filter: false,
  isLoading: options.state.value.status === 'loading',
  onInputChange: options.setQuery,
}));
```

## Types

`AsyncOptions<Item>`, `AsyncOptionsState<Item>`, `AsyncOptionsStatus`,
`AsyncOptionsContext` (`signal`, `page`), `AsyncOptionsLoad<Item>`,
`AsyncOptionsResult<Item>` and `AsyncOptionsOptions`, exported from all
three entries. The React and Vue entries also export
`UseAsyncOptionsResult<Item>`, what `useAsyncOptions` returns.
