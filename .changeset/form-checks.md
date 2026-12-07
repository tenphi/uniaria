---
'@uniaria/core': patch
---

Form checks:

- A press on a submit button outside the `<form>` that names it (`form="signup"`) holds the blur's check until the press ends, as one inside does, so its click isn't lost to an error moving the button.
- A field whose control the browser bars from validation (a native control's own `disabled` or `readonly`, or a disabled `<fieldset>` around it) isn't checked, so `required` no longer blocks a submit the user can't fix.
- A write to a name's parent (`setValues({ address })`) checks `address.city` again, or clears its last result, as a change to it would. Its old errors used to stay.
