---
'@uniaria/core': minor
---

A splitter's handle is now a `slider` instead of a `separator`, and says its size as a percentage.

- **NVDA:** the arrow keys move the handle as soon as it has focus. With a `separator`, NVDA kept them for reading until the user pressed NVDA+Space.
- **VoiceOver:** it reads the panel's size ("26%"). Before, it read how far the size was between the panel's smallest and largest.
- `aria-orientation` is now the way the handle moves: `horizontal` in a horizontal splitter.

**Breaking:** if your CSS or tests find a handle by `role="separator"`, use `[data-element="Handle"]`.
