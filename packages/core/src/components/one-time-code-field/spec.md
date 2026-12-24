# OneTimeCodeField spec

Status: approved by @tenphi on 2026-12-24

## Summary

A field for a short code from a message or an app: "Enter the 6 digits we sent you".
A person sees one box, a slot, for each character. Underneath is **one native
input**, so typing, pasting, autofill and password managers work as in any text
field.

- **WAI-ARIA pattern:** none. A native text field needs none.
- **Builds on:** Field and TextInput with `ctx.use()`, and `inputHints()`.
- **Owner:** none.
- **Custom element:** yes, `<uni-one-time-code-field>`, hosting consumer markup.
- **Level:** a field, with a form value.

### Why one input

What screen readers say while a person types 4, 8 and 2
([run 1](https://github.com/tenphi/uniaria/actions/runs/51630235096)):

| Markup        | NVDA                                                                          | VoiceOver                                               |
| ------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------- |
| **One input** | 4. 8. 2                                                                       | 4. 8, 48. 2, 482                                        |
| Six inputs    | 4, Digit 2 of 6, edit, blank. 8, Digit 3 of 6, edit, blank. 2, Digit 4 of 6 … | Digit 2 of 6 edit text, 4. Digit 3 of 6 edit text, 8. … |

Phones fill one input from a message
([web.dev](https://web.dev/articles/sms-otp-form)). Reports about six inputs
disagree with each other. UI SDK and `input-otp` use one input too. Base UI, Radix
and Zag use one for each character.

### What goes wrong by hand

Probed in Chromium:

- `maxlength="6"` cuts a pasted "482-915" to "482-91".
- `type="number"` loses the leading zero, and is empty after an "e".
- In a right-to-left page the slots run backwards.
- In forced colors the hidden text of the input shows over the slots.
- A check in `beforeinput` misses text from an input method: it can't be cancelled.

### No OneTimeCodeInput

TextInput, NumberInput and DateInput exist without a label because other components
are built from them. Nothing is built from a code input. For a code without a
visible label, leave the `label` part out and use `labelledBy`.

### Not part of it

- **Reading the message by script** (the WebOTP API). Only Chromium has it. The docs
  show it with `value`.
- **Making room for a password manager's button** over the last slot. Later, if
  somebody needs it.
- **Sending a new code,** and its countdown. The app's.

## Anatomy

| Part                          | Element             | Attributes UniAria owns                                                                                                                                                           | Notes                                                                                        |
| ----------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| root                          | any; usually `div`  | state attributes                                                                                                                                                                  | Around the others.                                                                           |
| label                         | `label`             | Field's                                                                                                                                                                           |                                                                                              |
| wrapper                       | any; usually `div`  | `dir="ltr"` (unless it has one), state attributes                                                                                                                                 | The box around the input and the slots. Give it `position: relative`.                        |
| input                         | `input`             | Field's and TextInput's, `autocomplete="one-time-code"`, `inputmode`, `autocapitalize`, `autocorrect`, `spellcheck`, and the inline styles of [Hiding the text](#hiding-the-text) | Lies over the slots. Your own `autocomplete` or `inputmode`, written after the spread, wins. |
| slot                          | any; usually `span` | `aria-hidden="true"`, state attributes; **element-owned content**: its character                                                                                                  | An item part. Its key is its index, from `"0"`. Render `length` of them.                     |
| description, error, errorText | any                 | Field's                                                                                                                                                                           | Optional.                                                                                    |

A separator between slots is your own markup, with `aria-hidden="true"`.

## Props

Field's (`name`, `isRequired`, `isInvalid`, `validate`, …), `isDisabled`,
`isReadOnly`, and:

| Prop                   | Type                                   | Default    | Bindable | Change event  | Notes                                                                                |
| ---------------------- | -------------------------------------- | ---------- | -------- | ------------- | ------------------------------------------------------------------------------------ |
| value                  | `string`                               | `''`       | yes      | `valueChange` | What is typed so far, without spaces and dashes: `"482"`.                            |
| length                 | `number`                               | `6`        | no       | —             | How many characters the code has.                                                    |
| characters             | `'digits' \| 'alphanumeric' \| RegExp` | `'digits'` | no       | —             | Which ones it takes. A `RegExp` is tested on each character, and is a property only. |
| shouldSubmitOnComplete | `boolean`                              | `false`    | no       | —             | [Submitting by itself](#submitting-by-itself). Attribute `submit-on-complete`.       |

`inputmode` is `numeric` for digits, else `text`.

Decided by the coordinating session, delegated by @tenphi on 2026-12-24:

- **A value from props** is read as a pasted code is: without spaces and dashes, only
  characters the field takes, at most `length` of them. It is shown and in the public
  state so, with no event.
- **`characters` changed later** is not a promise. Mount a second field instead.

There is no prop for a hidden code: give the input `type="password"`, and the slots
show "•". The slots follow a `type` that changes later, as with a "Show code" button
(decided by the coordinating session, as above). Both readers then keep the digits to themselves. That is for a PIN: whether a
phone still offers a code from a message there is not tested.

## Events

| Event           | Detail    | When                                                                                |
| --------------- | --------- | ----------------------------------------------------------------------------------- |
| `valueChange`   | `string`  | The code changed. `details.cancel()` refuses it, as in TextField.                   |
| `valueComplete` | `string`  | A person filled the code ([When the code is complete](#when-the-code-is-complete)). |
| `focusChange`   | `boolean` | TextField's.                                                                        |

## Typing and pasting

- **A typed character** that `characters` doesn't take changes nothing.
- **Pasted text loses its spaces and dashes.** "482-915" is `482915`.
- **Pasted text with anything else is refused whole.** Taking only the digits of "Code
  2 of 3: 482915" would give a wrong code.
- **Digits of another script** become plain ones: "٤٨٢" is `482`.
- **A whole code** pasted or filled in replaces everything, wherever the caret is.
- **A character is inserted** while there is room, and **replaces the next one** once
  the code is full. At the end of a full code it does nothing.
- **An input method** keeps its text until it is done, and the code is cleaned then.

All of it works from the `input` event. So it needs no `keydown`, which Android's
keyboards don't send in a usable way.

## The caret

The caret stays the browser's, and the slots show where it is.

- **A press on a slot** puts it before that character, or after the last one.
- **Arrows, Home, End, Backspace and Delete** work as in any text field.
- **Tab into the field** selects the whole code, as the browser does. Where the browser
  puts a caret back instead, as WebKit can, the field selects it. Typing
  replaces it.

`input-otp` and UI SDK select the character under the caret instead. NVDA then adds
to every key: "5, selected", "1, selected", "9, selected" (run 1). With a plain
caret it says "5", "1".

## When the code is complete

`valueComplete` is reported when a person's edit **fills the last empty slot**, or
**replaces the whole code at once** (a paste, autofill). After `valueChange`.

| What happens                                       | Reported?                                    |
| -------------------------------------------------- | -------------------------------------------- |
| One digit corrected in a full code                 | No. A second one may be wrong too.           |
| A digit deleted, and one typed in its place        | Yes, the code is full again.                 |
| Another code pasted over a full one                | Yes.                                         |
| The same code pasted again                         | No, nothing changed.                         |
| A value from props, a form's `setValue()` or reset | No.                                          |
| A code typed before the page was interactive       | No, but `valueChange` is.                    |
| An agent's `setValue`                              | Yes, but the form isn't submitted by itself. |
| A change the app cancelled                         | No.                                          |
| A change the owner of `value` answers later        | Yes, at once, with what was typed.           |

## Submitting by itself

With `shouldSubmitOnComplete`, a complete code submits the field's form, as Enter
does. It comes after `valueComplete`.

- **Outside a form** it does nothing.
- **The form's checks run,** as for any submit. A field that is still invalid
  because of the last code submits the new one.
- **The same code is never sent twice by itself.** To try again, press Enter or the
  button.
- **While the form is submitting,** Form ignores another submit.
- **Enter right after it does nothing** for one second, while the code is the same.
  People press Enter out of habit, and a code works only once. Form ignores that
  submit anyway; a plain `<form>` wouldn't.

## Errors

- **A code that isn't full** is invalid in a Form: "Use at least 6 characters", from
  the form's messages.
- **A wrong code stays,** as in any field. To clear it, set `value` to `''` first and
  the error after, since a change clears an error. Focus stays in the field.
- Both readers say the error in both cases, and then the next digit.

## Hiding the text

The input lies over the slots, and nothing it draws may show. This works without the
default styles. All of it was measured in Chromium, with a field the browser really
filled.

| What the browser draws           | What hides it                                                                                      | Where            |
| -------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------- |
| The text and the caret           | Transparent `color`, `-webkit-text-fill-color` and `caret-color`; no background, border or outline | inline           |
| The text in forced colors        | `forced-color-adjust: none`                                                                        | inline           |
| The color of an autofilled field | A transition of the background that never ends; and the filled code is written again               | inline, a script |
| The selection                    | A transparent `::selection`                                                                        | the stylesheet   |
| The selection in forced colors   | `opacity: 0`, in that mode only: the browser draws selected text in a solid color there            | the stylesheet   |

- **Inline styles** yield to an inline value of yours.
- **The stylesheet** goes in an anonymous `@layer`, while a code field has text or
  focus.
- **Autofill needs both halves.** The browser's own color is `!important`, so no rule
  beats it. The transition holds it back, but a page that switches all transitions off
  loses that. Writing the code again ends the autofilled state, and the color with it.
- **`font-size: 16px`,** since iOS zooms into a smaller field.
- **No `opacity: 0` otherwise:** iOS then offers no paste menu.

**Not measured:** Safari's and Firefox's autofill colors, and the preview Chromium shows
while a person chooses what to fill in. The two iOS lines come from the source code of
`input-otp` and UI SDK.

## Public state

TextField's, and `isComplete`. The slots need no state: UniAria writes each
character into its slot, so typing renders nothing.

## Styling tokens

TextField's on every part, and:

| Token           | On         | Meaning                                                                        |
| --------------- | ---------- | ------------------------------------------------------------------------------ |
| `data-complete` | every part | Every slot is filled.                                                          |
| `data-filled`   | a slot     | It has a character.                                                            |
| `data-focused`  | a slot     | Typing goes here. Draw a caret where it isn't filled. The last one, when full. |
| `data-selected` | a slot     | It is in the selection.                                                        |

## Expected spoken output

Heard on plain HTML with this markup (run 1):

| Step               | VoiceOver                                          | NVDA                                                  |
| ------------------ | -------------------------------------------------- | ----------------------------------------------------- |
| Tab into the field | Security code 6 digits from the message edit text  | Security code, edit, 6 digits from the message, blank |
| A digit            | 8. 48                                              | 8                                                     |
| Arrow Left         | 5                                                  | 5                                                     |
| A wrong code       | That code is wrong.                                | That code is wrong.                                   |
| `type="password"`  | Security code … secure text field; digits: nothing | Security code, edit, protected …; digits: "star"      |

**Not tested:** iOS, Android, Safari, and real password managers. What this spec says
about them comes from the sources it names, and from UI SDK's code.

## The rest

- **Server HTML:** the input lies over empty slots and shows its own text; the slots
  take it over once the page is interactive. In React and Vue the HTML has the layout,
  with `color: inherit`, and the hints (`autocomplete`, `inputmode`, `dir` and the like).
  What hides the text, the caret and the outline comes once live. Decided by the
  coordinating session, delegated by @tenphi on 2026-12-24: anyone's own CSS gets the
  final layout from the start, and a phone offers the code before the scripts run.
- **Custom elements** have only the page's markup until they are defined: the default
  styles lay the input over the slots, the docs give the same as a snippet, and their
  markup has `autocomplete="one-time-code"` and `inputmode="numeric"`.
- **Idle cost:** none. It follows the selection only while focused.
- **Agent bridge:** kind `otp-input`, UI SDK's name. Actions: `setValue` and `clear`.
  An agent can fill in the code, but never sees it: the bridge already hides every
  one-time code.
- **Default styles:** boxes for the slots, a caret in the empty one, which doesn't
  blink with reduced motion.

## Deviations from the WAI-ARIA pattern

None: there is no pattern.

## Changes outside this spec

- **None in TextInput or Field.** The field answers TextInput as an owner of its
  value does, which NumberField does already. If building it shows a need, it comes
  back here first.

## Build steps

One step, in two pull requests: the scenarios, then the component with its docs and
styles. It depends on none of the other small components.

## Compared

| Topic                                | UniAria       | UI SDK              | `input-otp`         | Base UI             |
| ------------------------------------ | ------------- | ------------------- | ------------------- | ------------------- |
| Inputs                               | one           | one                 | one                 | one per character   |
| Caret                                | the browser's | selects a character | selects a character | selects a character |
| "482-915" pasted                     | works         | works               | with a function     | works               |
| Complete after a correction in place | no            | yes                 | no                  | no                  |
| Submits by itself                    | opt-in        | no                  | no                  | opt-in              |
| Renders while typing                 | none          | yes                 | yes                 | yes                 |

Cube UI Kit has none.

## Resolved questions

Decided by @tenphi on 2026-12-24, all as recommended (✅):

1. **What is it called?**
   - ✅ (a) `OneTimeCodeField`, `<uni-one-time-code-field>`.
   - (b) `CodeField`.
   - (c) `OTPField`, as Base UI.
   - Why (a): it is HTML's own name (`autocomplete="one-time-code"`). (b) is
     shorter, but can be taken for a field for source code. (c) is an abbreviation
     that only developers know.
2. **Can a full code submit its form by itself?**
   - ✅ (a) Yes, with a prop that is off by default.
   - (b) No. The app does it in `onValueComplete`.
   - Why (a): people ask for it, and by hand it also submits after a reset, or
     twice. Off by default, because a page that acts while you type surprises people.
