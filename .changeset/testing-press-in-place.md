---
'@uniaria/testing': patch
---

The pointer and touch commands press a target where it is while its centre shows, as a person does, and scroll it into view only when its centre is off screen or covered. Playwright's own check scrolled a target that was only partly shown, such as a tab cut short by a list that scrolls.
