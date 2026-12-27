/**
 * TextInput, from the composition spec (`../composition.md`): a native
 * `<input>` or `<textarea>` with TextField's value handling, moved here so
 * every text control shares it. The value is uncontrolled, or controlled and
 * buffered as Cube UI Kit's is; it is never written mid-composition, except
 * by a text set from elsewhere (a clear, an agent), which ends the
 * composition; it goes back to its default on a form reset, and is written
 * again after the native reset. Text typed into the server's page before it
 * is hydrated is taken as typed. Hover and focus come with it. It has no
 * labelling: the behavior around it (TextField, NumberField, Autocomplete, a
 * consumer's) names it, and maps its `root` part onto its own input.
 *
 * Caught up with UI SDK on 2026-12-08 (owner, #362; TextField spec): a
 * typed edit the consumer cancels goes back with its caret, at once or at
 * `compositionend`, and an `input` event that leaves the text as it was
 * reports nothing; a `<textarea>` grows with its text (`shouldAutoResize`,
 * `createAutoResize`) and submits on a shortcut (`submitShortcut`): its
 * form, or `valueSubmit` outside one.
 *
 * A disabled `<fieldset>` around the input disables it as `isDisabled` does
 * (Field spec, A disabled fieldset; owner, 2026-12-08, #362): its state,
 * `data-disabled`, no hover and no agent actions. The browser disables the
 * input itself, so its `disabled` stays the `isDisabled` prop's.
 */

import {
  changeOf,
  createAutoResize,
  createFieldsetDisabled,
  createFocus,
  createHover,
  isApple,
  isComposing as isComposingKey,
  mergeHandlers,
  partEffect,
  partElement,
} from '../../dom';
import type { DomPartProps } from '../../dom';
import { isEdited } from '../../dom/edited';
import { holdsFocus } from '../../dom/focusable';
import { followRestored, runEarly } from '../../dom/restored';
import { followForm } from '../../dom/control-form';
import { resetAsked } from '../../dom/reset-asked';
import type { ChangeOptions } from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { UNANSWERED } from '../../runtime/change';
import { answeredBy, isAlike } from './answer';
import { caretAfter } from './caret';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** How many reported texts may wait for their answer. */
const MOST_PENDING = 100;

/** The keys that submit a `<textarea>` (TextField spec, Submit shortcut). */
export type SubmitShortcut = 'enter' | 'mod+enter';

/**
 * What became of a text set: taken, refused (or not yet answered) by a
 * controlled owner, or cancelled, so the text from before is back.
 */
export type TextOutcome = 'taken' | 'refused' | 'canceled';

export const textInput = defineBehavior({
  name: 'text-input',
  parts: ['root'],
  props: {
    value: bindable(''),
    isDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    shouldAutoResize: prop(false, { attribute: 'auto-resize' }),
    submitShortcut: prop<SubmitShortcut | undefined>(undefined, {
      attribute: 'submit-shortcut',
      type: 'string',
    }),
  },
  events: {
    focusChange: event<boolean>(),
    valueSubmit: event<string>({ hasDetails: true }),
  },
  setup(ctx) {
    const { props } = ctx;
    const isInDisabledFieldset = createFieldsetDisabled(ctx, () =>
      partElement(ctx, 'root'),
    );
    const isDisabled = () => props.isDisabled() || isInDisabledFieldset();
    const hover = createHover(ctx, { part: 'root', isDisabled });
    const focus = createFocus(ctx, 'root', {
      onChange: (isFocused, hasStopped) => {
        // A value the consumer never accepted goes back on blur. One that it
        // may still answer is remembered: its answer leaves what the person
        // types once they are back (#750).
        if (!isFocused && !hasStopped) {
          isAnswering = false;
          hasLeft = true;
          if (isAwaited()) draft.set(undefined);
          else drop();
        }
        ctx.emit('focusChange', isFocused);
      },
    });

    // Cube UI Kit's buffered value: while a controlled consumer hasn't
    // answered, the input keeps the typed text (the draft). The values
    // reported and not yet echoed back are pending, oldest first. Composed,
    // the consumer is the composer, which answers at once unless its own
    // consumer controls the value.
    const draft = ctx.state<string | undefined>(undefined);
    let pending: string[] = [];
    /** The text on screen: the draft, else the value. */
    const text = () => draft.get() ?? props.value.get();
    /**
     * Whether a text that is written may be the owner's answer to what the
     * person typed: until focus leaves, or a composer or an agent sets it.
     */
    let isAnswering = false;
    const drop = () => {
      pending = [];
      draft.set(undefined);
    };
    /** When the last text was asked for, and whether in this very task. */
    let askedAt = 0;
    let isFresh = false;
    /** The owner answered in the task it was asked: its silence is a refusal. */
    let isPrompt = false;
    /**
     * Whether an answer may still come: for a second, since an owner that
     * refuses in silence looks like one that is late (#750, #751).
     */
    const isAwaited = () =>
      pending.length > 0 && !isPrompt && Date.now() - askedAt < UNANSWERED;
    const push = (value: string) => {
      pending.push(value);
      // An owner that refuses them all.
      if (pending.length > MOST_PENDING) pending.shift();
      askedAt = Date.now();
      isFresh = true;
      setTimeout(() => (isFresh = false));
    };
    /** Focus left since the last text: only that second keeps what waits. */
    let hasLeft = false;
    const forgetLeft = () => {
      if (hasLeft && !isAwaited()) pending = [];
    };

    /** Whether the last text asked for has no answer and is another one. */
    const isAwaitingOther = (typed: string) => {
      forgetLeft();
      return pending.length > 0 && pending.at(-1) !== typed;
    };

    /** A reset asked for `value`: its answer leaves what is typed since. */
    const noteAsked = (value: string) => {
      forgetLeft();
      if (value !== props.value.get() || pending.length > 0) {
        push(value);
        hasLeft = false;
      }
    };

    // An answer to a reported value keeps the draft until the one to the latest
    // arrives; any other value, from outside, wins. Also mid-composition, where
    // nothing is written: a phone's keyboard composes nearly every word.
    ctx.watch(
      () => props.value.get(),
      (value) => {
        forgetLeft();
        const index = answeredBy(pending, value);
        const isOlder = index !== -1 && index < pending.length - 1;
        if (isFresh && !isOlder && pending.length > 0) isPrompt = true;
        // The answer to an older text is late, also right behind a new key. A
        // text of the owner's own says nothing.
        else if (pending[index] === value) isPrompt = false;
        if (index === -1) return drop();
        // An owner that echoes a "C" says nothing of a "c" typed since.
        const isSame = pending[index] === value ? Object.is : isAlike;
        pending = pending.slice(index + 1);
        if (pending.length === 0) draft.set(undefined);
        // An older answer, and the newest text is that one again (a letter
        // typed and deleted): it shows, since no other may come. Not out of the
        // field, where no blur would put it back.
        else if (
          holdsFocus(partElement(ctx, 'root')) &&
          isSame(pending.at(-1)!, value)
        ) {
          draft.set(value);
        }
      },
    );

    // Writing the value mid-composition breaks the IME, so it waits.
    const isComposing = ctx.state(false);

    // Bumped to write the value again where the element may differ: after
    // the native reset, and after a composer refuses an edit.
    const resync = ctx.state(0);
    const writeAgain = () => resync.set(resync.get() + 1);

    /**
     * Sets the text, and says what became of it. Typing keeps a controlled
     * value's draft on screen until the owner answers; a text set at once
     * has no draft, so the field shows what the owner took.
     */
    const apply = (
      typed: string,
      change: ChangeOptions,
      isTyping: boolean,
    ): TextOutcome => {
      const isControlled = props.value.isControlled();
      const isDrafted = isControlled && isTyping;
      // The owner hasn't answered yet: typed back, the text it still holds is a
      // change all the same (#604).
      const hasPending = isAwaitingOther(typed);
      if (isTyping) hasLeft = false;
      if (isDrafted) push(typed);
      // A cancelled edit, here or by a composer the change passed on to,
      // puts the text from before it back in the element, a draft the
      // owner hasn't answered included (Filtering keystrokes). A
      // controlled one the owner doesn't take goes back through the
      // pending drafts.
      let isCanceled = false;
      const isTaken = props.value.set(typed, {
        ...change,
        hasPending,
        cancel: () => {
          isCanceled = true;
        },
      });
      // A value bound to a form is the form's, so a cancel there only
      // records the veto (change details spec, Cancelling): the text
      // stayed, and nothing goes back.
      if (isCanceled && !hasPending && Object.is(props.value.get(), typed)) {
        isCanceled = false;
      }
      if (isCanceled) {
        if (isDrafted) pending.pop();
        writeAgain();
        return 'canceled';
      }
      // The draft goes on once the owner heard the change, so what reads
      // the text while it does (the agent bridge's report) reads the text
      // from before; it flushes with the change all the same.
      if (isDrafted) draft.set(typed);
      else if (!isTaken) writeAgain();
      return isTaken ? 'taken' : 'refused';
    };
    /**
     * Sets the text: the one path for typing and an agent (agent bridge
     * spec, Runtime changes 3). Returns whether the value took.
     *
     * A text set from elsewhere (a clear, an agent) while an input method
     * composes ends the composition unless it is cancelled: the value is
     * written at once, which makes the browser drop it, and a controlled
     * owner's answer, on its next render, is written as it arrives.
     * Waiting for `compositionend` would keep the composed text on screen,
     * and the next composition step would bring it back into the value (a
     * phone keyboard composes every word).
     */
    const changeText = (typed: string, change: ChangeOptions): TextOutcome => {
      isAnswering = false;
      // While older texts wait for their answers it waits too, and shows at
      // once, as a typed one does: else each of those answers would show. Out of
      // the field no blur would put it back, so there it shows once it came.
      const isLate = isAwaited();
      const isShown = isLate && holdsFocus(partElement(ctx, 'root'));
      const outcome = apply(typed, change, isShown);
      if (isLate && !isShown) draft.set(undefined);
      // Its answer leaves what is typed since. `taken` is a late owner's old
      // text, the one it was asked for.
      const isAsked = isLate ? outcome !== 'canceled' : outcome === 'refused';
      if (!isShown && !isPrompt && isAsked) push(typed);
      if (outcome !== 'canceled' && isComposing.get()) {
        ctx.batch(() => {
          restoring = undefined;
          isComposing.set(false);
          writeAgain();
        });
      }
      return outcome;
    };
    const setText = (typed: string, change: ChangeOptions): boolean =>
      changeText(typed, change) === 'taken';

    // Text from before the instance started, in a page the server rendered:
    // typed while the page loaded, filled in or restored by the browser. It
    // is read once, before the binder writes the state's text over it, and
    // counts as typed (#518). A custom element took it as its default.
    let isNew = true;
    let isLeft = false;
    ctx.effect(() => {
      if (!isNew) return;
      isNew = false;
      const element = partElement(ctx, 'root') as HTMLInputElement | null;
      if (!element || isDisabled() || props.isReadOnly()) return;
      if (element.value === (text() ?? '') || !isEdited(element)) return;
      const typed = element.value;
      // It stays on screen, with its caret, until its turn.
      draft.set(typed);
      const hasLeft = () => !holdsFocus(element);
      let isLater = false;
      askInTurn(
        element,
        () => {
          // A composer compares with the text from before the change.
          draft.set(undefined);
          apply(typed, changeOf('input', undefined, element), true);
          isLeft = hasLeft();
          // The composer's own effect has run already.
          if (isLater && isLeft) {
            isLeft = false;
            settleLeft?.();
          }
        },
        // The owner had the time to answer, and no blur will come (#623).
        () => {
          if (hasLeft()) drop();
        },
      );
      isLater = true;
    });
    let isForgetful = false;
    let hasOwner: () => boolean = props.value.isControlled;
    /** A composer tells whether its own value has one, or a form holds it. */
    const ownedBy = (read: () => boolean) => {
      hasOwner = read;
    };
    let settleLeft: (() => void) | undefined;
    /**
     * Runs `settle` once for such text that focus had left already, so no
     * blur will come: for a composer that settles the text on blur. The same
     * for text the browser puts back later.
     */
    const onLeft = (settle: () => void) => {
      settleLeft = settle;
      ctx.effect(() => {
        if (!isLeft) return;
        isLeft = false;
        runEarly(settle);
      });
    };
    // Put back by the browser after the start (#583).
    const inputElement = () =>
      partElement(ctx, 'root') as HTMLInputElement | null;
    const askInTurn = followRestored(ctx, inputElement, {
      held: () => inputElement()?.value ?? '',
      // Not the draft, which is no answer of the owner's.
      value: () => props.value.get(),
      hasOwner: () => hasOwner(),
      take: (restored) => {
        const element = inputElement();
        // One on screen already was asked for, or is the owner's.
        if (
          isForgetful ||
          !element ||
          isDisabled() ||
          props.isReadOnly() ||
          restored === text()
        ) {
          return writeAgain();
        }
        const isFocused = holdsFocus(element);
        const change = changeOf('input', undefined, element);
        const outcome = apply(restored, change, isFocused);
        if (outcome === 'taken' && !isFocused) settleLeft?.();
      },
      write: writeAgain,
    });

    // Where the caret goes back to once a cancelled composition ends: an
    // input method owns its text until then (UI SDK's `typed()`).
    let restoring: { caret: number | null } | undefined;
    /** Puts the text on screen back in `element`, with the caret at `caret`. */
    const putBack = (element: HTMLInputElement, caret: number | null) => {
      const shown = text() ?? '';
      if (element.value !== shown) element.value = shown;
      if (caret !== null) element.setSelectionRange(caret, caret);
    };
    // An answer other than what was typed keeps the caret (#591). Written
    // before the binder does, which then finds it there.
    interface Selected {
      readonly value: string;
      readonly start: number;
      readonly end: number;
    }
    /**
     * The text an answer was placed by, and the selection it left. A late
     * owner answers each key, and its first answers lack the last ones: all of
     * them count from what was typed, until the person moves the caret.
     */
    let placed: { readonly from: Selected; start: number; end: number } | null =
      null;
    ctx.watch(
      () => (isComposing.get() ? undefined : text()),
      (shown) => {
        const element = inputElement();
        if (!isAnswering || !element || shown === undefined) return;
        const { value, selectionStart: start, selectionEnd: end } = element;
        // An input without a caret (`type="email"`) has none to keep.
        if (value === shown || start === null || end === null) return;
        const from =
          placed?.start === start && placed.end === end
            ? placed.from
            : { value, start, end };
        const place = (caret: number) => caretAfter(from.value, caret, shown);
        placed = { from, start: place(from.start), end: place(from.end) };
        const direction = element.selectionDirection ?? undefined;
        element.value = shown;
        element.setSelectionRange(placed.start, placed.end, direction);
      },
    );
    const onInput = (event: Event) => {
      const element = event.target as HTMLInputElement;
      const typed = element.value;
      const before = text() ?? '';
      isAnswering = true;
      placed = null;
      // Typing a selected character over itself changes nothing, and some
      // browsers repeat the committed text after `compositionend`.
      // Not where a reset asked for another text, and this one still shows.
      if (typed === before && !isAwaitingOther(typed)) return;
      const caret = element.selectionStart;
      if (apply(typed, changeOf('input', event), true) !== 'canceled') {
        restoring = undefined;
        return;
      }
      // The caret moves back by what the edit added (UI SDK's `typed()`).
      const at =
        caret === null
          ? null
          : Math.min(
              before.length,
              Math.max(0, caret - (typed.length - before.length)),
            );
      if (isComposing.get() || (event as InputEvent).isComposing) {
        restoring = { caret: at };
      } else {
        putBack(element, at);
      }
    };
    const onCompositionEnd = (event: CompositionEvent) => {
      isComposing.set(false);
      if (!restoring) return;
      const { caret } = restoring;
      restoring = undefined;
      putBack(event.target as HTMLInputElement, caret);
    };

    // The submit shortcut (TextField spec, Submit shortcut): the textarea's
    // form, else `valueSubmit`. Mod is Command on Apple's platforms and
    // Control elsewhere, and no other modifier may join it.
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut = props.submitShortcut();
      // Another string, from an attribute, is no shortcut.
      if (shortcut !== 'enter' && shortcut !== 'mod+enter') return;
      if (event.key !== 'Enter') return;
      if (event.defaultPrevented || isComposingKey(event)) return;
      const element = event.target as HTMLTextAreaElement;
      if (element.localName !== 'textarea' || isDisabled()) return;
      const view = element.ownerDocument.defaultView;
      const isMac = view !== null && isApple(view);
      const hasMod = isMac ? event.metaKey : event.ctrlKey;
      const hasOther = isMac ? event.ctrlKey : event.metaKey;
      if (event.shiftKey || event.altKey || hasOther) return;
      if (hasMod !== (shortcut === 'mod+enter')) return;
      event.preventDefault();
      // One submit per press: a held key's repeats only add no lines.
      if (event.repeat) return;
      const { form } = element;
      if (form && view) {
        // From the prototype: a control named `requestSubmit` shadows it.
        view.HTMLFormElement.prototype.requestSubmit.call(form);
      } else {
        ctx.emit('valueSubmit', text() ?? '', changeOf('submit', event));
      }
    };

    createAutoResize(ctx, {
      part: 'root',
      isEnabled: props.shouldAutoResize,
      text,
    });

    // Form reset goes back to the default, as a native field does: an
    // uncontrolled input follows defaultValue again, even one set after
    // mount; a controlled one asks for it, or without one for the value it
    // mounted with, as React Aria's does. Composed and controlled, the
    // composer resets it, and `reset()` does nothing (composition spec, Who
    // resets a form value).
    let initial: string | undefined;
    partEffect(ctx, 'root', (element) => {
      initial ??= props.value.get();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const onReset = (resetEvent: Event) => {
        ctx.batch(() => {
          // The answers on their way still come, before the one to the reset.
          if (props.value.isControlled()) draft.set(undefined);
          else drop();
          resetAsked(
            props.value,
            { fallback: initial, change: changeOf('reset', resetEvent) },
            noteAsked,
          );
        });
        // The native reset runs after this event and puts back the value
        // attribute, so the value is written again after it.
        clearTimeout(timer);
        timer = setTimeout(writeAgain);
      };
      const stopReset = followForm(element, { reset: onReset });
      return () => {
        stopReset();
        clearTimeout(timer);
      };
    });

    /** The text asked for last while its answer may come, else the one shown. */
    const latest = () => (isAwaited() ? pending.at(-1)! : text());
    const revert = () => {
      isAnswering = false;
      ctx.batch(() => {
        drop();
        writeAgain();
      });
    };

    return {
      text,
      setText,
      changeText,
      noteAsked,
      onLeft,
      ownedBy,
      /** Has it take no text that the browser puts back (a one-time code). */
      forgetRestored: () => {
        isForgetful = true;
      },
      /**
       * Sets the text as typing does: it shows at once, while an owner that
       * holds the value answers late (CommandPalette starting over).
       */
      typeText: (typed: string, change: ChangeOptions) => {
        isAnswering = false;
        return apply(typed, change, true);
      },
      isDisabled,
      /** Whether its element is a `<textarea>`, which agents see as one. */
      isTextarea: () => partElement(ctx, 'root')?.localName === 'textarea',
      /**
       * Drops the draft and writes the value back at once: for a composer
       * that refuses an edit (NumberField).
       */
      revert,
      /**
       * The text as the person left it, for a composer that settles it
       * (Combobox): the one asked for last while its answer may still come,
       * also after a blur. Else what the owner refused goes back, and it is the
       * value.
       */
      settled: (): string => {
        if (!isAwaited()) revert();
        return latest();
      },
      latest,
      isHovered: hover.isHovered,
      isFocused: focus.isFocused,
      isFocusVisible: focus.isFocusVisible,
      isComposing: () => isComposing.get(),
      handlers: mergeHandlers(hover.handlers, focus.handlers, {
        input: onInput,
        keydown: onKeyDown,
        compositionstart: () => isComposing.set(true),
        compositionend: onCompositionEnd,
      }),
    };
  },
  expose({ props, api }) {
    return {
      value: props.value.get(),
      isFocused: api.isFocused(),
      isFocusVisible: api.isFocusVisible(),
      isHovered: api.isHovered(),
      isDisabled: api.isDisabled(),
      isReadOnly: props.isReadOnly(),
    };
  },
  connect({ props, api }) {
    const isDisabled = api.isDisabled();
    const isReadOnly = props.isReadOnly();
    const root: DomPartProps = {
      attrs: {
        'data-hovered': flag(api.isHovered()),
        'data-focused': flag(api.isFocused()),
        'data-focus-visible': flag(api.isFocusVisible()),
        'data-readonly': flag(isReadOnly),
        'data-disabled': flag(isDisabled),
        // Its own only: a disabled fieldset disables the input natively, and
        // enables it again at once (Field spec, A disabled fieldset).
        disabled: flag(props.isDisabled()),
        readonly: flag(isReadOnly),
      },
      on: api.handlers,
      properties: { value: api.isComposing() ? undefined : api.text() },
    };
    return { root };
  },
  // On its own, an input (agent bridge spec, Finding components); in a
  // field, the field's surface lists it.
  agent: {
    kind: (_state, api) => (api.isTextarea() ? 'textarea' : 'input'),
    state: { value: (state) => state.value },
    actions: {
      setValue: {
        args: ['text'],
        run: (api, [text]) => api.setText(text as string, changeOf('action')),
      },
      clear: { run: (api) => api.setText('', changeOf('clear')) },
    },
  },
});
