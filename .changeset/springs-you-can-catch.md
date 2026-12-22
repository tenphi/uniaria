---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/styles': minor
---

Motion: springs for what opens, moves and is thrown, in the new entry `@uniaria/core/motion` (2.6 kB). A spring can be caught halfway and sent elsewhere at the speed it has. The browser plays it, nothing renders, a closing overlay waits for it, and it lands at once under `prefers-reduced-motion`.

- **`springEasing()`** turns a spring into a CSS `linear()` easing and a duration, at build time.
- **`createSpring()`** moves one element: `set()` under a finger, `to()` when it lets go. `useSpring()` in `@uniaria/react/motion` and `@uniaria/vue/motion` does it for an element of a component.
- **`createLayoutMotion()`** slides a definition's items to their new place when a list changes.
- **`createSwipeActions`** takes a `spring`, so a row goes on at the speed it was let go with.
- **`@uniaria/styles`** has the tokens `--uni-overlay-easing` and `--uni-dialog-easing` (`ease-out`), so a theme can open popovers, dialogs and toasts on a spring.
