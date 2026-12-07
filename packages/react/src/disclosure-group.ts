/** `@uniaria/react/disclosure-group`: DisclosureGroup's named hooks. */

import { disclosureGroup } from '@uniaria/core/disclosure-group';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useDisclosureGroup` returns. */
export type DisclosureGroupHandle = BehaviorHandle<typeof disclosureGroup>;

/**
 * `useBehavior(disclosureGroup, props)`: spread `ui.parts.<name>` onto each
 * part.
 */
export const useDisclosureGroup: NamedHook<typeof disclosureGroup> = namedHook(
  'DisclosureGroup',
  disclosureGroup,
);

/** `useBehaviorState` for DisclosureGroup: one value of its state. */
export const useDisclosureGroupState: NamedStateHook<typeof disclosureGroup> =
  useBehaviorState;
