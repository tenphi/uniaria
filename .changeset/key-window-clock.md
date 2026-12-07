---
'@uniaria/core': patch
---

A change that a key sets off, such as Space on a checkbox, reports `keyboard` as its source on a busy page too. It used to report `virtual`, as a screen reader's click, when the page handled the key more than 50 ms after the key was made. `lastKeyTime()` on the modality tracker is now when the page handled the last key, on `performance.now()`'s clock, instead of that key's `timeStamp`.
