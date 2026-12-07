---
'@uniaria/core': minor
---

A touch focuses what it presses only as it is released over it, as iOS does natively: `createPress`, `createItemPress` and the components on them (Button, ToggleButton, the overlay triggers, Listbox options, Tabs, NumberField's steppers) no longer blur a focused text field, and close its keyboard, for a touch that turns into a scroll (#266). A mouse or pen still focuses as it goes down.
