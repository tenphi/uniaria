---
'@uniaria/styles': patch
---

Fixes in the default styles:

- TextField, NumberField and Combobox rendered without their wrapper part show the focus ring on the input itself. The input used to show no focus at all, since only the wrapper drew the ring.
- Under forced colors, a disabled TextField, NumberField, Combobox, Autocomplete, Field control or Select trigger draws its border and text in the system's disabled color, as the other controls do. It used to look enabled except for its label.
- Button, ToggleButton and the Dialog and Popover triggers and close buttons no longer carry a focus-ring rule for an invalid state they never have.
- Field and Select no longer look for a disabled `Input` part they don't have. That rule could also find a disabled input of another component inside them and make them look disabled.
- `buildCss()` with `palette: false` places your tokens the same way whatever their order. A quiet button step such as `$uni-quiet-hover` given before a token with a value per scheme used to lose to the default steps.
