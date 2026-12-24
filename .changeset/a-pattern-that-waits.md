---
'@uniaria/testing': patch
---

`checkPattern()` waits for a popup's exit animation after Escape, so a dialog, a menu or a list that fades out no longer fails with "Escape should close it".
