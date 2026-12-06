/**
 * `@uniaria/core/splitter` — the Splitter definition. Render it with
 * `useBehavior(splitter, props)` and `getItemProps(part, key)` from
 * `@uniaria/react`, or the `<uni-splitter>` element from
 * `@uniaria/elements/splitter`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { splitter } from './splitter';

export { splitter } from './splitter';
export type { SplitterLayout, SplitterPanel, SplitterSize } from './splitter';

export type SplitterProps = PropsOf<typeof splitter>;
export type SplitterState = StateOf<typeof splitter>;
