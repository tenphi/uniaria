/**
 * What each component's named composables are built from
 * (`@uniaria/vue/button`). `useButton` comes from `namedHook()`:
 * `useBehavior` with the definition. `useButtonState` is `useBehaviorState`
 * itself, typed for the component, so it costs nothing at run time. Each
 * entry is then a few lines, a few dozen bytes on top of its definition.
 */

import type { AnyDefinition, Instance, PropsOf, StateOf } from '@uniaria/core';
import type { MaybeRefOrGetter, Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';

/** A component's composable: `useButton(props?)`. */
export type NamedHook<D extends AnyDefinition> = (
  props?: BehaviorProps<D>,
) => BehaviorHandle<D>;

/** The accessors a collection may take, typed by the items it holds. */
interface CollectionAccessors<Item> {
  readonly getKey?: ((item: Item) => string) | undefined;
  readonly getTextValue?: ((item: Item) => string) | undefined;
  readonly isItemDisabled?: ((item: Item) => boolean) | undefined;
  readonly getChildren?:
    ((item: Item) => readonly Item[] | undefined) | undefined;
  readonly getHref?: ((item: Item) => string | undefined) | undefined;
  readonly getShortcut?: ((item: Item) => string | undefined) | undefined;
  readonly getSelectionMode?:
    ((group: Item) => 'none' | 'single' | 'multiple' | undefined) | undefined;
  readonly filter?:
    | ((textValue: string, inputValue: string, item: Item) => boolean)
    | false
    | undefined;
}

/**
 * A collection component's props, with the accessors it takes (`getKey`,
 * `getTextValue`, `isItemDisabled`, `getChildren`, `filter`, and a menu's
 * `getHref`, `getShortcut` and `getSelectionMode`) typed by the
 * items it holds, so `getKey: (item) => item.id` knows the item (#103).
 * Types only: the definition takes any items.
 */
export type CollectionProps<P, Item> = Omit<
  P,
  'items' | keyof CollectionAccessors<Item>
> & {
  readonly items?: readonly Item[] | undefined;
} & Pick<
    CollectionAccessors<Item>,
    Extract<keyof CollectionAccessors<Item>, keyof P>
  >;

/** A collection component's composable, generic over its items: `useSelect({ items })`. */
export type NamedCollectionHook<D extends AnyDefinition> = <Item = unknown>(
  props?: MaybeRefOrGetter<CollectionProps<PropsOf<D, Event>, Item>>,
) => BehaviorHandle<D>;

/** A component's state composable: `useButtonState(ui, selector, isEqual?)`. */
export type NamedStateHook<D extends AnyDefinition> = <T>(
  source: BehaviorHandle<D> | Instance<D>,
  selector: (state: StateOf<D>) => T,
  isEqual?: (a: T, b: T) => boolean,
) => Readonly<Ref<T>>;

/** `useBehavior` with `definition`, named `use<Name>`. */
export function namedHook<D extends AnyDefinition>(
  name: string,
  definition: D,
): NamedHook<D> {
  const useNamed: NamedHook<D> = (props) =>
    useBehavior(definition, ...([props] as never));
  Object.defineProperty(useNamed, 'name', { value: `use${name}` });
  return useNamed;
}
