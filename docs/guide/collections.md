---
title: Collections
description: Items as data, keys, selection, typeahead and virtualization in Listbox, Autocomplete, Select and Combobox.
---

[Listbox](../components/listbox.mdx),
[Autocomplete](../components/autocomplete.mdx),
[Select](../components/select.mdx) and
[Combobox](../components/combobox.mdx) show a collection of options. They
share one implementation: Autocomplete is a listbox behind a text input that
filters it, Select is a listbox in a popover with a trigger, and Combobox is
an autocomplete with its list in a popover. [Tabs](../components/tabs.mdx)
take their items the same way, with a tab and a panel for each key, and no
typeahead. [MenuList](../components/menu-list.mdx) and
[Menu](../components/menu.mdx) take them the same way too, with groups that
each have their own selection mode, links and shortcuts; their disabled
items keep focus, and nothing in them is virtualized.
[CommandList](../components/command-list.mdx) puts a menu's items under a
search field that filters them, with links and shortcuts, and it can be
virtualized.
[Tree](../components/tree.mdx) takes items that nest, with branches that
open and close, selection or checkboxes, and links.
[TagGroup](../components/tag-group.mdx) takes its tags as a list does,
without groups, and asks you to remove them: you take the item out of
`items`.

## Items are data

In React, you pass the options as data and render each one yourself:

```tsx
import { useListbox } from '@uniaria/react/listbox';

const fruits = [
  { key: 'apple', textValue: 'Apple' },
  { key: 'banana', textValue: 'Banana' },
  { key: 'cherry', textValue: 'Cherry', isDisabled: true },
];

function FruitList() {
  const list = useListbox({ items: fruits });
  return (
    <div {...list.parts.root}>
      <span {...list.parts.label}>Fruit</span>
      <div {...list.parts.list}>
        {fruits.map((fruit) => (
          <div key={fruit.key} {...list.getItemProps('option', fruit.key)}>
            {fruit.textValue}
          </div>
        ))}
      </div>
    </div>
  );
}
```

`getItemProps(part, key)` gives an option its props. When focus or selection
moves, UniAria rewrites only the options that changed, and the component that
renders the list renders again zero times.

In Vue, the same with `v-for`:

```vue
<script setup lang="ts">
import { useListbox } from '@uniaria/vue/listbox';

const fruits = [
  { key: 'apple', textValue: 'Apple' },
  { key: 'banana', textValue: 'Banana' },
  { key: 'cherry', textValue: 'Cherry', isDisabled: true },
];

const list = useListbox({ items: fruits });
</script>

<template>
  <div v-bind="list.parts.root">
    <span v-bind="list.parts.label">Fruit</span>
    <div v-bind="list.parts.list">
      <div
        v-for="fruit in fruits"
        :key="fruit.key"
        v-bind="list.getItemProps('option', fruit.key)"
      >
        {{ fruit.textValue }}
      </div>
    </div>
  </div>
</template>
```

UniAria compares items by identity, so when they change, pass a new array
rather than changing the one you passed.

Your items can have any shape. Tell UniAria how to read them:

| Prop             | Default                    | Reads                                   |
| ---------------- | -------------------------- | --------------------------------------- |
| `getKey`         | `item.key`                 | A unique string key.                    |
| `getTextValue`   | `item.textValue`           | The text typeahead and filtering match. |
| `isItemDisabled` | `item.isDisabled === true` | Whether the option is disabled.         |
| `getChildren`    | `item.items`               | A group's options. Groups don't nest.   |

In React and Vue, the named hooks of Listbox, Select, Combobox and
Autocomplete take the item's type from `items`, so these props know it:
`getKey: (fruit) => fruit.id`. With `useBehavior`, or on a custom element's
properties, annotate it: `getKey: (fruit: Fruit) => fruit.id`. The props
read groups and options alike, so when the two have different shapes, name
both: `useListbox<Shelf | Fruit>({ items: shelves, … })`.

The collection is built once per `items` array and reads these functions as
it builds, so a new function alone changes nothing: inline functions on
every render cost nothing. When what one answers changes (a filter flag
`isItemDisabled` reads), pass a new `items` array too, or use
`disabledKeys`: a new `disabledKeys` array rebuilds the collection as a new
`items` array does.

`disabledKeys` disables options by key too. A disabled option can't be
focused or selected, and the arrow keys skip it.

### From markup, on custom elements

A custom element reads its items from its markup when you don't set the
`items` property: every `data-element="Option"` with a `data-key`, in order,
and every `data-element="Group"` around them.

```html
<uni-listbox>
  <span data-element="Label">Fruit</span>
  <div data-element="List">
    <div data-element="Option" data-key="apple">Apple</div>
    <div data-element="Option" data-key="banana">Banana</div>
  </div>
</uni-listbox>
```

Add or remove options in the markup and the element follows.

## Keys and selection

Keys are strings, and they also build each option's `id`, so they stay stable
when the list changes order. The selection is `value`, an array of keys in the
order they were selected, with `selectionMode` `'single'` (the default) or
`'multiple'`. Like any [bindable value](./state.md#values-the-user-changes),
pass `defaultValue` or control it with `value` and `onValueChange`.

Give React's `key` and Vue's `:key` the item's key too, never its index. With an
index, another order hands an element from one item to another, and what
belongs to the element stays on it: a press that began there, the offset of a
drag, in Vue also the attributes of its last item.

A row that stops being an item, such as one that turns into a plain "Load more"
button, needs another `key` than the item had. On the same element, UniAria
takes back the attributes it wrote, and a `tabIndex={0}` of your own may go with
them.

A focused row that your app moves takes focus again, unless you give focus to
something else or call the row's `blur()`. Call it in the handler that changes the
items: in an effect or a `ref` of that render, the row may have lost focus already, and
takes it back.

A child component that renders an item keeps one root element. When it swaps
its root in Vue, UniAria hears of the new one only once the component that owns
the list renders again.

Keys without an item stay in the value, so a selection survives while items
load.

## Keyboard and typeahead

The arrow keys move focus between options (or a highlight, in Autocomplete and a combo box),
Home and End jump to the ends, and Page Up and Page Down move by a page.
Typing a few letters moves to the next option whose text starts with them.
`shouldFocusWrap` makes the arrows wrap around. In multiple mode, Shift with
the arrows or a click selects a range, and Ctrl+A (Cmd+A on Apple platforms)
selects all. Each component page has the full table.

## Virtualization

A list of thousands of options renders only the rows in view when you pass a
`virtualizer`. The engine lives in its own entry, `@uniaria/core/virtual`, so
lists that don't virtualize don't load it.

```tsx
import { virtualizer } from '@uniaria/core/virtual';

function Users({ users }: { users: readonly User[] }) {
  const list = useListbox({
    items: users,
    virtualizer,
    itemSize: 32,
  });
  return (
    <div {...list.parts.root}>
      <span {...list.parts.label}>Users</span>
      <div {...list.parts.scroller}>
        <div {...list.parts.list}>
          <UserRows list={list} />
        </div>
      </div>
    </div>
  );
}

function UserRows({ list }: { list: ListboxHandle }) {
  const keys = useListboxState(list, (state) => state.renderedKeys);
  return keys.map((key) => (
    <div key={key} {...list.getItemProps('option', key)}>
      {usersByKey.get(key)!.name}
    </div>
  ));
}
```

You render the keys in `renderedKeys`; UniAria positions each row, measures
rows whose height differs from `itemSize`, and keeps the view steady when a
row above it changes size. Keep the rows in a child component, as above, so
scrolling renders that component and not the one that owns the list. In Vue,
the child reads the keys the same way, as a ref:

```vue
<!-- UserRows.vue -->
<script setup lang="ts">
import { useListboxState } from '@uniaria/vue/listbox';
import type { ListboxHandle } from '@uniaria/vue/listbox';

const props = defineProps<{
  list: ListboxHandle;
  names: ReadonlyMap<string, string>;
}>();
const keys = useListboxState(props.list, (state) => state.renderedKeys);
</script>

<template>
  <div v-for="key in keys" :key="key" v-bind="list.getItemProps('option', key)">
    {{ names.get(key) }}
  </div>
</template>
```

On a custom element, set `items` and `virtualizer` as properties and render
the rows yourself on each `renderedkeyschange` event. The
[Listbox page](../components/listbox.mdx) covers the details.

## Your own toggle group

A toolbar of controls is [Toolbar](../components/toolbar.mdx). A toggle
group, or a toolbar whose items are data, isn't a listbox, but it is built
from the same pieces: `createRovingFocus` from `@uniaria/core/dom` for one
Tab stop with the arrow keys between the items, and `createSelection` from
`@uniaria/core/collections` for what a press selects. See
[A composite of items](./custom-components.md#a-composite-of-items).
