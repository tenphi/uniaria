---
'@uniaria/core': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

Slider takes any number of thumbs: an array value gives one thumb per entry, rendered on the new `indexedThumb` and `indexedInput` item parts keyed by the thumb's index (`data-key` on the element), while one thumb and a pair keep their named parts. Each thumb is bounded by its neighbours less `minStepsBetweenThumbs`, the output joins three values and more with " – ", and the root also gets `--slider-position-<index>` for every thumb. `thumbLabels` (attribute `thumb-labels`, JSON) names each thumb by index and wins over `startThumbLabel` and `endThumbLabel`; with three thumbs or more, a thumb without a name is labelled by the label alone and a development warning says so. An array of one (`[40]`) is now one thumb reported as an array, an empty array one thumb at the minimum, and `focusedThumb` is the focused thumb's index, a `number`. The default styles style `IndexedThumb` as every thumb. The agent bridge takes a slider's list in any order, and says whether a value landed elsewhere because of the steps or the distance its thumbs keep. An input that stops being a part, or a thumb's, loses every overlay style the slider gave it, `inset` and `margin` included.
