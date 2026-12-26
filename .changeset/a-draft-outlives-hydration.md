---
'@uniaria/core': patch
'@uniaria/react': patch
---

📝 In React, a draft that your app puts into a Form while a part of the page still hydrates (`<Suspense>`) stays there. Before, a checkbox, a switch, a checkbox group, a radio group and a rating in that part took the server's choice for a person's, wrote it over the draft and reported it. The same goes for a value your app saved in the browser, also an empty one.
