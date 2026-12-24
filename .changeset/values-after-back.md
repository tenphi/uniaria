---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

After the browser's Back button, fields hold what their form sends again. Chromium puts back what a person had entered only once the page has loaded, after the components started, so a checkbox could look empty and still send its tick.

- **Fixed for** Checkbox, Switch, CheckboxGroup, RadioGroup, Select, Slider, TextField, a native control in a Field, and the tags of a TagField.
- **It counts as the person's change,** reported once, with no event. A controlled field asks its owner, as always.
