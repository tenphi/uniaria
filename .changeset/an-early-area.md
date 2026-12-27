---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

🎨 A change that a person makes before the page's scripts have started stays, and is reported once, in more places:

- **A ColorArea,** or an area of your own on `createArea()`, also where both axes moved. Before, it went back.
- **A Slider moved to an end near its value,** such as from 0.3 to 0 in a range of 0 to 1. Before, it went back.
- **In a ColorPicker of custom elements,** the picker reports it, also where its pieces are defined first.
- **Letters in a Slider's input** whose markup has no `type="range"` are no change any more. Before, it reported `NaN`.
