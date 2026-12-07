---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
---

Fix adapter edge cases:

- The DOM binder keeps dispatching events to both elements after two parts, or two item rows, swap their elements.
- A Vue part that moves to another element and back reaches the binder again, instead of staying on the element it left.
- An owner (a radio group, a checkbox group) rendered with React or Vue answers a custom element's request on a root part rendered after mount, or moved to another element.
- A Vue `<textarea>` part starts with its value: in server HTML as its content, and on the client as its `defaultValue`, never as an attribute it ignores.
