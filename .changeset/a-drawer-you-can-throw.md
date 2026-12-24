---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

New Drawer component: a dialog that comes from an edge of the screen, and that a finger or a mouse drags and swipes away (`@uniaria/core/drawer`, `useDrawer` in `@uniaria/react` and `@uniaria/vue`, `<uni-drawer>` in `@uniaria/elements`, and its default styles in `@uniaria/styles`). It follows the finger, and a spring finishes the move at the speed it was let go with. Content that scrolls, sliders, maps and rows that scroll sideways keep their own gestures. With `side: 'none'`, for a wide screen, the same element is a plain dialog, so typed text stays.
