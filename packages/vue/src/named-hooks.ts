/**
 * What each component's named composables are built from
 * (`@uniaria/vue/button`). `useButton` comes from `namedHook()`:
 * `useBehavior` with the definition, without the halves of the adapter it
 * doesn't need (`Support`): development warns about one it does.
 * `useButtonState` is `useBehaviorState`
 * itself, typed for the component, so it costs nothing at run time. Each
 * entry is then a few lines, a few dozen bytes on top of its definition.
 */

import type { AnyDefinition, Instance, PropsOf, StateOf } from '@uniaria/core';
import type { MaybeRefOrGetter, Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps, Support } from './use-instance';
import { useInstance } from './use-instance';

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

/** The callback `F` with `V` as the value it gets. */
type Reporter<F, V> = F extends (
  value: never,
  ...rest: infer Rest
) => infer Result
  ? (value: V, ...rest: Rest) => Result
  : F;

/**
 * A component's props whose callbacks get the value typed as `V`: the shape
 * the other props allow, instead of every shape the component knows, so
 * `onValueChange` takes the setter of plain state (#508). What `value` takes
 * stays as wide as it is. Types only.
 */
export type ReportingProps<P, V> = {
  [K in keyof P]: K extends 'onValueChange' | 'onValueCommit'
    ? Reporter<P[K], V>
    : P[K];
};

/** A component's state composable: `useButtonState(ui, selector, isEqual?)`. */
export type NamedStateHook<D extends AnyDefinition> = <T>(
  source: BehaviorHandle<D> | Instance<D>,
  selector: (state: StateOf<D>) => T,
  isEqual?: (a: T, b: T) => boolean,
) => Readonly<Ref<T>>;

/**
 * `useBehavior` with `definition`, named `use<Name>`. `support` holds
 * `items` for a definition with item parts, and `owners` for one that has an
 * owner or an inherited link, or is an owner.
 */
export function namedHook<D extends AnyDefinition>(
  name: string,
  definition: D,
  support: Support = {},
): NamedHook<D> {
  const useNamed: NamedHook<D> = (props) =>
    useInstance(definition, props, support);
  Object.defineProperty(useNamed, 'name', { value: `use${name}` });
  return useNamed;
}
