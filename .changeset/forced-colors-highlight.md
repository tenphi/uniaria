---
'@uniaria/styles': patch
---

Under forced colors, the row that shows the hover fill (an option of Listbox, Select, Autocomplete or Combobox, a menu item, a tree row) takes the system's `Highlight` with `HighlightText`, as native lists and menus do, so the row under the focus or the pointer, and a menu item whose submenu is open, stay marked. Before, the system painted that fill as the canvas, and only a keyboard focus ring showed the row. Its focus ring is drawn in `HighlightText` inside the highlight, and a checked tree checkbox in a highlighted row keeps an edge.
