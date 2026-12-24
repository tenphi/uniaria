---
'@uniaria/core': patch
---

🗂️ **What closes in a background tab is closed there.** A browser gives such a tab no frames, and a closing overlay waited for one. So a dialog stayed open and modal until someone came back to the tab, and an AI agent working there couldn't reach the page behind it. Now it closes within a moment. The same goes for toasts, and for a form whose submit fails.
