---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

VoiceOver's "more" command makes these larger too. It made them smaller.

- **A Drawer at the right edge, and a Splitter's panel in a right-to-left page.** Their handles say `aria-orientation="vertical"` now, and Arrow Up and Arrow Down move them too. VoiceOver says "vertical slider".
- **A box resized by its left edge** with `createResize`: the same.
- **A box resized by its bottom edge:** the handle has no `aria-orientation` anymore, and Arrow Right and Arrow Left move it too.
