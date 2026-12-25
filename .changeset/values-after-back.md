---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

After the browser's Back button, fields hold what their form sends again. Chromium loads the page again and puts back what a person had entered a moment after its components started, so a checkbox could look empty and still send its tick.

- **Fixed for** Checkbox, Switch, CheckboxGroup, RadioGroup, Select, Slider, TextField, a native control in a Field, and the tags of a TagField.
- **It counts as the person's change,** reported once, with no event. A controlled field asks its owner, as always.
- **A Form checks it** and shows what is wrong, without reading several errors out at once.
- **Not yet:** on a page from a server, what comes back before React or Vue has started is still lost in some fields: in groups, in a native control in a Field, and in all but the last of several controlled fields that write one state object ([#595](https://github.com/tenphi/uniaria/issues/595)).
