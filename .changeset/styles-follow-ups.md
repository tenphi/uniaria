---
'@uniaria/styles': minor
---

`@uniaria/styles` styles Fieldset: `fieldsetStyles` from `@uniaria/styles/fieldset`, `@uniaria/styles/css/fieldset.css`, and the prebuilt CSS and `buildCss()` include it. The browser's border, padding, margin and minimum width go, the fields stack 16 pixels apart under the legend, a 16/22 heading at weight 600 that sits 8 pixels above what follows it, whether it is a `<legend>` or another element, and the description takes a field's description text. A disabled set fades its legend and description. TextField's `clear` button is a quiet 24-pixel button at the end of the box, in the box's text color, shown only while UniAria shows it. A tag's `tagDescription`, in TagGroup and TagField, is small text beside its label. A disabled field's placeholder now fades with its text, in Field, TextField, NumberField, Autocomplete, Combobox and TagField, where it read darker than the text it stands for.
