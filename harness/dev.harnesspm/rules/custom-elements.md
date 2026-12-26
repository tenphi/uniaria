---
description: 'The custom-element contract: light DOM, attributes, parts, properties and events'
paths: ['/packages/elements/**']
---

# Custom elements

## Custom elements (light DOM)

- No shadow DOM, no Lit. `defineElement` creates element classes inside the
  call, never at module scope.
- Every component has an element except TextInput (owner, 2026-10-24, the
  composition spec), NumberInput (owner, 2026-12-06, #146) and DateInput
  (owner, 2026-12-23, the Dates spec), which are
  only composed: a TextField that renders only its input part is the input
  on its own, and a NumberField without a label is the number input. React
  and Vue can still render them with `useBehavior`, since the adapters are
  generic.
- The element never creates, moves or removes nodes it did not create.
  Anything it must create (a live region) goes outside the consumer's tree;
  the one exception is the live announcer, which an open modal dialog hosts
  because the page outside it is inert.
- Attribute ownership is per part: the element owns ARIA state, `data-state`
  and the part markers; the consumer owns content, `class` and every other
  attribute, `id` included: UniAria
  writes an id only on a part that has none. A field with a `name` writes it
  on the native control it submits through, and in a form whose `<form>`
  isn't around that control, the form's id in its `form` attribute (the
  Form spec).
  A part can be declared element-owned: the consumer leaves it empty and
  UniAria writes its content, in every adapter. Select's displayed value
  (its text), its hidden `<select>` (its `<option>`s; TagField's too,
  owner, 2026-12-08, #362), Tooltip's `text`
  (the text it shows), Field's `errorText` (the first error a form
  found), Slider's `output` (the value text), Calendar's `heading`,
  `gridHeading`, `weekday` and `dayNumber` (the names and numbers of a month),
  its `monthSelect` and `yearSelect` (their `<option>`s), DateField's
  and TimeField's `separator` (what the language puts between the segments),
  Progress's and Meter's `valueText`, OneTimeCodeField's `slot` (its
  character) and FileField's `value` (the files' names or number) are the ones
  there are
  (Select spec, Resolved questions 10 and 11; the items spec, Resolved
  questions 5; the Form spec, Resolved questions 5; the Slider spec, Anatomy;
  the Dates spec, Fixed places; the Progress and Meter and the OneTimeCodeField
  specs, Anatomy).
- Parts are found by a query that stops at nested UniAria elements of any
  kind (a nested element can still be a part itself), plus a
  `MutationObserver` for parts added later. Listeners are delegated from the
  host's root (the document or a shadow root), as React delegates from its
  root container: in the bubble phase for events that bubble, so the
  consumer's listeners on the path run first, and in the capture phase for
  those that don't. A bubbling event reaches every part on its path,
  innermost first; one that doesn't bubble (`pointerenter`) reaches only the
  part it targets. Never a listener on the host: NVDA reads an element with
  a `click` or `mousedown` listener as clickable.
- State goes in through properties and out through events: the `isOpen`
  property means controlled, the `default-open` attribute means uncontrolled,
  and changes come out as `openchange` with the value in `detail`.
- A prop the consumer leaves unset is adopted from the markup (`adopt`): a
  part's tag, attribute or live property, or a collection from the item
  parts (Collections). A `page` part around items makes them a field of the item
  with its key (CommandList's pages; owner, 2026-12-24, the CommandPalette
  spec), wherever in the list it sits. A bindable adopts into its `default<Key>`; one that
  adopts items takes their `data-key`s as its default (owner, 2026-12-08,
  #362: TagField's `defaultValue` from its tags), read again as they change
  while the value is still the default it adopted, never an empty list. A
  `value` or `default<Name>` the consumer sets wins.
- A bindable's property reads the current value, controlled or not, like a
  native input's `value` or `checked` (owner decision, 2026-10-19), as the
  instance's state has it (NumberField's number, a group's value adopted
  from its controls), else `getValue()`. Setting it still makes the value
  controlled, and
  setting `undefined` uncontrolled again, so `el.value = el.value` controls
  an uncontrolled element. Going back to uncontrolled keeps the value the
  element shows, the last controlled one (owner, 2026-12-07, #266; the
  runtime's `shouldKeepControlledValue`, which React and Vue leave off). `default<Name>` properties read what was set.
  Attributes drop the `is` and `should` prefixes (`disabled`,
  `prevent-focus-on-press`); properties keep the prop names. A boolean
  attribute is true when present, except `"false"` on a prop that defaults
  to true (`dismissable="false"`).
- Properties set before upgrade are re-applied on upgrade. Registration is
  skipped when the name is already defined.
- A host never sits between `<table>` and `<tr>`, inside `<ul>` or inside
  `<select>`.
