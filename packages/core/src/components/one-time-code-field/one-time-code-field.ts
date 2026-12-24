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
  mergeHandlers,
  partEffect,
  partElement,
} from '../../dom';
import type { DomItemPartProps, DomPartProps } from '../../dom';
import { onFormReset } from '../../dom/form-reset';
import { createYieldingPart } from '../../dom/inline-styles';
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
import type { CodeCharacters } from './code';
import { codeOf, editCode } from './code';
import { COVER, HOLD, LAYOUT, adoptRules, endAutofill } from './overlay';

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

interface Selection {
  readonly start: number;
  readonly end: number;
}

const sameSelection = (a: Selection, b: Selection) =>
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
    // The element adopts the input's current text, as TextField's.
    value: bindable('', { adopt: { part: 'input', property: 'value' } }),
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
    // What the edit being handled did, for `valueComplete` once it is done.
    let isWhole = false;
    let filled: { value: string; details: ChangeDetails } | undefined;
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
          const before = code();
          props.value.set(next, details);
          if (details.isCanceled || next === before) return;
          if (next.length !== length()) return;
          // A digit corrected in a full code isn't the end of it: the next
          // one may be wrong too.
          if (before.length < length() || isWhole) {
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
    const selection = ctx.state<Selection>({ start: 0, end: 0 });
    const readSelection = () => {
      const input = inputOf();
      if (!input) return;
      const next = {
        start: input.selectionStart ?? 0,
        end: input.selectionEnd ?? 0,
      };
      if (!sameSelection(selection.get(), next)) selection.set(next);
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
    partEffect(ctx, 'input', adoptRules, () => {
      return text.state().isFocused || shown() !== '';
    });

    // The consumer's own hints and inline styles win.
    const ownInput = createYieldingPart(ctx, 'input', [
      ...Object.keys(HINTS),
      'inputmode',
    ]);
    const ownWrapper = createYieldingPart(ctx, 'wrapper', ['dir']);
    // From the start on, the slots show the code and the input hides it. It
    // stays so: what a stopped field left on an element is still UniAria's.
    const isLive = ctx.state(false);
    ctx.effect(() => isLive.set(true));
    /** Whether this input has been drawn with its cover. */
    const isDrawn = ctx.state(false);
    let drawn: HTMLElement | undefined;
    partEffect(
      ctx,
      'input',
      (input) => {
        if (input === drawn) return;
        drawn = input;
        isDrawn.set(false);
        ctx.afterFlush(() => {
          // Reading it makes the browser take the new background as it is, so
          // the transition that comes next has nothing to hold back.
          void input.ownerDocument.defaultView?.getComputedStyle(input)
            .backgroundColor;
          ctx.batch(() => isDrawn.set(true));
        });
      },
      isLive.get,
    );

    // In a form, the form holds the value (Form spec, Field binds), and a
    // code that isn't full is too short.
    labelling.api.bindValue({
      value: props.value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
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
    // complete, so an owner that renders holds it by then.
    let sent: { code: string; at: number } | undefined;
    let sending: ReturnType<typeof setTimeout> | undefined;
    const send = (value: string) => {
      clearTimeout(sending);
      if (sent?.code === value) return;
      sending = setTimeout(() => {
        sending = undefined;
        const input = inputOf();
        const view = input?.ownerDocument.defaultView;
        if (!input?.form || !view || shown() !== value) return;
        if (labelling.api.isDisabled() || labelling.api.isReadOnly()) return;
        sent = { code: value, at: view.performance.now() };
        // From the prototype: a control named `requestSubmit` shadows it.
        view.HTMLFormElement.prototype.requestSubmit.call(input.form);
      });
    };
    ctx.effect(() => () => clearTimeout(sending));
    /** Reports a code that was filled, once the edit is done. */
    const settle = (maySend: boolean) => {
      const done = filled;
      filled = undefined;
      isWhole = false;
      if (!done) return;
      ctx.emit('valueComplete', done.value, done.details);
      if (maySend && props.shouldSubmitOnComplete()) send(done.value);
    };
    const onKeyDown = (keyEvent: KeyboardEvent) => {
      isEntered = false;
      if (keyEvent.key !== 'Enter' || keyEvent.defaultPrevented) return;
      if (isComposingKey(keyEvent)) return;
      const input = inputOf();
      const now = input?.ownerDocument.defaultView?.performance.now() ?? 0;
      if (sent && sent.code === shown() && now - sent.at < ENTER_PAUSE) {
        // Pressed out of habit: the code is on its way, and works once.
        keyEvent.preventDefault();
      } else if (sending !== undefined) {
        // Enter sends it first.
        clearTimeout(sending);
        sending = undefined;
        sent = { code: shown(), at: now };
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

    // Each edit, cleaned in the element before TextInput reads it.
    const cleanEdit = (input: HTMLInputElement) => {
      const caret = input.selectionStart ?? input.value.length;
      const edit = editCode(
        shown(),
        input.value,
        caret,
        characters(),
        length(),
      );
      isWhole = edit.isWhole;
      if (edit.text === input.value) return;
      input.value = edit.text;
      input.setSelectionRange(edit.caret, edit.caret);
    };
    const beforeInput = (inputEvent: Event) => {
      const input = inputEvent.target as HTMLInputElement;
      const { inputType, isComposing } = inputEvent as InputEvent;
      if (isComposing || text.api.isComposing()) return;
      // The browser fills a field with a plain event, and marks it after.
      if (!inputType) setTimeout(() => endAutofill(input));
      cleanEdit(input);
    };
    const afterInput = () => {
      readSelection();
      settle(true);
    };
    const onCompositionEnd = (endEvent: CompositionEvent) => {
      const input = endEvent.target as HTMLInputElement;
      cleanEdit(input);
      if (input.value === code()) text.api.revert();
      else text.api.typeText(input.value, changeOf('input', endEvent));
      afterInput();
    };

    // A press on a slot puts the caret there: the browser would put it where
    // the hidden text is. A second one selects as anywhere.
    const placeCaret = (press: MouseEvent) => {
      const input = inputOf();
      if (!input || labelling.api.isDisabled()) return false;
      if (press.button !== 0 || press.detail > 1 || press.shiftKey) {
        return false;
      }
      const root = input.getRootNode() as Document | ShadowRoot;
      const hit = root.elementsFromPoint?.(press.clientX, press.clientY) ?? [];
      for (let index = 0; index < length(); index++) {
        const slot = ctx.itemElement('slot', String(index)) as Element | null;
        if (!slot || !hit.includes(slot)) continue;
        input.focus();
        const at = Math.min(index, input.value.length);
        input.setSelectionRange(at, at);
        readSelection();
        return true;
      }
      return false;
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

    // Form reset goes back to the default, as TextField's does.
    let initial: string | undefined;
    partEffect(ctx, 'input', (element) => {
      initial ??= props.value.get();
      const { form } = element as HTMLInputElement;
      if (!form) return;
      return onFormReset(form, (resetEvent) => {
        sent = undefined;
        props.value.reset({
          fallback: initial,
          change: changeOf('reset', resetEvent),
        });
      });
    });

    const slot = (key: string) => {
      const index = indexOf(key);
      if (index < 0 || index >= length()) return null;
      const current = shown();
      const { start, end } = selection.get();
      const { isFocused } = text.state();
      const character = current[index] ?? '';
      return {
        text: character && isMasked.get() ? '•' : character,
        isFilled: character !== '',
        isFocused: isFocused && index === Math.min(start, length() - 1),
        isSelected: isFocused && index >= start && index < end,
      };
    };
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
        ownInput.attrs({
          ...HINTS,
          inputmode: characters() === 'digits' ? 'numeric' : 'text',
        }),
      inputStyle: () =>
        ownInput.style({
          ...LAYOUT,
          ...(isLive.get() && COVER),
          ...(isDrawn.get() && HOLD),
        }),
      // The code goes left to right in every page.
      direction: () => ownWrapper.attrs({ dir: 'ltr' }),
      /** Sets the code as typing does; the form isn't sent by itself. */
      setCode: (next: string, change: ReturnType<typeof changeOf>) => {
        isWhole = true;
        const isTaken = text.api.setText(next, change);
        settle(false);
        return isTaken;
      },
      inputHandlers: mergeHandlers(
        { keydown: onKeyDown, keyup: onKeyUp, input: beforeInput },
        text.api.handlers,
        { input: afterInput, compositionend: onCompositionEnd },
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
          style: api.inputStyle(),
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
    if (!slot) return { attrs: {} };
    return {
      attrs: {
        // The input says it all.
        'aria-hidden': 'true',
        ...api.field.connect().root.attrs,
        'data-filled': flag(slot.isFilled),
        'data-focused': flag(slot.isFocused),
        'data-selected': flag(slot.isSelected),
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
        run: (api, [text]) => api.setCode(String(text), changeOf('action')),
      },
      clear: { run: (api) => api.setCode('', changeOf('clear')) },
    },
  },
});
