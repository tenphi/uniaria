---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
---

Button is lighter. A thousand of them mount about as fast as React Aria's and take less memory, and `useButton` is 14% smaller (15.4 kB). Most other components' hooks are 0.6 to 2.5 kB smaller too.

- A button makes its press, hover and focus handling when the first event reaches it, so the ones nobody touches cost little.
- **`useButton`** and the other named hooks and composables leave out the code for items and owners when their component has neither. If a component of your own names one of UniAria's as its `owner`, use `useBehavior` for that owner: development warns when a hook lacks something.

**Breaking, for adapter authors:** `createBinder(instance, { host })` in `@uniaria/core/dom` is now `createHostBinder(instance, host)`. An instance's `connect()` gives each part by name and no longer lists them: take the names from `definition.parts`.
