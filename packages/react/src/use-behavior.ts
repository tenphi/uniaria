/**
 * `useBehavior` and `useBehaviorState`. The first renders any definition, so
 * it has every half of the adapter (`./use-instance`); a component's own hook
 * has those it needs (`./named-hooks`).
 */

import type { AnyDefinition } from '@uniaria/core';

import { itemSupport } from './items';
import { ownerSupport } from './owners';
import type { BehaviorHandle, BehaviorProps } from './use-instance';
import { useInstance } from './use-instance';

export type {
  BehaviorHandle,
  BehaviorProps,
  ReactPartProps,
} from './use-instance';
export { useBehaviorState } from './use-instance';

const SUPPORT = { items: itemSupport, owners: ownerSupport };

/**
 * Creates an instance of `definition` for this component and returns props
 * for its parts. Props are stored silently during render and synced after
 * commit; internal state changes never re-render this component.
 */
export function useBehavior<D extends AnyDefinition>(
  definition: D,
  props: NoInfer<BehaviorProps<D>>,
): BehaviorHandle<D> {
  return useInstance(definition, props, SUPPORT);
}
