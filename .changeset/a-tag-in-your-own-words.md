---
'@uniaria/core': patch
---

🏷️ **A TagField's text leaves the input also when you write the tag your own way,** such as `RED FIG` for `Red Fig`.

- **Before,** the text stayed, and the next tag was added to it: `Red Figab`.
- **Now** the text leaves when your value holds the tag as it was asked for, or more tags than before. A list of which you take a part leaves only the others in the input.
- **A tag removed while you still add another** no longer takes the added one away. Two removed before your answer are both gone.
