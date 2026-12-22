/**
 * `useBehavior`, which renders any definition, so it has every half of the
 * adapter (`./use-instance`). A component's own composable has those it
 * needs (`./named-hooks`).
 */

import type { AnyDefinition, PropsOf } from '@uniaria/core';

import { itemSupport } from './items';
import { ownerSupport } from './owners';
import type { BehaviorHandle, BehaviorProps } from './use-instance';
import { useInstance } from './use-instance';

export type {
  BehaviorHandle,
  BehaviorProps,
  VuePartProps,
} from './use-instance';

const SUPPORT = { items: itemSupport, owners: ownerSupport };

/**
 * Creates an instance of `definition` for this component and returns props
 * for its parts. Call it in `setup()`. Props are stored silently before the
 * render reads them and synced after the patch; internal state changes
 * never re-render this component.
 */
export function useBehavior<D extends AnyDefinition>(
  definition: D,
  // Optional when every prop is.
  ...[props]: Partial<PropsOf<D, Event>> extends PropsOf<D, Event>
    ? [props?: NoInfer<BehaviorProps<D>>]
    : [props: NoInfer<BehaviorProps<D>>]
): BehaviorHandle<D> {
  return useInstance(definition, props, SUPPORT);
}
