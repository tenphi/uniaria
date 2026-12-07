---
'@uniaria/core': patch
---

Form, Field and Tabs fixes:

- A group's checked radios and checkboxes, and the `value`, `checked` or selected option of a native control in a Field, are the form's default when nothing else gives one, as in a native form. They used to be dropped, leaving every radio unchecked and a select with no option.
- A RadioGroup whose value differs from its checked markup checks the right radio: a checked radio joining the group no longer unchecks it.
- TextField and Checkbox take text typed or a click made before the page's script ran, or before the form was found, as the user's change, as Field alone did. The default the field wrote itself no longer counts as one.
- A native `<select>` in a Field keeps the form's default as it binds, and isn't dirty or touched on mount.
- A field that binds again (moved, restarted or renamed) no longer writes its old value over the form's.
- A form that restarts keeps the defaults `setDefaultValues()` or `reset({ values })` gave it.
- An email input with `multiple` accepts a comma-separated list.
- Removing the focused tab moves focus to the tab shown next in Chromium too.
