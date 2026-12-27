---
title: Server rendering
description: What server-rendered HTML contains, and what changes when the page hydrates or the elements upgrade.
---

Every UniAria entry imports safely on a server: nothing touches `document` or
`window` when a module loads, and each entry is checked by importing it in
Node. Effects, timers and listeners start only in the browser.

## React

`useBehavior` renders each part with its current props on the first render,
so the server HTML already has the roles, ARIA states, ids and state
attributes a component starts with: a selected checkbox's `checked`, a
disabled button's `disabled`, a listbox's selected options.

- **Ids** come from React's `useId`, so they match between the server and the
  client. An id you write on a part after the spread is in the server HTML,
  but references to the part (a label's `for`) name its own id until
  hydration, when UniAria finds yours. Pass the id through the component's
  prop (`inputId`, `listId` and similar) for references that are right
  before hydration (see [Ids](./accessibility.md#ids)).
- **Live values** such as an input's `value` and a checkbox's `checked` render
  once, as `defaultValue` and `defaultChecked`, so the server HTML shows them
  and React never controls the element afterwards.
- **Owners** found through [`OwnerProvider`](./composition.md#in-react)
  resolve during the first render, so a radio's `checked` from its group's
  value is in the server HTML. A child that finds its owner through the DOM
  links after hydration instead.
- **References to optional parts**, such as a field's `aria-describedby`
  pointing at its description, are added once the part is in the DOM, in a
  layout effect before the first paint. The server HTML has every `id` and the
  label's `for`.
- **Overlays** are in the HTML, closed: a popover's root has
  `popover="manual"`, which hides it, and a dialog isn't `open`. One with
  `defaultOpen` opens after hydration, since opening a modal `<dialog>` needs a
  browser.

## Vue

`renderToString` from `vue/server-renderer`, and Nuxt with it, gives the same
HTML: `useBehavior` renders each part with its current props during setup
and the first render.

- **Ids** come from Vue's `useId`, so they match between the server and the
  client, with the same rule for an id you write after `v-bind` as in React.
  An app's `idPrefix` must be the same on both sides.
- **Live values** render once as defaults (a `<textarea>`'s starting value
  as its content), so the server HTML shows them and Vue never controls the
  element afterwards.
- **Owners** provided by the components around a child resolve during setup,
  so a radio's `checked` from its group's value is in the server HTML.
- **References to optional parts** and **overlays** work as in React: added
  once the part is in the DOM, and closed in the HTML.

Hydration attaches UniAria to the server's elements without rendering again.

## Custom elements

On the server, a custom element is just your markup. It works as HTML until
the element upgrades in the browser: a button submits its form, a link
navigates, a checkbox toggles and submits, a `<dialog>` stays closed.

When it upgrades, the element reads its starting state from that markup where
HTML has it: a checkbox's `checked`, a text field's `value`, a link's `href`,
each part's `id`, a list's options and the label's tag. Then it writes the
rest: roles that HTML can't express (`role="switch"`), ARIA links between
parts, state attributes and keyboard handling.

Elements upgrade in any order. A child that connects before its owner (a
radio before its group) waits, and links when the owner connects.

## Hydration and the first paint

Everything UniAria writes after the first render goes straight to the DOM,
without a render. Style the state attributes, not framework state, and the
page looks right from the first paint after hydration.

## What people do before hydration

A page from the server can be used before its scripts load. In React and Vue,
UniAria keeps what a person did in a native control by then, and calls your
change callback once, as if they had done it after hydration. In a
[Form](../components/form.mdx), the form takes the value too. This covers:

- text typed into a text field, a number field, a combo box, a tag field or a
  command list;
- a checkbox or a switch turned on or off, a radio picked, and a star of a rating;
- a slider or a color area moved with the keyboard;
- files chosen in a [file field](../components/file-field.mdx);
- what a person picked or typed in a native control in a [Field](../components/field.mdx).

A value that your app sets by then, such as a draft it puts into a Form while a
`<Suspense>` part still hydrates, or a saved one that differs from the server's, isn't
taken for a person's change. In a shadow root, or in an iframe that a page hydrates from
outside, a checkbox, a radio or a star of the server's still wins over it.

If focus has already left a number field, a combo box or a tag field, its text
is committed right away, as on blur. A Form checks a field that focus has left, too,
if it checks on blur. A controlled value asks your component as
usual, so you can still refuse the change. If your component answers later and focus
has left the field, your old value shows for a moment before the new one. A checkbox
group gets all ticks in one change.

Controlled fields ask one after another, and your component renders each answer before
the next one asks. So fields that share one state object (`setForm({ ...form, name })`)
all keep what a person did. All of it happens as the page hydrates: a press on Submit
right after sends every value.

**Pass `locale` to a number field** on a page that isn't in English. The server can't
read the page's language and formats numbers as in the United States, while an early
number is read in the language of the page: on a German page, someone who edits the
server's "1,234.5" gets 1.235.

Three things to know when you control the values:

- **Set the state in the callback itself.** If you set it later (after a request, in a
  timer or in `startTransition`), or keep it in a store outside React, give it a
  function. Otherwise each field writes over the last one's change:
  `setForm((form) => ({ ...form, name }))`. The same goes for a value that an effect
  copies into the state object: the next field asks before the effect has run.
- **Keep a field in the same place in the tree.** If one field's answer moves another
  one to a new parent, key or branch, React and Vue make that field anew, and its early
  text is lost.
- **In Vue, let UniAria hold a native control's value.** Vue writes a `:value`, and a
  `v-model` on a checkbox or a `<select>`, over what a person did, before a
  [Field](../components/field.mdx) sees it. Give the value to `useField()` instead
  (`value` and `onValueChange`). A `v-model` on a text input keeps the text.

A native control in a Field counts only if Field can tell that the server rendered it:
by the `id` it gives the control or its label. If the control has an `id` of your own,
and its label too or there is no label part, pass that `id` as `controlId`. In a shadow
root, such a control reports nothing.

A radio picked in an uncontrolled group without a default becomes the group's
default instead, without a callback. In a Form, so does one picked in a controlled
group without a default: its owner isn't asked. Custom elements do the same with
text, and with ticks in a group without a default: what a control holds when its
element upgrades is its starting state.

**A default in a React Form** is in the server's HTML only if the form has it. Put it
in the form's `defaultValues`: one on the field itself (`defaultValue`,
`defaultSelected`) shows once the page hydrates. A native control in a Field shows its
value then too, unless you write it on the control yourself.

**After the Back button** the browser may load the page again and put back what a
person had entered. Chromium does that a few milliseconds after `DOMContentLoaded`,
when a module script has started your components already. UniAria reads each native
control once more then, and takes what it finds the same way. This holds for custom
elements too. What a person changes after that wins.

These start from their default again:

- A control with `autocomplete="off"` and a hidden input, for which the browser keeps
  nothing: a number field, a combo box, new tags of a tag field and the date fields.
- A control that is disabled or read-only while the page loads.
- A field that your code adds later: after a request, or behind a condition.
- A select whose chosen option loads later. It is empty instead, and reports that, when
  its default was there already.
- In a slider with two thumbs, one that was past the other's default stops there.
- A select and a tag field on a page from the server, when the values came back before
  React or Vue started. Their hidden `<select>` has no options in the HTML.

If a custom element's script can run after the page is parsed (an `async` script, a
dynamic import), write the `name` on its inner input too: the browser finds the control
by it.

One case is React's own: it writes a `<textarea>`'s `defaultValue` over the
typed text as it hydrates, so early text survives only in a `<textarea>` that
has no default.

## Saved preferences

The server can't read localStorage or sessionStorage, so a choice saved
there, like a dark color scheme, isn't in the server HTML. Keep what the
server must render in a cookie, and render a color scheme's inline script
in `<head>`, so the first paint shows the saved scheme. See
[Preferences](../api/preferences.md#server-rendering).
