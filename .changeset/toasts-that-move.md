---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

🍞 A ToastRegion that is moved in the page while it has toasts is shown again at once, above what is open. Before, the browser had hidden it, and nobody saw a toast until all of them were gone and a new one came. A toast that had focus has it again, also in a `<uni-toast-region>`. Its time goes on, and nothing is announced twice.
