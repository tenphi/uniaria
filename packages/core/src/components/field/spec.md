# Field spec

Status: approved by @tenphi on 2026-10-15. Changed on 2026-12-08 (owner,
#362): Fieldset, a group of fields under a legend that disables them
together, and every field and control following a disabled `<fieldset>`
around it ([Summary](#summary), [A disabled fieldset](#a-disabled-fieldset),
Resolved questions 3); a character count is a recipe
([Character count](#character-count)).

## Summary

A field gives a form control its label, description and error message, and
wires them together with ids and ARIA, so a screen reader announces the
label, the description, the error and the required and invalid states when
the control gets focus. Field renders no control of its own. Its `control`
part goes on any control: a native `<input>`, `<textarea>` or `<select>`, or
a custom widget. The UniAria inputs (TextField, NumberField, Checkbox, Select
and so on) compose Field with `ctx.use()` and put the `control` part on their
own element.

Field shows validation state; it doesn't validate. Whether a field is invalid,
and when that changes, is the form's business (in Cube UI Kit, its form
engine), so Field takes `isInvalid` as a prop.

Fieldset (`fieldset`, `../fieldset/`) groups related fields under a legend,
as HTML's `<fieldset>` does: its root is one, named by its `legend` part and
described by its `description` part, and its `isDisabled` disables every
control inside it at once. Every field, and in a second step every control,
follows a disabled `<fieldset>` around it, a Fieldset's or a plain one, as
the browser disables the native controls in it
([A disabled fieldset](#a-disabled-fieldset)).

- **WAI-ARIA pattern:** none. Field follows the APG practice on
  [names and descriptions](https://www.w3.org/WAI/ARIA/apg/practices/names-and-descriptions/)
  (`references/aria-practices/content/practices/names-and-descriptions/names-and-descriptions-practice.html`).
  Fieldset is HTML's `<fieldset>`, which HTML-AAM maps to `role="group"`,
  named by its first `<legend>` child; the same practice names a group with
  `aria-labelledby` and describes it with `aria-describedby`.
- **Builds on:** the runtime only. UniAria inputs build on Field with
  `ctx.use(field, props, { parts: { control: 'input' } })`. Field and
  Fieldset find a disabled fieldset around them with
  `createFieldsetDisabled` in `dom/` (new; [A disabled fieldset](#a-disabled-fieldset)).
- **Owner:** none (see Resolved questions 1). Fieldset owns nothing either:
  what it disables, the DOM tells (Resolved questions 3).
- **Custom element:** yes. `<uni-field>` hosts consumer markup with the
  parts around any control, including a native one. `<uni-fieldset>` hosts
  a `<fieldset>` with its legend, its description and the fields.

Not part of Field:

- **Validation.** No rules, no constraint validation (`setCustomValidity`,
  the `invalid` event), no display timing and no focusing the first invalid
  field on submit on its own. React Aria's native validation does these;
  Cube UI Kit's form engine does its own. Form does them (`../form/spec.md`),
  and Field binds a field to it: the value, the form's errors through an
  `errorText` part, `isInvalid` unset by default, the binding in its public
  state and a `setValue` action (Form spec, Changes to approved specs).
- **Disabling the control.** `isDisabled` marks the field's parts and hides
  the error, but the control is disabled by its own component (TextField and
  the rest pass it on), or by the consumer for a native control. A disabled
  `<fieldset>` around the field disables it as `isDisabled` does, and the
  browser disables a native control in it
  ([A disabled fieldset](#a-disabled-fieldset)).

  Changed on 2026-12-08 (owner, #362): a disabled `<fieldset>` used to
  disable only the native controls in it, natively, while the field's
  `isDisabled` and `data-disabled` didn't follow it.

- **Group messages on child controls.** A checkbox group's description and
  error reaching each checkbox belong to CheckboxGroup.
- **Presentation.** The required mark, an "(optional)" note, label position,
  tooltips and a success state stay in the design system.
- **`aria-errormessage`.** VoiceOver and NVDA don't support it, so React Aria,
  Lion and Spectrum Web Components all link errors with `aria-describedby`.
  The virtual screen reader only counts error messages
  (`1 error message`) and never reads them. The APG's one error example
  uses it (see Deviations).
- **A value, validation or an error on Fieldset.** A fieldset groups fields
  that each keep their own name in the form, as UI SDK's does. A group with
  one value is CheckboxGroup or RadioGroup, which can have a `<fieldset>`
  root.
- **FieldGroup.** UI SDK's `fieldGroup` is a `<div>` with no role and no
  state that stacks fields. It has no behavior, so it is the consumer's
  markup (Resolved questions 3).
- **A character count part.** A count is text the consumer writes in the
  description, as UI SDK's docs show ([Character count](#character-count),
  Resolved questions 3).

## Anatomy

Field. All parts are optional; a part counts once its element is rendered
(see Linking).

| Part        | Element                                                        | Attributes UniAria owns                                                                                            | Notes                                                                                                                                                   |
| ----------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| root        | any; usually `div`                                             | `data-uni="field"`, `data-invalid`, `data-required`, `data-disabled`                                               | Optional wrapper for styling. No role.                                                                                                                  |
| label       | `label` by default; any element through `labelElementType`     | `id` (unless it has one), `for` (only on a `label`), state attributes                                              | The consumer owns the content. A required mark such as `*` must be `aria-hidden`: the control announces "required".                                     |
| control     | any control: `input`, `textarea`, `select`, or a custom widget | `id` (unless it has one), `aria-labelledby`, `aria-describedby`, `aria-invalid`, `aria-required`, state attributes | The consumer, or the UniAria input composing Field, owns everything else: `name`, `type`, `value`, `disabled`, `readonly`, the role of a custom widget. |
| description | any                                                            | `id` (unless it has one), state attributes                                                                         |                                                                                                                                                         |
| error       | any                                                            | `id` (unless it has one), `hidden` while the error is not shown, state attributes                                  | Shown while `isInvalid` and not `isDisabled`. The consumer owns the content.                                                                            |

State attributes are `data-invalid`, `data-required` and `data-disabled`,
written on every part, so a design system can style the label, the control
and the messages without reading state.

Fieldset. The legend and the description are optional, as Field's parts are
([Linking a fieldset](#linking-a-fieldset)):

| Part        | Element                                                   | Attributes UniAria owns                                                                                                                                                                 | Notes                                                                                                                                                                                                                                |
| ----------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| root        | `fieldset`                                                | `data-uni="fieldset"`, `disabled` while its own `isDisabled`, `aria-labelledby` (the legend's id) and `aria-describedby` (the description's id) once each is rendered, state attributes | The outermost element, around the legend, the description and the fields. A `<fieldset>` is what the browser names from its legend, exposes as a group and disables with every native control in it. No role is written: it has one. |
| legend      | `legend`, the root's first child; or any element          | `id` (unless it has one), state attributes                                                                                                                                              | Names the set. A first-child `<legend>` names it before scripts run, and a control inside it stays enabled while the set is disabled, as HTML has it. Another element names it through `aria-labelledby` only.                       |
| description | any, directly in the set (outside any field); usually `p` | `id` (unless it has one), state attributes                                                                                                                                              | Describes the set: a screen reader reads it with the group's name as focus enters the set.                                                                                                                                           |

The fieldset's state attribute is `data-disabled`, on every part, while it
is disabled by its own `isDisabled` or by a disabled fieldset around it.

A part keeps an `id` the consumer gives its element, in both adapters, and
every reference to the part follows it; UniAria writes an `id` only on a
part that has none (root AGENTS.md → DOM, lifecycle and SSR).

## Props

Field:

| Prop             | Type                  | Default   | Bindable | Change event | Notes                                                                                                                                                                                                                  |
| ---------------- | --------------------- | --------- | -------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| isInvalid        | `boolean`             | `false`   | no       | —            | `aria-invalid="true"` on the control, removed when false (never `"false"`: it reads "not invalid"). Shows and links the error.                                                                                         |
| isRequired       | `boolean`             | `false`   | no       | —            | `aria-required="true"` on the control, removed when false. Never the native `required`, which would start the browser's own validation.                                                                                |
| isDisabled       | `boolean`             | `false`   | no       | —            | `data-disabled` on every part, and hides the error, as Cube UI Kit does. It doesn't disable the control (see Summary).                                                                                                 |
| controlId        | `string \| undefined` | generated | no       | —            | The control's `id` where the control has none of its own (Linking). Cube UI Kit derives it from the form field's name.                                                                                                 |
| labelElementType | `string`              | `'label'` | no       | —            | `for` goes on the label only when it is a `label`. Components whose control can't be labelled natively (a group, a listbox) default to another tag and drop `for` whatever the tag. The element reads the label's tag. |
| labelledBy       | `string \| undefined` | —         | no       | —            | More ids for the control's `aria-labelledby`, after the label.                                                                                                                                                         |
| describedBy      | `string \| undefined` | —         | no       | —            | More ids for the control's `aria-describedby`, after Field's own: a tooltip, or a hint outside the field.                                                                                                              |

Fieldset:

| Prop       | Type      | Default | Bindable | Change event | Notes                                                                                                                                                                                                                                                                                             |
| ---------- | --------- | ------- | -------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| isDisabled | `boolean` | `false` | no       | —            | The root's native `disabled`: the browser disables every native control in the set but those in its first-child legend, and every field and control in it follows ([A disabled fieldset](#a-disabled-fieldset)). Attribute `disabled`; the element also reads one the root carries in its markup. |

Field and Fieldset have no events, and Fieldset has no actions.

## Public state

Field:

| Field        | Type      | Meaning                                                                                                                               |
| ------------ | --------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| isInvalid    | `boolean` | The `isInvalid` prop.                                                                                                                 |
| isRequired   | `boolean` | The `isRequired` prop.                                                                                                                |
| isDisabled   | `boolean` | The `isDisabled` prop, its form's (Form spec), or a disabled fieldset around the field ([A disabled fieldset](#a-disabled-fieldset)). |
| isErrorShown | `boolean` | The error is shown: invalid and not disabled.                                                                                         |

Fieldset:

| Field      | Type      | Meaning                                                                         |
| ---------- | --------- | ------------------------------------------------------------------------------- |
| isDisabled | `boolean` | Disabled by its own `isDisabled`, or by a disabled fieldset around it (nested). |

## Linking

- **Label.** The label gets an `id`, and `for` pointing at the control when
  it is a `label`. The control gets `aria-labelledby` with the label's id,
  then `labelledBy`, as React Aria, Lion and Zag do. The native `for` keeps
  label clicks focusing the control and names a native control before
  JavaScript runs; `aria-labelledby` names custom widgets too. While the
  label is rendered it names the control, so an `aria-label` on the control
  is ignored.
- **Description and error.** The control's `aria-describedby` lists the
  description, then the error while it is shown, then `describedBy`. Both
  messages stay linked together, as in React Aria Components and Lion, and as
  Cube UI Kit shows them; a screen reader reads them in that order.
- **Only rendered parts are linked.** An id goes into `aria-labelledby` or
  `aria-describedby` only once its part's element is rendered, as React Aria
  does, so no reference points at nothing. In React that is after the first
  commit, in a layout effect before paint: server HTML has every `id` and the
  label's `for`, and gains the references on hydration. Custom elements link
  on upgrade and whenever a part is added or removed.
- **Ids.** A part keeps an `id` the consumer gives its element, and every
  reference follows it (owner, 2026-10-19): `for`, `aria-labelledby` and
  `aria-describedby` name the consumer's ids. UniAria writes an `id` only on
  a part that has none: the control's is `controlId`, else generated, and
  the other parts' are generated. An id the consumer changes or removes
  later is followed too. In React, place the `id` after the part spread
  (`<label {...ui.parts.label} id="email-label">`); the first render can't
  see the element, so server HTML references the id the part would have
  without it (`controlId`, or the generated one) until hydration attaches
  the parts. Pass `controlId` for a `for` that is right before hydration.
- **A native control changed early** (#595). What a person picked or typed in the
  server's HTML before the field started is reported once as `valueChange`, with the
  reason `input`. Only there: elsewhere a value that differs from the markup's is
  the page's own, as Vue writes it. Custom elements report nothing, as for text.
  - What the browser makes of the default itself is no change: a color in small
    letters, a number moved into a range, a `<select>`'s first enabled option.
  - Field knows the server's control by its `id`, or by the label's. Where the control
    has an `id` of its own, and the label too or there is none, it says nothing: pass
    `controlId`. In a shadow root it always says nothing.
  - Vue writes the page's own `v-model` as it hydrates, as a person would. Where it
    differs from the server's HTML, Field can't tell it from a person's and reports it.
  - A controlled field shows a person's value until its owner has answered.
  - In a form it is reported too, and the form has it (#623).
  - Radios of one name can each have a controlled field. The one its owner holds
    writes itself as checked only after a picked one has asked (#623): the browser
    would uncheck that one.
  - A file input reports a file picked early too. Field writes no path to one, which
    the browser refuses: only an empty value, which takes the file away.
- **A hidden error is unlinked.** Screen readers read content an
  `aria-describedby` points at even when it is `hidden` (the virtual screen
  reader does), so the error leaves `aria-describedby` whenever Field hides
  it.

## Linking a fieldset

- **Legend.** The root's `aria-labelledby` is the legend's id while the
  legend is rendered, as UI SDK's. A `<legend>` that is the root's first
  child already names the set, natively and before scripts run, so the
  reference changes nothing there; it is what names the set when the legend
  is another element (a `div` styled as a heading). Keep a `<legend>` first
  where you can: only it exempts the controls inside it from a disabled
  set.
- **Description.** The root's `aria-describedby` is the description's id
  while it is rendered, so a screen reader reads it after the group's name
  as focus enters the set. A field's own description stays its own: the
  set's describes the set.
- **Only rendered parts are linked,** as in Field: the references come once
  the parts' elements attach, so server HTML has the ids but not the
  references, and the native legend names the set until then.
- **Ids.** The legend and the description keep an id the consumer gives
  them, and the references follow it; otherwise UniAria writes
  `<instance id>-legend` and `<instance id>-description`. Fieldset takes no
  `legendId` or `descriptionId` prop: no field refers to them.

## A disabled fieldset

HTML disables a form control inside a disabled `<fieldset>`, unless it is
inside that fieldset's first `<legend>` child: the browser stops input on
it, leaves it out of the tab order and of a native post, and Form doesn't
check it (Form spec, What a field checks). The browser does that only for
native controls (`input`, `button`, `select`, `textarea`); a custom widget
(a `role="option"` row, a `role="slider"` thumb) stays usable, and nothing
the design system reads changes. UniAria follows the same rule, as UI SDK
does, so its state agrees with the browser and its custom widgets are
disabled too:

- **The rule.** A behavior is disabled by a fieldset while a `<fieldset>`
  around the element it watches is `disabled` and the element isn't inside
  that fieldset's first-child `<legend>`. The fieldset is a Fieldset's root
  or the consumer's own `<fieldset disabled>`. Sets nest: a disabled set
  disables a set inside it, and what that one holds.
- **The element watched** is the behavior's root, else (Field without a
  root) its control. Menu watches its trigger, else its context target,
  else its popup (owner, 2026-12-08, #362): its root is the popup, which
  the consumer renders wherever it likes, often outside the set, while
  what a person opens it from is the trigger or the target. Watching the
  popup would let a press on a trigger inside a disabled set open the
  menu.
- **Followed live.** `createFieldsetDisabled(ctx, read)` in `dom/` (as UI
  SDK's `watchFieldsets`) checks the element's ancestors once it attaches,
  and observes them, up to the outermost fieldset, for a `disabled` that
  changes and for the element or a box around it moving into or out of a
  fieldset or its legend. A custom element moved elsewhere starts again,
  and checks again. A change is a store change of the behavior's own, so
  its parts update in the next flush, a microtask after the fieldset's
  `disabled` changed.
- **Not on the server.** Nothing knows the DOM before it attaches, so
  server HTML and the first render follow only the props. The browser
  already disables the native controls in a `<fieldset disabled>` before
  scripts run, and the state follows when the parts attach.
- **What follows** is what the behavior's own `isDisabled` does, unchanged
  per behavior: its public `isDisabled`, `data-disabled` on its parts,
  `aria-disabled` on a custom widget, refused presses, keys and actions,
  and no hover. The `isDisabled` prop isn't changed: a fieldset adds to
  it, as a form's `isDisabled` does (Form spec, What a bound field hands
  over). A field stays in Form's `handleSubmit` values, as any disabled
  field does (Form spec, The payload); a native post leaves its controls
  out.
- **A native control is the browser's.** The `disabled` a behavior writes
  on a native control (an input, a button, a hidden input or select it
  submits through) stays its own `isDisabled` or its form's: the set
  already disables a native control inside it, natively. A `disabled`
  UniAria wrote for the set would follow it only after its change, so a
  script that enables the set and then focuses or validates a field in
  the same task would find the control still disabled.

Built in two steps, each with its scenarios:

1. **Fieldset and the fields.** Fieldset, and Field, whose `isDisabled`
   follows the rule. Every field's disabled state is its Field's, so the
   fields built on Field follow it at once: TextField, NumberField,
   Select, Autocomplete, Combobox, TagField, Checkbox, Switch, Radio,
   CheckboxGroup, RadioGroup and Slider. A checkbox or a radio follows
   the set through its own Field, and its group's own `isDisabled` or its
   form's through the group; a radio on its own follows it too.
2. **The other controls.** Every other behavior with an `isDisabled` prop:
   Button and ToggleButton (and so the triggers composed from Button:
   Popover's, Dialog's and Menu's), Listbox, Tabs, Tree, TagGroup,
   Splitter, Disclosure, DisclosureGroup, MenuList, Menu, and TextInput and
   NumberInput used on their own. A control whose items are disabled with
   it (a listbox's options, a tab list's tabs) disables them as its
   `isDisabled` does. Toolbar has no `isDisabled`: the Buttons in it each
   follow the set. Tooltip doesn't follow it: a tooltip still opens on a
   disabled control (Tooltip spec). Form doesn't either: it is around its
   fields, not inside a set.

## Announcing the error

Resolved question 2. Cube UI Kit gives its message
`role="alert"`, so a new error is read out at once. Field keeps that behavior
but announces through the live announcer (`dom/announcer.ts`): an alert that
appears by losing `hidden` is announced unreliably. React Aria announces
nothing, and Lion makes the error a live region.

- When the error is shown, Field announces its text assertively, as
  `role="alert"` would.
- While the error stays shown, a change to its text is announced too, as an
  alert's would be. The consumer owns that text, so Field watches the error
  element for changes.
- An error already shown when the field starts isn't announced: nothing
  changed, and it is read when the control gets focus.
- Nothing is announced while the field is disabled (the error is hidden), or
  when the error part isn't rendered or is empty.
- A composer's own error (TagField's refusal, the TagField spec) comes
  ahead of the form's: the field is invalid, the error part shows it and
  `errorText` holds it, and Form's submit fails while it shows. Field
  announces it each time the composer gives a new one, a repeat included,
  and without an error part too.

## Character count

A count of the characters typed against a limit ("42 / 280") is a recipe,
as in UI SDK's docs, not a part (Resolved questions 3):

- **The limit** is the native `maxlength` on the input or the textarea, an
  attribute the consumer owns: the browser stops typing past it, and Form
  checks it (`tooLong`) when a script sets a longer value (Form spec, What
  a field checks).
- **The count** is the consumer's text in the field's description, kept
  current from the field's value: a selector on `value` in React and Vue
  (`useBehaviorState(field, (state) => state.value.length)`), which
  re-renders only when the length changes; `valuechange` on an element.
  The description is linked to the control, so a screen reader reads the
  count with the field's name when it gets focus.
- **Nothing is announced while typing,** as in UI SDK. A count that speaks
  near the limit is a later addition if it is asked for.

## Keyboard

Field and Fieldset handle no keys. The control keeps its own.

## ARIA and state attributes per state

| State                     | Part        | Attributes                                                                  |
| ------------------------- | ----------- | --------------------------------------------------------------------------- |
| idle, every part rendered | label       | `id`, `for="<control id>"`                                                  |
|                           | control     | `id`, `aria-labelledby="<label id>"`, `aria-describedby="<description id>"` |
|                           | description | `id`                                                                        |
|                           | error       | `id`, `hidden`                                                              |
| invalid                   | control     | + `aria-invalid="true"`; `aria-describedby="<description id> <error id>"`   |
|                           | error       | `hidden` removed                                                            |
|                           | every part  | + `data-invalid`                                                            |
| required                  | control     | + `aria-required="true"`                                                    |
|                           | every part  | + `data-required`                                                           |
| disabled                  | every part  | + `data-disabled`                                                           |
|                           | error       | `hidden`, and unlinked, even while invalid                                  |
| label is not a `label`    | label       | no `for`                                                                    |
| `describedBy="tip"`       | control     | `aria-describedby="<description id> [<error id>] tip"`                      |
| in a disabled fieldset    | every part  | + `data-disabled`, as disabled                                              |
|                           | error       | `hidden`, and unlinked, as disabled                                         |
| in its first-child legend | every part  | as outside the set: not disabled by it                                      |

Fieldset:

| State                        | Part        | Attributes                                                                           |
| ---------------------------- | ----------- | ------------------------------------------------------------------------------------ |
| idle, every part rendered    | root        | `aria-labelledby="<legend id>"`, `aria-describedby="<description id>"`               |
|                              | legend      | `id`                                                                                 |
|                              | description | `id`                                                                                 |
| disabled (`isDisabled`)      | root        | + `disabled`                                                                         |
|                              | every part  | + `data-disabled`                                                                    |
| inside a disabled fieldset   | every part  | + `data-disabled`; the root gets no `disabled`: the outer set disables what it holds |
| no legend, or no description | root        | no `aria-labelledby`, or no `aria-describedby`                                       |

## Focus

Field moves no focus. A click on a `label` focuses a control that can be
labelled natively. A component whose control can't be (Select's trigger)
handles label clicks itself, as React Aria does.

Fieldset moves no focus either: what happens to the focus on a control a
set disables is the browser's.

## Pointer and touch

None.

## Expected spoken output

Confirmed with `@guidepup/virtual-screen-reader` on this markup: a `label`,
an `input` control, a description "We never share it" and an error "Enter a
valid email".

| State                                                    | Spoken phrase for the control                                              |
| -------------------------------------------------------- | -------------------------------------------------------------------------- |
| label only                                               | `textbox, Email`                                                           |
| with the description                                     | `textbox, Email, We never share it`                                        |
| required                                                 | `textbox, Email, We never share it, required`                              |
| invalid                                                  | `textbox, Email, We never share it Enter a valid email, invalid`           |
| invalid and required                                     | `textbox, Email, We never share it Enter a valid email, invalid, required` |
| valid again                                              | `textbox, Email, We never share it`                                        |
| invalid and disabled (native `disabled` on the input)    | `textbox, Email, We never share it, disabled, invalid`                     |
| checkbox control "Accept terms", error "You must accept" | `checkbox, Accept terms, You must accept, not checked, invalid, required`  |
| `role="radiogroup"` control, `span` label "Plan"         | `radiogroup, Plan, invalid, required`                                      |

A `role="group"` control announces neither `invalid` nor `required`: ARIA
supports `aria-invalid` and `aria-required` on `radiogroup` but not on
`group`, and the virtual screen reader reads only `group, Shipping`. There the
error text in `aria-describedby` is all a screen reader user gets.
CheckboxGroup's spec decides whether that is enough.

Fieldset, confirmed with the virtual screen reader on a `<fieldset>` root,
a legend "Shipping address", a description "Where we send your order" and
a TextField "Street" inside:

| State                                                | Spoken phrase                                                                                                                  |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| the set, legend and description                      | `group, Shipping address, Where we send your order`                                                                            |
| the legend a `div`, not a `<legend>`                 | `group, Shipping address, Where we send your order`                                                                            |
| disabled                                             | `group, Shipping address, Where we send your order, disabled`                                                                  |
| the TextField in the disabled set                    | `textbox, Street`: the virtual screen reader reads no inherited `disabled`, which browsers expose and real screen readers read |
| a native `<input>` alone (Field) in the disabled set | `textbox, Street`, the same                                                                                                    |

## Adapter surface

```tsx
// React, around a native input
const email = useBehavior(field, { isInvalid: !!error, isRequired: true });
return (
  <div {...email.parts.root}>
    <label {...email.parts.label}>Email</label>
    <input {...email.parts.control} name="email" type="email" />
    <p {...email.parts.description}>We never share it</p>
    <p {...email.parts.error}>{error}</p>
  </div>
);
```

```html
<!-- Custom element -->
<uni-field required>
  <label data-element="Label">Email</label>
  <input data-element="Control" id="email" name="email" type="email" />
  <p data-element="Description">We never share it</p>
  <p data-element="Error">Enter a valid email</p>
</uni-field>
```

Element attributes: `invalid`, `required`, `disabled`, `labelled-by`,
`described-by`. There is no `control-id` or `label-element-type` attribute:
the control keeps its own `id`, and the element reads the label's tag. Set
`invalid` from the form's validation; the error stays hidden until then.

Composed into a UniAria input, Field's parts become the input's parts. TextField,
for example, has `root`, `label`, `input`, `description` and `error`, and
`input` is Field's `control`; it adds a `wrapper`, the box around the input.

Fieldset, around two TextFields, disabled while the billing address is the
shipping one; the checkbox in the legend stays enabled:

```tsx
// React
const billing = useBehavior(fieldset, { isDisabled: isSameAsShipping });
return (
  <fieldset {...billing.parts.root}>
    <legend {...billing.parts.legend}>
      Billing address
      <label>
        <input
          type="checkbox"
          checked={isSameAsShipping}
          onChange={(event) => setSameAsShipping(event.target.checked)}
        />
        Same as shipping
      </label>
    </legend>
    <p {...billing.parts.description}>Where we send the invoice</p>
    <Street name="billing-street" />
    <City name="billing-city" />
  </fieldset>
);
```

```html
<!-- Custom element -->
<uni-fieldset disabled>
  <fieldset data-uni="fieldset">
    <legend data-element="Legend">Billing address</legend>
    <p data-element="Description">Where we send the invoice</p>
    <uni-text-field name="billing-street">…</uni-text-field>
    <uni-text-field name="billing-city">…</uni-text-field>
  </fieldset>
</uni-fieldset>
```

Element attribute: `disabled`. A `disabled` the root `<fieldset>` carries in
the markup is read too, so `<fieldset disabled>` inside `<uni-fieldset>`
stays disabled. Named hooks: `useFieldset` and `useFieldsetState` from
`@uniaria/react/fieldset` and `@uniaria/vue/fieldset`; the element registers
from `@uniaria/elements/fieldset`.

## Mapping from Cube UI Kit

Cube UI Kit's inputs take `label`, `description`, `errorMessage`,
`isRequired`, `isInvalid` and `isDisabled` as props and render them through
`FieldWrapper`
(`references/cube-ui-kit/src/components/form/FieldWrapper/FieldWrapper.tsx`).

- Those props map to Field's parts and props. `id`, which UI Kit derives from
  the form field's name, maps to `controlId`.
- UI Kit shows `errorMessage` whenever it is set, so it passes
  `isInvalid: isInvalid || !!errorMessage`.
- The deprecated `message` becomes the description or the error.
- A tooltip's id goes into `describedBy`.
- `isValid`, `necessityIndicator`, `isOptional`, `labelPosition`,
  `labelTooltip`, `labelSuffix` and `extra` stay in UI Kit.
- **This fixes a gap.** UI Kit hands `description` and `errorMessage` to
  React Aria's `useTextField`, which points the input's `aria-describedby` at
  ids it generates, but `FieldWrapper` renders the description and the
  message without those ids. So today the input references elements that
  don't exist, descriptions are never announced, and errors reach screen
  readers only through the message's `role="alert"`. With Field the ids
  belong to the rendered parts.
- UI Kit has no fieldset and no character count. A form section with a
  heading becomes a Fieldset with that heading as its legend, and its
  `isDisabled` replaces passing `isDisabled` to each field.

## Deviations from the WAI-ARIA pattern

There is no field pattern, and the APG gives no guidance on errors: its
coverage report lists none for `aria-invalid`, `aria-errormessage` or
`aria-required`
(`references/aria-practices/content/about/coverage-and-quality/prop-coverage.csv`).
Field follows the names-and-descriptions practice: a visible native `label`
with `for`, and `aria-describedby` for descriptions. It differs from one APG
example:

- **The error goes in `aria-describedby`, not `aria-errormessage`.** The
  quantity spin button example
  (`references/aria-practices/content/patterns/spinbutton/examples/quantity-spinbutton.html`)
  links its errors with `aria-errormessage`, which screen readers don't read
  (see Summary). Like that example, Field removes `aria-invalid` when the
  value is valid instead of setting `"false"`.

Fieldset is HTML's own grouping, which no APG pattern covers, and adds
only the `aria-labelledby` and `aria-describedby` the names-and-descriptions
practice gives a group.

## Differences from UI SDK, React Aria and Cube UI Kit

For Fieldset, a disabled fieldset and the character count (Resolved
questions 3):

| Where                                    | UI SDK                                                              | React Aria                                                    | UI Kit             | UniAria                                                                                       |
| ---------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------ | --------------------------------------------------------------------------------------------- |
| A group of fields under a legend         | `fieldSet`: a `<fieldset>` with `legend` and `description` slots    | None (Spectrum 2's `FieldGroup` is an input's box, not a set) | None               | Fieldset (`fieldset`): a `<fieldset>` root with `legend` and `description` parts              |
| Its name                                 | `FieldSet`                                                          | —                                                             | —                  | `Fieldset`, after HTML's `<fieldset>`                                                         |
| Legends                                  | Every element that registers as one, by id                          | —                                                             | —                  | One `legend` part                                                                             |
| A legend that isn't a `<legend>`         | Names the set through `aria-labelledby`                             | —                                                             | —                  | The same                                                                                      |
| The set's description                    | A `FieldDescription` in the set, outside any field                  | —                                                             | —                  | A `description` part                                                                          |
| Disabling the set                        | `disabled`: the native `disabled`                                   | —                                                             | —                  | `isDisabled`: the native `disabled`                                                           |
| A disabled `<fieldset>` around a control | Every control follows it, except inside the first-child legend      | The browser's only                                            | The browser's only | Every field (step 1), then every control (step 2), except inside the first-child legend       |
| Found through                            | The DOM (`watchFieldsets`)                                          | —                                                             | —                  | The DOM (`createFieldsetDisabled`), so a plain `<fieldset disabled>` counts                   |
| A disabled field's value on submit       | Left out                                                            | —                                                             | Kept               | Kept in `handleSubmit`'s values, as any disabled field (Form spec); left out of a native post |
| `FieldGroup`                             | A `<div>` with no role and no state                                 | —                                                             | —                  | Not part: consumer markup                                                                     |
| Character count                          | A recipe: the length in the description, `maxLength` on the control | None                                                          | None               | The same recipe, the length from a selector or `valuechange`                                  |

## Resolved questions

Decided by @tenphi on 2026-10-15.

1. **Field is composed, not linked.** This changes decision 11, which named
   "a field and its control" as separate instances that find each other with
   `ctx.owner()`. UniAria inputs compose Field with `ctx.use()` instead, one
   instance, the way React Aria's `useTextField` calls `useField` and Cube UI
   Kit's inputs take their label as props. Every id is known in one
   `connect()`, so server HTML has the label's `for` and every `id`.
   `ctx.owner()` arrives with CheckboxGroup and RadioGroup, which do need
   separate instances.

   Composition is in the definition, so it holds in both adapters, and the
   conformance scenarios render one template through both.
   `<uni-text-input>` hosts its own label, description and error;
   `<uni-field>` is for native and third-party controls. With it comes a
   custom-element contract change: an element stops looking for parts at any
   nested UniAria element, not only at one of its own tag, and `<uni-field>`
   warns in development when it holds a UniAria input instead of a control.

2. **A new error is announced** through the live announcer, keeping Cube UI
   Kit's `role="alert"` behavior (see Announcing the error).

3. **Fieldset, a disabled fieldset and the character count** (owner,
   2026-12-08, #362: catch up with UI SDK's `fieldSet`, `fieldGroup` and
   its character count). Decided, as UI SDK does unless said:
   - **Fieldset is a definition of its own**, not markup guidance on
     Field: it writes the set's references to its legend and description,
     its native `disabled`, and `data-disabled` on its parts, and its
     public `isDisabled` says whether a set around it disables it. Each is
     state a design system and an app read, which markup alone can't give.
   - **Named after HTML's `<fieldset>`**: `fieldset`, `<uni-fieldset>`,
     `Fieldset`, by the naming order (root AGENTS.md, Component workflow):
     UniAria's `<Item>Group` names a widget whose value is its items, and a
     fieldset has no value, so HTML's name comes next. UI SDK's `FieldSet`
     and Base UI's `Fieldset` name the same thing.
   - **Its root is a `<fieldset>`,** as UI SDK's renders one: only a
     `<fieldset>` disables native controls and names itself from a legend
     before scripts run.
   - **One `legend` part.** UI SDK lists every element that registers as a
     legend; UniAria's parts are one element each, and one legend names a
     set. Like UI SDK's, it names the set through `aria-labelledby` too, so
     a legend that isn't a `<legend>` works.
   - **The set's `description` is a part of Fieldset,** directly in the
     set, as UI SDK's description outside any field: the root's
     `aria-describedby` points at it.
   - **No `labelledBy` or `describedBy`** on Fieldset, unlike Field: UI
     SDK has none, and nothing outside a set needs to name or describe it.
     They can come later without a change to what is there.
   - **A disabled fieldset disables every field and control in it**, as
     UI SDK's do, by the browser's rule: any disabled `<fieldset>` around
     it, except inside that set's first-child `<legend>`. React Aria and UI
     Kit leave it to the browser, which disables native controls only, so
     custom widgets stayed usable and `data-disabled` styles stayed off.
     This reverses the note in Checkbox's, Switch's and RadioGroup's "Not
     part" and settles Toolbar's Resolved questions 5 for a fieldset (Changes
     to other specs).
   - **Found through the DOM,** by a watcher on the element's ancestors
     (UI SDK's `watchFieldsets`), not through an inherited link from
     Fieldset: it covers a plain `<fieldset disabled>` and moves, and it
     agrees with what the browser disables and Form bars. The cost is the
     server and the first render, which follow only the props: the native
     controls are disabled there already, and the state follows once the
     parts attach.
   - **Two steps.** Step 1 is Fieldset and Field, which carries every field
     (their disabled state is Field's). Step 2 is the other controls, one
     `isDisabled` reader each, through the same `dom/` helper.
   - **The root's native `disabled` only for its own `isDisabled`;**
     `data-disabled` and the public `isDisabled` also while a set around it
     disables it, as UI SDK's `inherited`.
   - **No `disabled` written on a native control for a set,** as UI SDK's
     input writes none: the browser disables it already, and at once when
     the set is enabled again, where a `disabled` UniAria wrote would stay
     until its watcher runs, a microtask later, and a field enabled and
     then focused or validated in one task would stay barred. A screen
     reader that reads only the control's own attribute, as the virtual
     one does, hears no "disabled" on it; browsers expose the inherited
     state, and real screen readers read it.
   - **The element reads a `disabled` on its root's markup** (`adopt` from
     the root's `disabled` property): `<fieldset disabled>` is how a person
     writes a disabled set, and the binder would otherwise remove it.
   - **FieldGroup is not part.** UI SDK's is a `<div>` with no role and no
     state, to lay fields out, and laying out is the consumer's: a
     definition with nothing to do would only add a marker.
   - **The character count is a recipe,** as in UI SDK's docs: `maxlength`
     on the control and the count in the description. No reference has a
     count part, and a description linked to the control is read when it
     gets focus. In React and Vue the count reads the value through a
     selector, which re-renders only when the length changes.
   - **The agent bridge doesn't list a fieldset** (`isShown: () => false`),
     as UI SDK's: its fields are listed, each disabled as the bridge
     already finds a control in a disabled fieldset.

## Changes to other specs

On 2026-12-08 (owner, #362), with Resolved questions 3:

- **Checkbox**, its "Not part" entry on a disabled `<fieldset>`: the
  checkbox follows it now, through its Field; Switch and RadioGroup refer
  to that entry.
- **Toolbar**, Resolved questions 5: a disabled `<fieldset>` around a
  toolbar disables its Buttons and ToggleButtons, each on its own, in step
  2 of [A disabled fieldset](#a-disabled-fieldset); `isDisabled` on the
  toolbar stays a later decision.
- **The root AGENTS.md** lists Fieldset in the roadmap.

## Open questions

None.
