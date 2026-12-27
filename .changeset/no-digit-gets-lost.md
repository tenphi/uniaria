---
'@uniaria/core': patch
---

🔢 **Nothing typed gets lost when you set a NumberField's, ColorChannelField's or TagField's value late,** such as after a server answered.

- **NumberField:** your answer to "100" and Enter no longer takes away the "20" that was typed since. It may be another number, because you keep a limit or round.
- **A number typed back** to the one the field still shows is reported now, so the field doesn't end on the one before.
- **ColorChannelField:** digits stay through the answers to several steps, and to another field's color. They go when you change its `channel` or `space`.
- **TagField:** the next tag stays while you add the one before, and the list filters by it. Several tags typed before your first answer are all added.
- **To refuse a tag,** call `cancel()` on the change. If you only keep the old value, the next tag typed within a second is asked for together with the refused one.
