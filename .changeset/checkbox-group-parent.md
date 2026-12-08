---
'@uniaria/core': minor
'@uniaria/elements': minor
---

Checkbox takes `isParent` (attribute `parent`): in a CheckboxGroup it is the group's "select all" checkbox. It shows checked while every other checkbox it can change is selected, unchecked while none is, and mixed otherwise (the `indeterminate` property, `data-indeterminate` and `isIndeterminate`). A press on an unchecked or mixed parent selects them all and a press on a checked one clears them, in one `valuechange`; disabled and read-only checkboxes keep their state. Its input's `aria-controls` lists the other checkboxes' inputs, and it is never in the group's value or submitted. CheckboxGroup takes `allValues`, every value the parent stands for, for checkboxes not rendered and for server HTML.
