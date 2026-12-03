---
'@uniaria/react': patch
'@uniaria/vue': patch
---

Make each component's named hooks entry smaller: `useButtonState` is now `useBehaviorState` itself, typed for the component, and `useButton` comes from one shared factory, so an entry is a few lines. JSDoc stays in the type declarations and is no longer copied into the published JavaScript. The React package unpacks to 103 kB instead of 124 kB, the Vue package to 91 kB instead of 115 kB; app bundles are unchanged.
