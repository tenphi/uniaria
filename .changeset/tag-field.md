---
'@uniaria/core': minor
'@uniaria/elements': minor
'@uniaria/react': minor
'@uniaria/styles': minor
'@uniaria/testing': minor
'@uniaria/vue': minor
---

TagField (`@uniaria/core/tag-field`, `<uni-tag-field>`, `useTagField`): a text input whose values show as tags. Enter, a delimiter (`,` by default), a paste of several parts, Tab to the tags and leaving the field add the typed text, split at the delimiters, through `normalizeTag`, the locked values (`disabledKeys`), duplicates, `maxTags` and `validateTag`; a refused text stays in the input with its message as the field's error, and editing it adds nothing until it gets a new delimiter or Enter. Tags are TagGroup's: one tab stop, Delete and the remove button take a value out, and Backspace in the empty input reaches the last tag. A form gets the values as a list, and a disabled fieldset disables the field. `<uni-tag-field>` starts from the tags in its markup: while neither `defaultValue` nor `value` is set, their `data-key`s are its `defaultValue`, since in `@uniaria/elements` a bindable that adopts items takes their keys as its default. `@uniaria/styles` styles it (`@uniaria/styles/tag-field`), with the tags below the input's box or inside it, and shares TagGroup's chips. Autocomplete takes `hasList: false` for a composer that needs no list, TagGroup takes `allowsTypeahead` and `getFocusFallback` for composers, Field shows a composer's own error ahead of the form's, and a form counts that error only while the field is enabled and editable. `checkPattern` takes a `tag-field` pattern.
