---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

New TagGroup component (`@uniaria/core/tag-group`, `useTagGroup` in `@uniaria/react/tag-group` and `@uniaria/vue/tag-group`, `<uni-tag-group>` in `@uniaria/elements/tag-group`, and its default look in `@uniaria/styles`), after the WAI-ARIA layout grid and React Aria's TagGroup: a list of tags in one tab stop, a `role="grid"` of rows that each hold a cell, with an optional label, description, error and empty part. The arrow keys move between tags in reading order, as they wrap onto lines, with Home, End, typeahead and focusable disabled tags. Tags may be selected (`selectionMode` `'single'` or `'multiple'`, a `value`, `allowsEmptySelection`) with Enter, Space or a press, which also reports `action`. With `allowsRemoving`, Delete, Backspace or a press on a tag's remove part reports `remove` with the keys and the change's details; TagGroup never removes a tag itself, and once its item is gone it moves focus to the next tag and announces the removal politely. A removable tag describes the keys after a keyboard focus only. The agent bridge lists it as `tag-group`, with its tags, `setValue` and `clear` while they are selectable and `remove` while they are removable.
