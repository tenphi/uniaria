/**
 * What each component's named composables are built from
 * (`@uniaria/vue/button`). `useButton` comes from `namedHook()`:
 * `useBehavior` with the definition. `useButtonState` is `useBehaviorState`
 * itself, typed for the component, so it costs nothing at run time. Each
 * entry is then a few lines, a few dozen bytes on top of its definition.
 */

import type { AnyDefinition, Instance, StateOf } from '@uniaria/core';
import type { Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';

/** A component's composable: `useButton(props?)`. */
export type NamedHook<D extends AnyDefinition> = (
  props?: BehaviorProps<D>,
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
