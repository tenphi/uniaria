---
'@uniaria/core': patch
---

With `shouldFocusOnHover` (Select, Combobox, Autocomplete's popup), an option that opens or scrolls under a mouse that isn't moving no longer takes the highlight or focus: only the pointer's next real move does, as in MenuList. Before, typing in a combo box with the mouse resting where its list opens highlighted the option that landed under the pointer, so Enter picked an option the user never pointed at. The option under the pointer still gets `data-hovered` at once.
