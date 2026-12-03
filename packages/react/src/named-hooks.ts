/**
 * What each component's named hooks are built from (`@uniaria/react/button`).
 * `useButton` comes from `namedHook()`: `useBehavior` with the definition,
 * named for React DevTools. `useButtonState` is `useBehaviorState` itself,
 * typed for the component, so it costs nothing at run time. Each entry is
 * then a few lines, a few dozen bytes on top of its definition.
 */

import type { AnyDefinition, Instance, PropsOf, StateOf } from '@uniaria/core';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior } from './use-behavior';

/** A component's hook: `useButton(props?)`. */
export type NamedHook<D extends AnyDefinition> = (
  props?: PropsOf<D>,
) => BehaviorHandle<D>;

/** A component's state hook: `useButtonState(ui, selector, isEqual?)`. */
export type NamedStateHook<D extends AnyDefinition> = <T>(
  source: BehaviorHandle<D> | Instance<D>,
  selector: (state: StateOf<D>) => T,
  isEqual?: (a: T, b: T) => boolean,
) => T;

/** `useBehavior` with `definition`, named `use<Name>` for React DevTools. */
export function namedHook<D extends AnyDefinition>(
  name: string,
  definition: D,
): NamedHook<D> {
  const useNamed: NamedHook<D> = (props = {} as PropsOf<D>) =>
    useBehavior(definition, props);
  Object.defineProperty(useNamed, 'name', { value: `use${name}` });
  return useNamed;
}
