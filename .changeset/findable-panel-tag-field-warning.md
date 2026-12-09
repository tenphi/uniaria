---
'@uniaria/core': patch
---

A Disclosure's panel listens for find in page's `beforematch` only while it is findable: with `isFindable` off, or while disabled, a `beforematch` event no longer expands it. `createPanel` from `@uniaria/core/dom` binds its panel the same way. TagField's development warning about `items` or a list part without `hasSuggestions` now also comes when they arrive after the field starts, once per field.
