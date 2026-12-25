---
'@uniaria/core': minor
'@uniaria/react': patch
'@uniaria/vue': patch
---

🎨 **Your inline styles win over UniAria's, and stay.** On Splitter's parts, Slider's and OneTimeCodeField's inputs, and those of `createArea`:

- **A pinned panel keeps its `flex`** through every render in React, on a new element, and in markup you save and put back. Take your `flex` away in React or Vue, and the panel is back in the layout.
- **Any name works in a custom element:** `left` or `inset-inline-start`, `width` or `inline-size`. One side of yours (`padding-left`) leaves the others as they were.
- **A panel's size is in a variable,** `--splitter-panel-flex`, and `flex` reads it. Code that read `panel.style.flexGrow` reads `getComputedStyle(panel).flexGrow` now.

A definition of your own can do the same with `createBaseStyle()` and the part's new `baseStyle`: inline styles that never change and lie under the consumer's.
