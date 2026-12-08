/**
 * The change and commit callbacks a hook takes get `details.event` typed as
 * the DOM event it is, where the DOM-free runtime types it `unknown`.
 */

import type { ChangeDetails, PropsOf } from '@uniaria/core';
import type { menu } from '@uniaria/core/menu';
import { describe, expectTypeOf, it } from 'vitest';

import type { useMenu } from './menu';
import type { useSlider } from './slider';

/** The props a named hook takes. */
type PropsOfHook<H> = H extends (props?: infer P) => unknown
  ? NonNullable<P>
  : never;

describe('details.event in React', () => {
  it('is an Event in a change callback', () => {
    type OnOpenChange = NonNullable<
      PropsOfHook<typeof useMenu>['onOpenChange']
    >;
    expectTypeOf<Parameters<OnOpenChange>[1]>().toEqualTypeOf<
      ChangeDetails<Event>
    >();
    expectTypeOf<Parameters<OnOpenChange>[1]['event']>().toEqualTypeOf<
      Event | undefined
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

  it('stays unknown in the runtime’s own props', () => {
    type OnOpenChange = NonNullable<PropsOf<typeof menu>['onOpenChange']>;
    expectTypeOf<Parameters<OnOpenChange>[1]>().toEqualTypeOf<ChangeDetails>();
  });
});
