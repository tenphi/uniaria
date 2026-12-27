---
'@uniaria/core': patch
---

📅 **DatePicker: a range keeps the first day you clicked when your app answers an earlier change late.**

- **Before,** an answer that came between the two clicks, to a typed date, Clear or a preset, dropped the first day. The second click then started a new range.
- **A value you set on your own** still replaces a range that is half picked.
