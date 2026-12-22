/** `@uniaria/react/disclosure-group`: DisclosureGroup's named hooks. */

import { disclosureGroup } from '@uniaria/core/disclosure-group';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useDisclosureGroup` returns. */
export type DisclosureGroupHandle = BehaviorHandle<typeof disclosureGroup>;

/**
 * `useBehavior(disclosureGroup, props)`: spread `ui.parts.<name>` onto each
 * part.
 */
export const useDisclosureGroup: NamedHook<typeof disclosureGroup> = namedHook(
  'DisclosureGroup',
  disclosureGroup,
  { owners: ownerSupport },
);

/** `useBehaviorState` for DisclosureGroup: one value of its state. */
export const useDisclosureGroupState: NamedStateHook<typeof disclosureGroup> =
  useBehaviorState;
