---
'@uniaria/core': patch
---

In a form, an error shown when focus leaves a field is announced after the screen reader has read the control that has focus now. Before, it could cut that off, so a VoiceOver user often didn't hear where they were. Errors a submit shows are announced as before.
