---
'@uniaria/core': patch
---

Slider and Splitter fixes from a review:

- Splitter: a handle leaves keys with Alt, Control or Meta to the browser, so Alt with ArrowLeft goes back instead of resizing the panels. Shift still takes a page step.
- Splitter: hidden with `display: none` (a closed tab), it keeps its layout. A panel collapsed below a pixel minimum no longer reads as open while hidden, the handles keep their place in the tab order, `collapse()` and `expand()` still work, and a panel with `shouldKeepSizeOnResize` keeps its pixels when the space changed while it was hidden.
- Splitter: with sizes in `px` or `rem`, server HTML and the first paint show the `layout` or `defaultLayout` you pass, such as one saved in a cookie, rather than the panels' default sizes.
- Slider: compact notation (`formatOptions: { notation: 'compact' }`) reads "1.5M" rather than "2M".
- Slider: a tap on the track commits with the pointer as its source, as its change reports, rather than `programmatic`.
- Slider: a press while an arrow key is held commits the key's move first; the key no longer commits the pointer's value as a step, twice, and `isDragging` stays on while the pointer drags.
- Slider and NumberField: a step written with an exponent, 1e-7 or smaller, moves the value with the arrow keys and the steppers.
