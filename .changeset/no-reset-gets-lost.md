---
'@uniaria/core': patch
---

↩️ **A form's reset no longer gets lost when you set a value late,** such as after a server answered. Your answer to the change before it used to win. This goes for every field, checkbox and group.

- **You get one more change** with the reason `reset`, also where you still hold the value it goes back to.
- **What is typed right after a reset** stays as your answer to the reset comes: in TextField, NumberField, OneTimeCodeField, Autocomplete, CommandList, TagField, Combobox, ColorField and ColorChannelField.
- **A ColorPicker's next change** counts from the reset's color, also after a click on the Reset button.
- **A color typed into a ColorField** and not taken yet goes with a reset. It used to stay.
- **A Slider moved right after a reset** counts from the reset's value: the other thumb goes back too.
- **The next change after a reset is committed** by a Slider and the color components, also one back to the value committed last.
- **To refuse a change,** call `cancel()` on it. If you only keep the old value, a reset within a second reports that value once.
