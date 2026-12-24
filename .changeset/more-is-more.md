---
'@uniaria/core': patch
---

VoiceOver's "more" command makes a panel of a vertical splitter larger. It made it smaller.

- **Right and Left arrow keys** now move a vertical handle too: Right makes the panel before it larger. Down and Up work as before.
- **A vertical handle has no `aria-orientation` anymore.** Safari turns "more" into Arrow Up for a slider that says it is vertical. If your CSS or tests look for it, use `data-orientation="vertical"`.
