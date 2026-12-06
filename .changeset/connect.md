---
'@uniaria/core': minor
---

`createConnect` in `@uniaria/core/dom` draws connections from one port to another, like wiring nodes in an editor: a pointer drags a loose line out of a port that snaps onto the nearest port that can take it and connects on release, the keyboard starts at a port from a key on the focused node and arrows through the ports that can take it, Enter connects, every step is announced, and ports carry `data-connect` (`source`, `target`, `candidate`) while a connection is drawn.
