---
'@uniaria/core': patch
---

Checkbox, radio and toggle fixes:

- A radio checked in the markup, or clicked before upgrade, keeps its state when it upgrades before its group: `<uni-radio>` defined before `<uni-radio-group>`, or a radio linked by `group` that comes before its group in the document. The group used to start at `null` with nothing checked.
- A cancelled change in a RadioGroup or a CheckboxGroup keeps the selection that came from the markup's `checked`. It used to clear it.
- A RadioGroup or a CheckboxGroup whose inputs join a form through their `form` attribute goes back to its default when that form resets, as a standalone Checkbox does.
- A touch on the label of a Checkbox, a Switch or a Radio focuses the input once. It used to focus, blur and focus again, so `focusChange` and `data-focused` flickered.
- A controlled `null` value selects nothing in a CheckboxGroup instead of throwing, a controlled `null` `isSelected` reads as not pressed in a ToggleButton instead of writing `aria-pressed="null"`, and as not selected in a Checkbox and a Switch, whose state reported `null`.
