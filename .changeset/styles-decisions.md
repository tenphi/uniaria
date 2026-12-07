---
'@uniaria/styles': patch
---

Default styles for states they left undrawn:

- Slider: a thumb's focus ring sits 2 pixels off it, so the page shows between the ring and the thumb, against which the ring had no contrast; under forced colors the ring is `Highlight`, as every other ring.
- Splitter: a disabled handle takes the disabled theme's border (`GrayText` under forced colors) and keeps the default cursor.
- Autocomplete and Combobox: the `<mark>`s in an `optionText` are bold (weight 600) while it has `data-matched`, in the option's own colors, and plain text without it, so a selected option's fill and forced colors no longer show the browser's yellow mark.
- A read-only TextField, NumberField, Autocomplete or Combobox takes a fill a step off the surface (`#uni-surface-hover`), as UI Kit's read-only fields, unless its placeholder shows. Its border is unchanged. Combobox's button, which still opens the list, steps on to the pressed fill under the pointer.
- While its overlay is open, Popover's trigger looks pressed, Combobox's button too, and Select's and Combobox's chevron flips to point up. Dialog's trigger is unchanged.
- `@uniaria/styles` exports the style objects of the parts outside a root: `buttonFrameStyles` and `buttonExtrasStyles`, ToggleButton's, and `popoverTriggerStyles` with its label, description, frame and extras (`dialogTriggerStyles`, …).
- Loading (`data-loading`), validating (`data-validating`) and a collapsed Splitter panel (`data-collapsed`) stay unstyled, for you to draw.
