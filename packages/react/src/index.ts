/**
 * `@uniaria/react` — the React adapter (design decisions 2, 4 and 9).
 *
 * `useBehavior(definition, props)` renders any UniAria definition: spread
 * `ui.parts.<name>` onto each part element. Internal state never re-renders
 * the component; the DOM binder writes it to the elements. Read state only
 * where the render needs it, with `useBehaviorState(ui, selector)`. Each
 * component also has named hooks in its own entry (`@uniaria/react/button`:
 * `useButton`, `useButtonState`), which only wrap these two. `mergeProps`
 * combines part props with your own. No component-specific behavior belongs
 * in this package.
 */

export { mergeProps } from './merge-props';
export type { MergedProps } from './merge-props';
export { OwnerProvider } from './owner';
export type { OwnerProviderProps } from './owner';
export { useBehavior, useBehaviorState } from './use-behavior';
export type {
  BehaviorHandle,
  BehaviorProps,
  ReactPartProps,
} from './use-behavior';
