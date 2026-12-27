---
'@uniaria/react': patch
'@uniaria/vue': patch
---

🔕 **No more false "written by UniAria" warnings as a page hydrates,** in React and Vue. In development, a framework keeps the server's attributes where the first client render has another state, such as a saved draft in a form, and UniAria took them for yours. It now looks at what your JSX or template passed, so a real mistake is still told, also on such a page.
