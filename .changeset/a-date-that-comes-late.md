---
'@uniaria/core': patch
---

📅 **DateField, TimeField and DatePicker: an app that answers late takes no digit away.**

- **An answer with another date,** such as one that keeps a limit, replaces the date it was asked for. What was typed since stays, also the segment that is being typed. Before, all of it was gone.
- **Digits typed right after a pick** build on the picked date. Before, they brought the old one back.
- **In a range,** an answer to one date leaves the digits typed in the other.
