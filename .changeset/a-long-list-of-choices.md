---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

🏎️ A long RadioGroup or CheckboxGroup mounts and leaves the page much faster: 300 radios took more than 2 seconds in a development build, and now take a tenth of one. Before, each radio or checkbox that joined its group made all the others work again.
