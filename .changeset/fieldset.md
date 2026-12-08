---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
---

Add Fieldset: `@uniaria/core/fieldset`, `useFieldset` and `useFieldsetState` in `@uniaria/react/fieldset` and `@uniaria/vue/fieldset`, and `<uni-fieldset>` in `@uniaria/elements/fieldset`. Its root is a native `<fieldset>` that groups fields under its `legend` part, links its `description` part to the group, and disables every field in it with `isDisabled` (attribute `disabled`). Fieldset follows a disabled set around it too, and its `data-disabled` and `isDisabled` state show it.

Every field and control now follows a disabled `<fieldset>` around it, whether Fieldset renders it or not, except inside the set's first `<legend>`, as the browser's rule goes: Field, TextField, NumberField, Select, Combobox, Slider, Checkbox, CheckboxGroup, Switch, RadioGroup and Radio show `data-disabled`, report `isDisabled`, hide their error and ignore input. The browser disables their native controls, so UniAria writes no `disabled` on them for the set, and a field enabled again takes focus and validates at once. Form's `handleSubmit` keeps such a field's value, as it does any disabled field's; a native post leaves its controls out.

`createFieldsetDisabled(ctx, read)` in `@uniaria/core/dom` gives a definition of your own the same reading for the element `read` returns.
