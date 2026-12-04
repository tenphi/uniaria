/**
 * The collection hooks infer the item from `items`, so the accessors know
 * it without an annotation (#103). `pnpm typecheck` checks this file;
 * nothing imports it.
 */

import { useAutocomplete } from './autocomplete';
import { useCombobox } from './combobox';
import { useListbox } from './listbox';
import { useSelect } from './select';
import { useTabs } from './tabs';

interface Fruit {
  readonly id: string;
  readonly name: string;
  readonly isSoldOut?: boolean;
}

interface Group {
  readonly id: string;
  readonly name: string;
  readonly fruits?: readonly Group[];
}

interface Shelf {
  readonly id: string;
  readonly title: string;
  readonly fruits: readonly Fruit[];
}

declare const fruits: readonly Fruit[];
declare const shelves: readonly Shelf[];
declare const groups: readonly Group[];

export function useCollections() {
  useListbox({
    items: fruits,
    getKey: (fruit) => fruit.id,
    getTextValue: (fruit) => fruit.name,
    isItemDisabled: (fruit) => fruit.isSoldOut === true,
  });
  useListbox({
    items: groups,
    getKey: (group) => group.id,
    getChildren: (group) => group.fruits,
  });
  useSelect({
    items: fruits,
    getKey: (fruit) => fruit.id,
    defaultValue: ['a'],
  });
  useCombobox({
    items: fruits,
    getKey: (fruit) => fruit.id,
    getTextValue: (fruit) => fruit.name,
    filter: (text, input, fruit) => fruit.name.startsWith(input) || !!text,
  });
  useAutocomplete({
    items: fruits,
    getKey: (fruit) => fruit.id,
    filter: false,
  });
  // An annotated accessor still works, with or without `items`.
  useSelect({ getKey: (fruit: Fruit) => fruit.id });
  useSelect({ items: fruits, getKey: (fruit: Fruit) => fruit.id });
  // Groups and options of different shapes: the props read both.
  useListbox<Shelf | Fruit>({
    items: shelves,
    getKey: (item) => item.id,
    getTextValue: (item) => ('title' in item ? item.title : item.name),
    getChildren: (item) => ('fruits' in item ? item.fruits : undefined),
  });
  useListbox({
    items: shelves,
    getKey: (shelf) => shelf.id,
    // @ts-expect-error getKey reads options too, so they must be items.
    getChildren: (shelf) => shelf.fruits,
  });
  // No props at all.
  useListbox();
  // @ts-expect-error The accessor reads a property the item doesn't have.
  useSelect({ items: fruits, getKey: (fruit) => fruit.key });
  // @ts-expect-error An accessor for another item.
  useCombobox({ items: fruits, getKey: (group: { key: number }) => group.key });
  // @ts-expect-error Listbox has no filter.
  useListbox({ items: fruits, filter: false });
  useTabs({
    items: fruits,
    getKey: (fruit) => fruit.id,
    isItemDisabled: (fruit) => fruit.isSoldOut === true,
  });
  // @ts-expect-error Tabs read no text: they have no typeahead.
  useTabs({ items: fruits, getTextValue: (fruit) => fruit.name });
}
