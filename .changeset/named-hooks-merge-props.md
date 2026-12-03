---
'@uniaria/react': minor
'@uniaria/vue': minor
---

Add named hooks for every component, each in its own entry:
`useButton(props)` and `useButtonState(ui, selector)` from
`@uniaria/react/button`, and the same composables from `@uniaria/vue/button`.
They wrap `useBehavior` and `useBehaviorState` with the component's
definition, so an app imports only the components it uses. Add `mergeProps`
to `@uniaria/react`: it combines part props with your own, running your
handler first (`preventDefault()` skips UniAria's), combining refs, joining
class names and merging styles, where a prop after the spread used to replace
UniAria's.
