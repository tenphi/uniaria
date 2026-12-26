/**
 * OneTimeCodeField, from the approved spec (`./spec.md`): a code shown as a
 * slot for each character, over one native input that a person types, pastes
 * and autofills. TextField without its clear button and textarea: Field for
 * the labelling and TextInput for the text, and on top of them
 *
 * - each edit cleaned as it arrives, on `input` alone, since Android's
 *   keyboards send no usable `keydown` and a composition can't be prevented
 *   (`./code.ts`). A composition that isn't a code yet waits for its end;
 * - the slots, written by UniAria, with the caret and the selection mirrored
 *   on them, so typing renders nothing;
 * - `valueComplete` for a code a person filled in, and submitting the form with
 *   it, once per code.
 */

import {
  changeOf,
  isComposing as isComposingKey,
  isDevelopmentMode,
  mergeHandlers,
  partEffect,
  partElement,
  warn,
} from '../../dom';
import type { DomItemPartProps, DomPartProps } from '../../dom';
import { onFormReset } from '../../dom/form-reset';
import { isPutBack } from '../../dom/restored';
import { createOwnAttributes } from '../../dom/own-attributes';
import type { ChangeDetails, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { formFieldProps, heldReader, readFormProps } from '../field/binding';
import {
  labelControl,
  labellingProps,
  nativelyDisabled,
  validityProps,
} from '../field/labelling';
import { checkControl } from '../form/constraints';
import { formLink } from '../form/link';
import type { Name } from '../form/values';
import { passProps } from '../pass-props';
import { textInput } from '../text-input/text-input';
import type { CodeCharacters, Range } from './code';
import { codeOf, editCode, holdsCode } from './code';
import { COVERED, INPUT_BASE, WRAPPER_BASE } from './overlay';
import { defaultButton } from './submit';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** How long Enter does nothing after the field sent the code by itself. */
const ENTER_PAUSE = 1000;

/** A slot's key as its index; -1 for any other key. */
const indexOf = (key: string): number =>
  /^(0|[1-9]\d*)$/.test(key) ? Number(key) : -1;

/** What the input asks the browser for, with its `inputmode`. */
const HINTS = {
  autocomplete: 'one-time-code',
  autocapitalize: 'none',
  autocorrect: 'off',
  spellcheck: 'false',
};

const sameRange = (a: Range, b: Range) =>
  a.start === b.start && a.end === b.end;

export const oneTimeCodeField = defineBehavior({
  name: 'one-time-code-field',
  parts: [
    'root',
    'label',
    'wrapper',
    'input',
    'description',
    'error',
    'errorText',
  ],
  itemParts: ['slot'],
  links: [formLink],
  props: {
    // The markup's code, and not the input's current text as TextField's: the
    // browser may have put a spent code back (#647).
    value: bindable('', { adopt: { part: 'input', property: 'defaultValue' } }),
    length: prop(6),
    characters: prop<CodeCharacters>('digits', { type: 'string' }),
    shouldSubmitOnComplete: prop(false, { attribute: 'submit-on-complete' }),
    isDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    ...validityProps,
    // Field's `controlId`: the input's id where it has none of its own.
    inputId: prop<string | undefined>(undefined, {
      attribute: false,
      idOf: 'input',
    }),
    ...labellingProps('label'),
    ...formFieldProps,
    // The element reads the name from the input's (Form spec).
    name: prop<Name | undefined>(undefined, {
      type: 'string',
      adopt: { part: 'input', attribute: 'name' },
    }),
  },
  events: {
    valueComplete: event<string>({ hasDetails: true }),
    focusChange: event<boolean>(),
  },
  setup(ctx) {
    const { props } = ctx;
    const inputOf = () => partElement(ctx, 'input') as HTMLInputElement | null;
    const length = () => {
      const count = Math.floor(props.length());
      return count > 0 ? count : 6;
    };
    const characters = () => props.characters();
    const clean = (text: unknown) =>
      text === null || text === undefined
        ? ''
        : codeOf(String(text), characters(), length());
    /** The code: a value from outside is shown as the code it holds. */
    const code = ctx.memo(
      () => [props.value.get(), characters(), length()] as const,
      (raw, _characters, _length): string => clean(raw),
    );

    // A code is spent once it is sent: one that the browser puts back after
    // Back is dropped (#647). Before anything reads the input.
    let isFirst = true;
    ctx.effect(() => {
      const input = inputOf();
      if (!isFirst || !input) return;
      isFirst = false;
      const { value, defaultValue } = input;
      if (value !== defaultValue && isPutBack(input))
        input.value = defaultValue;
    });

    const labelling = labelControl(ctx, {
      control: 'input',
      controlId: props.inputId,
    });

    // A code typed or filled in before the instance started may still have its
    // spaces and dashes: cleaned before TextInput takes it as typed.
    ctx.effect(() => {
      const input = inputOf();
      if (!input) return;
      const held = clean(input.value);
      if (held !== input.value) input.value = held;
    });

    // Whether it got focus and nobody typed or pressed since.
    let isEntered = false;
    // What the edit being handled did, for `valueComplete` once it is done. A
    // code typed before the start is a change too, but in no edit: kept, it
    // would be reported with the next key.
    let isEditing = false;
    let isWhole = false;
    let filled: { value: string; details: ChangeDetails } | undefined;
    /** What a whole code took the place of: the same again is no new one. */
    let former: string | undefined;
    let lastDetails: ChangeDetails | undefined;
    /**
     * A code typed over a full one, from the first slot on: the code before,
     * the slot that comes next, and what the last edit left. The edits count,
     * not the changes, since a digit may equal the old one.
     */
    let retyped:
      | { readonly from: string; readonly next: number; readonly text: string }
      | undefined;
    /**
     * The code before an input method began, and what it made of it since: its
     * own text is on screen until it is done. And where it began.
     */
    let composed: string | undefined;
    let composition:
      | {
          readonly code: string;
          readonly selection: Range;
          isReported: boolean;
        }
      | undefined;
    /** WebKit takes an input method's text out before it writes the final one. */
    let isSwapping = false;
    /**
     * Whether what comes in goes on with the count: an input method's text only
     * where it began at the next slot.
     */
    const isCounting = () =>
      retyped !== undefined &&
      (!composition ||
        (retyped.text === composition.code &&
          retyped.next === composition.selection.start));
    const text = ctx.use(
      textInput,
      passProps(props, [], {
        get value() {
          return code();
        },
        onValueChange: (typed: string, details: ChangeDetails) => {
          const next = clean(typed);
          // An input method's text that is no code yet waits for its end:
          // TextInput keeps it on screen.
          if (text.api.isComposing() && next !== typed) return;
          // Taken out only to be put in again (WebKit).
          if (isSwapping) return;
          // What the person saw, which an owner may not have answered yet.
          const before = composed ?? shown();
          if (next === before) return;
          props.value.set(next, details);
          if (details.isCanceled) {
            isWhole = false;
            former = retyped = undefined;
            return;
          }
          lastDetails = details;
          if (composed !== undefined) composed = next;
          if (!isEditing || next.length !== length()) return;
          // A digit corrected in a full code isn't the end of it: the next
          // one may be wrong too. Nor is one put back while a code is typed over
          // another.
          if (isWhole || (before.length < length() && !isCounting())) {
            filled = { value: next, details };
          }
        },
        // The field's own, or its form's.
        get isDisabled() {
          return labelling.api.isDisabled();
        },
        get isReadOnly() {
          return labelling.api.isReadOnly();
        },
        onFocusChange: (isFocused: boolean) => {
          isEntered = isFocused;
          ctx.emit('focusChange', isFocused);
        },
      }),
      { parts: { root: 'input' } },
    );
    /** What the slots show: what is typed, before an owner answers too. */
    const shown = ctx.memo(
      () => [text.api.text(), characters(), length()] as const,
      (raw, _characters, _length): string => clean(raw),
    );

    // The caret and the selection, mirrored while the input has focus.
    const selection = ctx.state<Range>({ start: 0, end: 0 });
    const readSelection = () => {
      const input = inputOf();
      if (!input) return;
      const next = {
        start: input.selectionStart ?? 0,
        end: input.selectionEnd ?? 0,
      };
      if (!sameRange(selection.get(), next)) selection.set(next);
    };
    partEffect(
      ctx,
      'input',
      (input) => {
        const doc = input.ownerDocument;
        const onSelection = () => ctx.batch(readSelection);
        onSelection();
        // On the document in every engine; newer ones send it to the input,
        // whence it gets here too.
        doc.addEventListener('selectionchange', onSelection, true);
        return () =>
          doc.removeEventListener('selectionchange', onSelection, true);
      },
      () => text.state().isFocused,
    );

    // The browser tells nothing when a script empties a focused input.
    ctx.watch(shown, () => {
      ctx.afterFlush(() => {
        if (text.state().isFocused) ctx.batch(readSelection);
      });
    });
    // Emptied by the app while an input method composes: its text goes too, or
    // the next key would bring the old code back.
    ctx.watch(code, (next) => {
      if (next !== '' || !text.api.isComposing()) return;
      composed = '';
      text.api.changeText('', changeOf('clear'));
    });

    // `type="password"` hides the code, in the slots too.
    const isMasked = ctx.state(false);
    partEffect(ctx, 'input', (element) => {
      const input = element as HTMLInputElement;
      const read = () => isMasked.set(input.type === 'password');
      read();
      const View = input.ownerDocument.defaultView;
      const observer = View && new View.MutationObserver(() => ctx.batch(read));
      observer?.observe(input, { attributeFilter: ['type'] });
      return () => observer?.disconnect();
    });
    // The consumer's own hints and inline styles win.
    const inputHints = createOwnAttributes(ctx, 'input', [
      ...Object.keys(HINTS),
      'inputmode',
    ]);
    const wrapperHints = createOwnAttributes(ctx, 'wrapper', ['dir']);
    // From the start on, the slots show the code and the input hides it. It
    // stays so: what a stopped field left on an element is still UniAria's.
    const isLive = ctx.state(false);
    ctx.effect(() => isLive.set(true));
    // In a form, the form holds the value (Form spec, Field binds), and a
    // code that isn't full is too short.
    text.api.ownedBy(() => labelling.api.hasOwner());
    text.api.forgetRestored();
    labelling.api.bindValue({
      value: props.value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      toForm: clean,
      toField: clean,
      kind: 'text',
      defaultTrigger: 'blur',
      isFocusWithin: () => text.state().isFocused,
      check: (value) => {
        const input = inputOf();
        const current = clean(value);
        if (!input || current === '') return null;
        return current.length < length()
          ? { key: 'tooShort', message: '', min: length() }
          : checkControl(input, current);
      },
      // A code typed before the element upgraded, restored by the browser,
      // or typed before the field found its form.
      readControl: heldReader(
        ctx,
        'input',
        (element) => {
          const input = element as HTMLInputElement;
          return {
            value: clean(input.value),
            ownDefault: clean(input.defaultValue),
          };
        },
        () => clean(props.value.getDefault()),
      ),
    });

    // Submitting by itself (spec): a code is sent once, a moment after it is
    // complete, so an owner that renders holds it by then, or its own form of it.
    let sent: { code: string; at: number } | undefined;
    /** Every code sent so far: none goes twice by itself. */
    const sentCodes = new Set<string>();
    let sending: ReturnType<typeof setTimeout> | undefined;
    const isSubmitting = () =>
      (
        ctx.link(formLink)?.instance.getState() as
          { readonly isSubmitting?: boolean } | undefined
      )?.isSubmitting === true;

    // The input's form, whose submits and resets are heard. One named by the
    // input's `form` attribute may render later, or be replaced, and the
    // browser tells nobody: it is looked up again where it matters.
    let initial: string | undefined;
    let heard: { form: HTMLFormElement; stop: () => void } | undefined;
    const followForm = () => {
      const form = inputOf()?.form;
      if (form === heard?.form) return;
      heard?.stop();
      heard = undefined;
      if (!form) return;
      const onSubmit = () => {
        if (shown().length === length() && !isSubmitting()) {
          sentCodes.add(shown());
        }
      };
      form.addEventListener('submit', onSubmit, true);
      // Form reset goes back to the default, as TextField's does.
      const stopReset = onFormReset(form, (resetEvent) => {
        sent = undefined;
        sentCodes.clear();
        props.value.reset({
          readDefault: clean,
          fallback: initial,
          change: changeOf('reset', resetEvent),
        });
      });
      heard = {
        form,
        stop: () => {
          form.removeEventListener('submit', onSubmit, true);
          stopReset();
        },
      };
    };
    partEffect(ctx, 'input', () => {
      initial ??= props.value.get();
      followForm();
      return () => {
        heard?.stop();
        heard = undefined;
      };
    });
    /**
     * Submits as Enter does: a click on the form's first submit button, or
     * nothing at all while that is disabled. A button that prevents its click,
     * as a pending one does, sends nothing. Not while the form is submitting,
     * which ignores another. A code counts as sent once the form's `submit`
     * event came with it, whoever submitted: not where the button or the
     * browser's own validation stopped it, and also where a password manager
     * was faster.
     */
    const submit = () => {
      const input = inputOf();
      const form = input?.form;
      const view = input?.ownerDocument.defaultView;
      const current = shown();
      if (!form || !view || current.length !== length()) return;
      followForm();
      if (sentCodes.has(current)) return;
      if (labelling.api.isDisabled() || labelling.api.isReadOnly()) return;
      const button = defaultButton(form);
      if (button?.matches(':disabled')) return;
      if (isSubmitting()) return;
      if (button) {
        button.dispatchEvent(
          new view.MouseEvent('click', {
            bubbles: true,
            cancelable: true,
            composed: true,
            view,
          }),
        );
      } else {
        // From the prototype: a control named `requestSubmit` shadows it.
        view.HTMLFormElement.prototype.requestSubmit.call(form);
      }
      if (sentCodes.has(current)) {
        sent = { code: current, at: view.performance.now() };
      }
    };
    const send = () => {
      clearTimeout(sending);
      sending = setTimeout(() => {
        sending = undefined;
        submit();
      });
    };
    ctx.effect(() => () => {
      clearTimeout(sending);
      sending = undefined;
    });
    /** Reports a code that was filled, once the edit is done. */
    const settle = (maySend: boolean) => {
      // A code typed over another may end in the old one's last digit, which
      // changes nothing: it is new all the same. So is one that an input method
      // put in as it composed.
      if (
        !filled &&
        isWhole &&
        lastDetails &&
        former !== undefined &&
        former !== shown() &&
        shown().length === length()
      ) {
        filled = { value: shown(), details: lastDetails };
      }
      const done = filled;
      filled = former = undefined;
      isEditing = isWhole = false;
      if (!done) return;
      if (composition) composition.isReported = true;
      followForm();
      const isHeld = code() === done.value;
      ctx.emit('valueComplete', done.value, done.details);
      // Emptied by the one who heard it, before TextInput showed the value.
      if (isHeld && code() !== done.value) text.api.revert();
      if (maySend && props.shouldSubmitOnComplete()) send();
    };
    const onKeyDown = (keyEvent: KeyboardEvent) => {
      isEntered = false;
      if (keyEvent.key !== 'Enter' || keyEvent.defaultPrevented) return;
      if (isComposingKey(keyEvent)) return;
      const now = keyEvent.view?.performance.now() ?? 0;
      if (sent && sent.code === shown() && now - sent.at < ENTER_PAUSE) {
        // Pressed out of habit: the code is on its way, and works once.
        keyEvent.preventDefault();
      } else if (sending !== undefined) {
        // Enter is the submit that waits, a moment early.
        clearTimeout(sending);
        sending = undefined;
        // Sent before: Enter is how a person sends it again.
        if (sentCodes.has(shown())) return;
        keyEvent.preventDefault();
        submit();
      }
    };

    // Tab selects the whole code, as in any text field, and WebKit doesn't
    // always: it may put a caret back that a script or an earlier visit left.
    // The Tab that came here is released here.
    const onKeyUp = (keyEvent: KeyboardEvent) => {
      const input = inputOf();
      if (keyEvent.key !== 'Tab' || !isEntered || !input) return;
      isEntered = false;
      if (input.selectionStart === input.selectionEnd) input.select();
      readSelection();
    };

    // What an edit replaces, heard from the browser itself: React's
    // `onBeforeInput` is another event. Without one, as for the text an
    // extension inserts with `execCommand()`, it is the selection last seen.
    let replaced: Range | 'unknown' | undefined;
    partEffect(ctx, 'input', (element) => {
      const input = element as HTMLInputElement;
      const onBeforeInput = (inputEvent: Event) => {
        const { inputType } = inputEvent as InputEvent;
        // What is dropped may land anywhere.
        replaced =
          inputType === 'insertFromDrop'
            ? 'unknown'
            : {
                start: input.selectionStart ?? 0,
                end: input.selectionEnd ?? 0,
              };
      };
      input.addEventListener('beforeinput', onBeforeInput);
      return () => input.removeEventListener('beforeinput', onBeforeInput);
    });
    // Each edit, cleaned in the element before TextInput reads it.
    const cleanEdit = (
      input: HTMLInputElement,
      before: string,
      over: Range | undefined,
      /** The code before all of the edit, where that took several steps. */
      origin = before,
    ) => {
      const edit = editCode(
        before,
        input.value,
        // Dropped text stays selected: its end.
        input.selectionEnd ?? input.value.length,
        characters(),
        length(),
        over,
      );
      if (!edit.isRefused) {
        isWhole = edit.isWhole;
        former = isWhole ? origin : undefined;
        const { from, selection: at } = edit;
        // What another hand wrote since ends the count, and so does an edit
        // elsewhere. One that takes the last digits back moves it back, and
        // one that changes nothing leaves it.
        const open = retyped?.text === origin ? retyped : undefined;
        const gone = origin.length - edit.text.length;
        const isInserted = at.end > from;
        const isFull =
          origin.length === length() && edit.text.length === length();
        const run =
          open?.next === (isInserted ? from : from + gone)
            ? open
            : from === 0 && isInserted && isFull
              ? { from: origin }
              : undefined;
        retyped =
          run && !isWhole
            ? { from: run.from, next: at.end, text: edit.text }
            : undefined;
        if (retyped?.next === length()) {
          isWhole = true;
          former = retyped.from;
          retyped = undefined;
        }
      }
      if (edit.text !== input.value) input.value = edit.text;
      else if (!edit.isRefused) return;
      input.setSelectionRange(edit.selection.start, edit.selection.end);
    };
    const beforeInput = (inputEvent: Event) => {
      const input = inputEvent.target as HTMLInputElement;
      const { inputType, isComposing } = inputEvent as InputEvent;
      const told = replaced;
      const over = told ?? selection.get();
      replaced = undefined;
      isEditing = true;
      if (inputType === 'deleteCompositionText') isSwapping = true;
      if (isComposing || text.api.isComposing()) return;
      // Left over where the app emptied the field meanwhile.
      composed = composition = undefined;
      isSwapping = false;
      const before = shown();
      // The browser fills a field in with a plain event, all of it. A script or
      // a password manager may do it as an edit that says nothing before.
      const isPutIn =
        !inputType ||
        ((told === undefined || inputType === 'insertReplacementText') &&
          input.selectionEnd === input.value.length &&
          holdsCode(input.value, characters(), length()));
      cleanEdit(
        input,
        before,
        isPutIn
          ? { start: 0, end: before.length }
          : over === 'unknown'
            ? undefined
            : over,
      );
    };
    const afterInput = () => {
      readSelection();
      settle(true);
    };
    const onCompositionStart = (startEvent: CompositionEvent) => {
      const input = startEvent.target as HTMLInputElement;
      isSwapping = false;
      composed = shown();
      composition = {
        code: composed,
        selection: {
          start: input.selectionStart ?? 0,
          end: input.selectionEnd ?? 0,
        },
        isReported: false,
      };
    };
    const onCompositionEnd = (endEvent: CompositionEvent) => {
      const input = endEvent.target as HTMLInputElement;
      const before = composed ?? shown();
      isEditing = true;
      isSwapping = false;
      // Its text may be in the code already, and reported.
      cleanEdit(input, before, composition?.selection, composition?.code);
      if (composition?.isReported) isWhole = false;
      if (input.value === before && before === code()) text.api.revert();
      else {
        composed = before;
        text.api.typeText(input.value, changeOf('input', endEvent));
      }
      composed = composition = undefined;
      afterInput();
    };

    /** How far a point is from a box, in square pixels: 0 inside it. */
    const distance = (box: DOMRect, x: number, y: number) =>
      Math.max(box.left - x, 0, x - box.right) ** 2 +
      Math.max(box.top - y, 0, y - box.bottom) ** 2;
    /**
     * A press takes the slot under it, or the nearest: its character is
     * selected, so what is typed next replaces it. On an empty slot the caret
     * goes after the last character. The browser would put it where the hidden
     * text is. A second press on the same slot selects the whole code, as a
     * double click selects a word.
     */
    let pressed = -1;
    const placeCaret = (press: MouseEvent) => {
      const input = inputOf();
      if (!input || labelling.api.isDisabled()) return false;
      if (press.button !== 0 || press.detail < 1 || press.shiftKey) {
        return false;
      }
      const { clientX: x, clientY: y } = press;
      // A press on the label clicks the input too.
      if (distance(input.getBoundingClientRect(), x, y) > 0) return false;
      let nearest = -1;
      let least = Infinity;
      for (let index = 0; index < length(); index++) {
        const slot = ctx.itemElement('slot', String(index)) as Element | null;
        if (!slot) continue;
        const far = distance(slot.getBoundingClientRect(), x, y);
        if (far >= least) continue;
        nearest = index;
        least = far;
      }
      if (nearest < 0) return false;
      input.focus();
      const end = input.value.length;
      const isRepeated = press.detail > 1 && nearest === pressed;
      pressed = nearest;
      if (isRepeated) input.select();
      else if (nearest < end) input.setSelectionRange(nearest, nearest + 1);
      else input.setSelectionRange(end, end);
      readSelection();
      return true;
    };
    let pointerType = '';
    const slotHandlers = {
      pointerdown: (press: PointerEvent) => {
        isEntered = false;
        pointerType = press.pointerType;
      },
      mousedown: (press: MouseEvent) => {
        if (pointerType === 'mouse' && placeCaret(press)) {
          press.preventDefault();
        }
      },
      // A finger keeps the browser's press, which opens the keyboard and the
      // paste menu.
      click: (press: MouseEvent) => {
        if (pointerType !== 'mouse') placeCaret(press);
      },
    };

    const slot = (key: string) => {
      const index = indexOf(key);
      if (index < 0 || index >= length()) return null;
      const current = shown();
      const { start, end } = selection.get();
      const isFocused =
        text.state().isFocused && index === Math.min(start, length() - 1);
      const character = current[index] ?? '';
      return {
        text: character && isMasked.get() ? '•' : character,
        isFilled: character !== '',
        isFocused,
        isSelected: text.state().isFocused && index >= start && index < end,
        // Behind the last character of a full code there is no slot.
        caret:
          isFocused && start === end
            ? start < length()
              ? 'before'
              : 'after'
            : undefined,
      };
    };
    if (isDevelopmentMode) {
      // Once per field, after the page has rendered its slots.
      ctx.effect(() => {
        const timer = setTimeout(() => {
          const has = (index: number) =>
            ctx.itemElement('slot', String(index)) !== null;
          const keys = Array.from({ length: length() }, (_, index) => index);
          const missing = keys.filter((index) => !has(index));
          if (missing.length === 0) return;
          warn(
            `one-time-code-field: there is no slot with the key ` +
              `"${missing.join('", "')}". A code of ${length()} characters ` +
              `needs the keys "0" to "${length() - 1}".`,
          );
        });
        return () => clearTimeout(timer);
      });
    }
    // Every slot is written again when what any of them shows changes.
    ctx.watch(
      () =>
        [
          shown(),
          length(),
          isMasked.get(),
          selection.get(),
          text.state().isFocused,
          labelling.api.isDisabled(),
          labelling.api.isReadOnly(),
          labelling.api.isInvalid(),
        ]
          .map((value) =>
            typeof value === 'object' ? `${value.start}-${value.end}` : value,
          )
          .join('|'),
      () => ctx.invalidateItems(),
    );

    return {
      field: labelling,
      text,
      code,
      shown,
      length,
      slot,
      isComplete: () => shown().length === length(),
      hints: () =>
        inputHints({
          ...HINTS,
          // Another string, from an attribute, counts as the default.
          inputmode:
            characters() === 'alphanumeric' || typeof characters() !== 'string'
              ? 'text'
              : 'numeric',
        }),
      cover: () => (isLive.get() ? COVERED : {}),
      // The code goes left to right in every page.
      direction: () => wrapperHints({ dir: 'ltr' }),
      /** Whether a text is a code, or a part of one, as a paste is read. */
      takes: (raw: string) =>
        !editCode('', raw, raw.length, characters(), length()).isRefused,
      /** Sets the code as typing does; the form isn't sent by itself. */
      setCode: (next: string, change: ReturnType<typeof changeOf>) => {
        isEditing = isWhole = true;
        const isTaken = text.api.setText(next, change);
        settle(false);
        return isTaken;
      },
      inputHandlers: mergeHandlers(
        { keydown: onKeyDown, keyup: onKeyUp, input: beforeInput },
        text.api.handlers,
        {
          input: afterInput,
          compositionstart: onCompositionStart,
          compositionend: onCompositionEnd,
        },
        slotHandlers,
      ),
    };
  },
  expose({ props, api }) {
    const { isFocused, isFocusVisible, isHovered } = api.text.state();
    return {
      value: api.code(),
      isComplete: api.isComplete(),
      isFocused,
      isFocusVisible,
      isHovered,
      isDisabled: api.field.api.isDisabled(),
      isReadOnly: api.field.api.isReadOnly(),
      isRequired: props.isRequired(),
      isInvalid: api.field.api.isInvalid(),
      isErrorShown: api.field.api.isErrorShown(),
    };
  },
  connect({ api }) {
    const { control, ...parts } = api.field.connect();
    const text = api.text.connect().root;
    const { isFocused, isFocusVisible, isHovered } = api.text.state();
    // Every part, so the box, the label and the messages can be styled.
    const state = {
      'data-hovered': flag(isHovered),
      'data-focused': flag(isFocused),
      'data-focus-visible': flag(isFocusVisible),
      'data-readonly': flag(api.field.api.isReadOnly()),
      'data-filled': flag(api.shown() !== ''),
      'data-complete': flag(api.isComplete()),
    };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    return {
      root: withState(parts.root),
      label: withState(parts.label),
      wrapper: {
        attrs: { ...parts.root.attrs, ...state, ...api.direction() },
        baseStyle: WRAPPER_BASE,
      },
      // A disabled fieldset disables the input itself (Field spec, A
      // disabled fieldset).
      input: nativelyDisabled<DomPartProps>(
        {
          ...(text as DomPartProps),
          attrs: {
            ...text.attrs,
            ...control.attrs,
            ...state,
            ...api.hints(),
          },
          style: api.cover(),
          baseStyle: INPUT_BASE,
          on: api.inputHandlers,
        },
        api.field.api.isNativelyDisabled(),
      ),
      description: withState(parts.description),
      error: withState(parts.error),
      errorText: withState(parts.errorText),
    };
  },
  connectItem({ api }, _part, key): DomItemPartProps {
    const slot = api.slot(key);
    // One too many for `length`: no character, and nothing to read.
    if (!slot) {
      return {
        attrs: { 'aria-hidden': 'true' },
        properties: { textContent: '' },
      };
    }
    return {
      attrs: {
        // The input says it all.
        'aria-hidden': 'true',
        ...api.field.connect().root.attrs,
        'data-filled': flag(slot.isFilled),
        'data-focused': flag(slot.isFocused),
        'data-selected': flag(slot.isSelected),
        'data-caret': slot.caret,
        'data-complete': flag(api.isComplete()),
        'data-readonly': flag(api.field.api.isReadOnly()),
      },
      properties: { textContent: slot.text },
    };
  },
  // An agent fills a code in, and never sees one.
  agent: {
    kind: 'otp-input',
    isSecret: true,
    state: { value: (state) => state.value },
    actions: {
      setValue: {
        args: ['text'],
        run: (api, [text]) => {
          const code = String(text);
          if (code !== '' && !api.takes(code)) {
            throw new Error('That is no code this field takes.');
          }
          return api.setCode(code, changeOf('action'));
        },
      },
      clear: { run: (api) => api.setCode('', changeOf('clear')) },
    },
  },
});
