/**
 * The change and commit callbacks a composable takes get `details.event`
 * typed as the DOM event it is, where the DOM-free runtime types it
 * `unknown`.
 */

import type { ChangeDetails } from '@uniaria/core';
import { describe, expectTypeOf, it } from 'vitest';
import type { Ref } from 'vue';

import type { useMenu } from './menu';
import type { useSlider } from './slider';

/** The props a named composable takes, without the ref or getter forms. */
type PropsOfHook<H> = H extends (props?: infer P) => unknown
  ? Exclude<NonNullable<P>, Ref<unknown> | ((...args: never) => unknown)>
  : never;

describe('details.event in Vue', () => {
  it('is an Event in a change callback', () => {
    type OnOpenChange = NonNullable<
      PropsOfHook<typeof useMenu>['onOpenChange']
    >;
    expectTypeOf<Parameters<OnOpenChange>[1]>().toEqualTypeOf<
      ChangeDetails<Event>
    >();
  });

  it('is an Event in a commit callback', () => {
    type OnValueCommit = NonNullable<
      PropsOfHook<typeof useSlider>['onValueCommit']
    >;
    expectTypeOf<Parameters<OnValueCommit>[1]>().toEqualTypeOf<
      ChangeDetails<Event>
    >();
  });
});
