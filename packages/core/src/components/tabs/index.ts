/**
 * `@uniaria/core/tabs` — the Tabs definition. Render it with
 * `useBehavior(tabs, props)` and `getItemProps(part, key)` from
 * `@uniaria/react`, or the `<uni-tabs>` element from
 * `@uniaria/elements/tabs`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { tabs } from './tabs';

export { tabs } from './tabs';

export type TabsProps = PropsOf<typeof tabs>;
export type TabsState = StateOf<typeof tabs>;
