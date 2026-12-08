---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
---

`details.event` is typed `Event` in React's and Vue's change and commit callbacks, so reading the row a context menu was asked on, or the key that closed a popover, needs no cast. `ChangeDetails` and `PropsOf` take the event's type as an optional parameter (`unknown` by default, as the DOM-free runtime has it), and `@uniaria/react` exports `BehaviorProps<D>`, what `useBehavior` takes, as `@uniaria/vue` does.
