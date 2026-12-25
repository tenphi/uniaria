/** `@uniaria/react/rating`: Rating's named hooks. */

import { rating } from '@uniaria/core/rating';

import { itemSupport } from './items';
import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useRating` returns. */
export type RatingHandle = BehaviorHandle<typeof rating>;

/** `useBehavior(rating, props)`: spread `ui.parts.<name>` onto each part. */
export const useRating: NamedHook<typeof rating> = namedHook('Rating', rating, {
  items: itemSupport,
  owners: ownerSupport,
});

/** `useBehaviorState` for Rating: one value of its state. */
export const useRatingState: NamedStateHook<typeof rating> = useBehaviorState;
