---
'@uniaria/core': minor
---

`createViewport` in `@uniaria/core/dom` pans and zooms a canvas larger than the screen, like a node editor or a whiteboard: one transform on a world part moves every item, the wheel pans and zooms at the pointer with Ctrl or ⌘ (and with a trackpad pinch), a press on empty space pans, two fingers pinch, the middle button or Space held pans from anywhere, `+`, `-` and `0` zoom, keyboard focus pans to the item it reaches, and `toCanvas`, `toScreen`, `rectOf`, `visible`, `fit` and `reveal` convert and frame canvas boxes.
