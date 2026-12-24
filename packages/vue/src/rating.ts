/** `@uniaria/vue/rating`: Rating's named composables, for `setup()`. */

import { rating } from '@uniaria/core/rating';

import { itemSupport } from './items';
import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useRating` returns. */
export type RatingHandle = BehaviorHandle<typeof rating>;

/** `useBehavior(rating, props)`: bind `ui.parts.<name>` onto each part. */
export const useRating: NamedHook<typeof rating> = namedHook('Rating', rating, {
  items: itemSupport,
  owners: ownerSupport,
});

/** `useBehaviorState` for Rating: one value of its state, as a ref. */
export const useRatingState: NamedStateHook<typeof rating> = useBehaviorState;
