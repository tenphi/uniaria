---
'@uniaria/core': minor
---

Shift and Ctrl (Alt on Apple devices) with an arrow, Home or End now move focus as the plain key does in `createRovingFocus`, `gridMove`, `treeKeyAction` and `spatialMove`, as in React Aria's collections, so a list or grid that selects can extend its selection or move focus alone. `onMove(key, event, intent)` gets `{ isExtending, isFocusOnly }`, and the new `navigationIntent()` (collections) and `navigationIntentOf(event)` (dom) read it from any key event. Combinations the page keeps stay untouched: Alt off Apple devices (Back and Forward), Meta with an arrow, and Ctrl with an arrow on a Mac. `gridMove` and `treeKeyAction` take an `isApple` option. Roving focus also leaves keys typed in a text field, inside an item or as one, to the field: its arrows move the caret, Shift selects text and letters type.
