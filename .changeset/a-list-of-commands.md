---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
'@uniaria/testing': minor
---

New CommandList component: a search field over a list of commands, as in a command palette (`@uniaria/core/command-list`, `useCommandList` in `@uniaria/react` and `@uniaria/vue`, `<uni-command-list>` in `@uniaria/elements`, and its default styles in `@uniaria/styles`). The best match is always highlighted, so Enter runs what the person sees. Commands are actions, which can wait, or links, and show their shortcuts. With `filter: false`, results that answer an older text are never run by themselves. Screen readers read commands as menu items, and hear the highlight only after the search field. `checkPattern('menu')` takes a menu that a search field drives.
