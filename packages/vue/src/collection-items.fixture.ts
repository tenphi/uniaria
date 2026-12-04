/**
 * The collection composables infer the item from `items`, in a plain object,
 * a getter or a ref, so the accessors know it without an annotation (#103).
 * `pnpm typecheck` checks this file; nothing imports it.
 */

import { ref } from 'vue';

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

declare const fruits: readonly Fruit[];

export function setupCollections(props: { readonly fruits: readonly Fruit[] }) {
  useListbox({
    items: fruits,
    getKey: (fruit) => fruit.id,
    getTextValue: (fruit) => fruit.name,
    isItemDisabled: (fruit) => fruit.isSoldOut === true,
  });
  // A getter, for props that change.
  useSelect(() => ({
    items: props.fruits,
    getKey: (fruit) => fruit.id,
    getTextValue: (fruit) => fruit.name,
  }));
  // A ref.
  useAutocomplete(ref({ items: fruits, getKey: (fruit: Fruit) => fruit.id }));
  useCombobox({
    items: fruits,
    getKey: (fruit) => fruit.id,
    filter: (text, input, fruit) => fruit.name.startsWith(input) || !!text,
  });
  // An annotated accessor still works, with or without `items`.
  useSelect({ getKey: (fruit: Fruit) => fruit.id });
  useListbox();
  // @ts-expect-error The accessor reads a property the item doesn't have.
  useSelect({ items: fruits, getKey: (fruit) => fruit.key });
  // @ts-expect-error The getter's accessor reads a property the item lacks.
  useSelect(() => ({ items: props.fruits, getKey: (fruit) => fruit.key }));
  useTabs(() => ({ items: props.fruits, getKey: (fruit) => fruit.id }));
  // @ts-expect-error Tabs read no text: they have no typeahead.
  useTabs({ items: fruits, getTextValue: (fruit) => fruit.name });
}
