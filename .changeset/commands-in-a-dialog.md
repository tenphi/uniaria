---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

New CommandPalette component: a CommandList in a dialog (`@uniaria/core/command-palette`, `useCommandPalette` in `@uniaria/react` and `@uniaria/vue`, `<uni-command-palette>` in `@uniaria/elements`, and its default styles in `@uniaria/styles`). A button and a `shortcut`, such as `mod+k`, open it from anywhere on the page. It closes after a command ran, once the command is done, and starts over for the next time. Opened by its shortcut, it gives focus back to where it was.
