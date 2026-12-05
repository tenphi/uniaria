---
'@uniaria/core': minor
---

`createRovingFocus` focuses an item that renders later, such as a virtualized row or next month's day. `focus(key)` on an item with no element remembers it, and so does a `move` to a key the collection lacks, which still reaches `onMove`. The item takes focus once its element attaches, unless focus went elsewhere meanwhile, for up to `PENDING_MS`. When the item focused last goes while focus is elsewhere, the tab stop moves to its neighbour, not to the first item. Focus recovery prefers an enabled item when disabled ones can take focus.
