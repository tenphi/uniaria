/**
 * What RadioGroup and Rating share: native radios with one name inside a
 * `role="radiogroup"` root (RadioGroup and Rating specs). The name, the arrow
 * keys, which UniAria handles so every browser wraps, Tab out of the group,
 * a change the consumer refused, the form's reset, and the value, which a
 * radio checked in the markup may give.
 */

import { arrowDirection } from '../../collections';
import { changeOf, isRtl, partEffect, partElement } from '../../dom';
import type { DomHandlers, InteractionContext } from '../../dom';
import { onFormReset } from '../../dom/form-reset';
import type { Bindable, ChangeOptions } from '../../runtime';

export interface RadiosOptions {
  /** `name` and `form` as Field gives them. */
  readonly submitAttrs: () => {
    readonly name?: string | undefined;
    readonly form?: string | undefined;
  };
  /** Right to left, a horizontal group's horizontal arrows swap. */
  readonly isHorizontal: () => boolean;
  /**
   * The form's reset, before the browser checks the radios from their
   * attributes. Runs in a batch.
   */
  readonly onReset: (event: Event) => void;
}

/**
 * A group's value. Until the first change, an uncontrolled group with no
 * default takes the value of the radio that its markup checked (`adopt()`),
 * which is its default then: for the form's reset and for UniAria's Form.
 */
export function createRadioValue<Value>(
  ctx: InteractionContext,
  source: Bindable<Value | null>,
  /** Whether a UniAria Form holds the value. */
  isBound: () => boolean,
) {
  const adopted = ctx.state<Value | null>(null);
  let isPristine = true;
  let initial: Value | null | undefined;
  const get = (): Value | null => {
    const current = source.get();
    return isPristine && !source.isControlled() && current === null
      ? adopted.get()
      : current;
  };
  return {
    get,
    /**
     * The adopted radio is forgotten only once a change takes: a cancelled
     * or refused one keeps it. Batched, so the flush reads the outcome.
     */
    set: (next: Value | null, change?: ChangeOptions) =>
      ctx.batch(() => {
        const wasPristine = isPristine;
        isPristine = false;
        const isTaken = source.set(next, change);
        if (!isTaken) isPristine = wasPristine;
        return isTaken;
      }),
    /** Takes the value of a radio that its markup checked. */
    adopt: (item: Value) => {
      if (!isPristine || adopted.get() !== null) return;
      // In a form, the form decides whether it makes the default: its own
      // defaults come first (Field's `markupDefault`).
      if (!isBound() && (source.isControlled() || source.get() !== null)) {
        return;
      }
      adopted.set(item);
      initial = item;
    },
    /** What the markup gives a form as the default. */
    markupDefault: () => adopted.get() ?? undefined,
    /** For an effect: a controlled value without a default resets to this. */
    remember: () => {
      initial ??= get();
    },
    /**
     * Form reset goes back to the default, as TextField's does: an
     * uncontrolled group follows its default again, even one set after mount,
     * and without one the radio it adopted; a controlled one asks for it, or
     * without one for the value it mounted with.
     */
    reset: (event: Event) => {
      if (initial === undefined) return;
      // Before the report, so its listeners read the adopted radio.
      if (!source.isControlled()) isPristine = true;
      source.reset({
        change: changeOf('reset', event),
        fallback: initial,
        readDefault: (raw) =>
          raw === null && !source.isControlled() ? adopted.get() : raw,
      });
    },
  };
}

/** The radios on a component's `root` part as one native group. */
export function createRadios(
  ctx: InteractionContext & { readonly ids: Readonly<Record<string, string>> },
  { submitAttrs, isHorizontal, onReset }: RadiosOptions,
) {
  // From the generated id, read before any element attaches: an id the
  // consumer gives the root doesn't rename the radios' form field.
  const generatedName = ctx.ids.root!;
  const name = () => submitAttrs().name ?? generatedName;
  const groupRadios = () => {
    const current = name();
    return Array.from(
      partElement(ctx, 'root')?.querySelectorAll<HTMLInputElement>(
        'input[type="radio"]',
      ) ?? [],
    ).filter((radio) => radio.name === current);
  };

  // Bumped to write the value to every radio again: each reads the group,
  // so a change here re-runs their `connect()`.
  const resync = ctx.state(0);
  const writeAgain = () => resync.set(resync.get() + 1);

  // A controlled change the consumer hasn't accepted once the event's work
  // is done goes back, as in Checkbox: the browser has already checked
  // the new radio and unchecked the old one.
  let isRefusing = false;
  const settle = () => {
    if (!isRefusing) return;
    isRefusing = false;
    writeAgain();
  };
  const settleAfterChange = (input: HTMLInputElement) => {
    const view = input.ownerDocument.defaultView;
    isRefusing = true;
    if (!view) return settle();
    view.addEventListener('change', settle, { once: true });
    // A listener that stops `change` keeps it from the window.
    view.setTimeout(() => {
      view.removeEventListener('change', settle);
      settle();
    });
  };

  // The arrow key whose click checks the next radio, while it runs.
  let navigation: KeyboardEvent | null = null;

  // The form is the radios' own, which their `form` attribute may name
  // outside the group, and without radios the one around it. It is read
  // at the reset, heard on its way down at the root node, since radios
  // attach and move after the root does, and a listener that stops the
  // event at the form can't keep it from the group (#288).
  partEffect(ctx, 'root', (element) => {
    const isOwnForm = (form: EventTarget | null) => {
      const controls = groupRadios();
      return controls.length > 0
        ? controls.some((radio) => radio.form === form)
        : element.closest('form') === form;
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reset = (resetEvent: Event) => {
      ctx.batch(() => {
        isRefusing = false;
        onReset(resetEvent);
      });
      // The native reset runs after this event and checks the radios from
      // their attributes, so the value is written again after it.
      clearTimeout(timer);
      timer = setTimeout(writeAgain);
    };
    const stop = onFormReset(element.getRootNode(), reset, {
      capture: true,
      accepts: (resetEvent) => isOwnForm(resetEvent.target),
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  });

  // The made-up name is for the browser alone: like any control without a
  // name, the group submits nothing (#642). It is the page's only one, so it
  // is taken out of whatever form the radios are in. Heard on its way down at
  // the root node, before the page's own listeners read the data.
  partEffect(ctx, 'root', (element) => {
    const root = element.getRootNode();
    const onFormData = (event: Event) => {
      if (name() === generatedName) {
        (event as FormDataEvent).formData.delete(generatedName);
      }
    };
    root.addEventListener('formdata', onFormData, true);
    return () => root.removeEventListener('formdata', onFormData, true);
  });

  /**
   * The group's radios in DOM order: the native group of one of them, the
   * radios of its name in its form, so those linked from outside the root
   * count too.
   */
  const radios = (radio: HTMLInputElement) =>
    Array.from(
      (radio.getRootNode() as ParentNode).querySelectorAll<HTMLInputElement>(
        'input[type="radio"]',
      ),
    ).filter((each) => each.name === radio.name && each.form === radio.form);

  // Tab leaves the group from an unselected radio (read-only, or a
  // focusable disabled one). Chromium would stop on the selected radio
  // ahead, so it gives up its tab stop for this one key, as in UI Kit.
  const leaveOnTab = (from: HTMLInputElement) => {
    const selected = radios(from).find((radio) => radio.checked);
    if (!selected || selected === from || selected.tabIndex < 0) return;
    const { tabIndex } = selected;
    selected.tabIndex = -1;
    setTimeout(() => {
      if (selected.checked) selected.tabIndex = tabIndex;
    });
  };

  const onKeyDown = (keyEvent: KeyboardEvent) => {
    const from = keyEvent.target as HTMLInputElement;
    const root = partElement(ctx, 'root');
    if (!root || from.localName !== 'input' || from.type !== 'radio') return;
    if (from.name !== name()) return;
    if (keyEvent.altKey || keyEvent.ctrlKey || keyEvent.metaKey) return;
    if (keyEvent.key === 'Tab') return leaveOnTab(from);
    // All four arrows move. Right to left, in a horizontal group, the
    // horizontal arrows swap, as in React Aria.
    const step = arrowDirection(keyEvent.key, {
      axis: 'both',
      isRtl: isHorizontal() && isRtl(root),
    });
    if (step === null) return;
    keyEvent.preventDefault();
    const enabled = radios(from).filter((radio) => !radio.disabled);
    const index = enabled.indexOf(from);
    if (index < 0 || enabled.length < 2) return;
    const next = enabled.at((index + step) % enabled.length)!;
    next.focus();
    // A native click: `input` and `change` fire, and read-only or a
    // focusable disabled radio cancels it as it would a pointer's.
    navigation = keyEvent;
    try {
      next.click();
    } finally {
      navigation = null;
    }
  };
  // The root takes the keys of the radios inside it; a radio linked from
  // outside it passes its own. React bubbles a portalled radio's keys to
  // the root as well, so each side keeps to its own.
  const isInRoot = (keyEvent: KeyboardEvent) =>
    partElement(ctx, 'root')?.contains(keyEvent.target as Node) ?? false;

  const handlers: DomHandlers = {
    keydown: (keyEvent) => {
      if (isInRoot(keyEvent)) onKeyDown(keyEvent);
    },
  };

  return {
    name,
    /** `name` and `form` for each radio. */
    submitAttrs: () => ({ ...submitAttrs(), name: name() }),
    /** The group's radios inside its root. */
    groupRadios,
    /** Its tab stop: the checked radio, else the first enabled one. */
    focusTarget: () => {
      const enabled = groupRadios().filter((radio) => !radio.disabled);
      return enabled.find((radio) => radio.checked) ?? enabled[0] ?? null;
    },
    /** What changed a radio the browser checked: an arrow key, or a press. */
    changeOf: (input: HTMLInputElement, event?: Event): ChangeOptions =>
      navigation
        ? changeOf('navigation', navigation, input)
        : changeOf('press', event, input),
    /** Counts the times every radio is to be written again. */
    resync: () => resync.get(),
    writeAgain,
    settleAfterChange,
    /** A radio's keydown, which the group handles outside its root. */
    onRadioKeyDown: (keyEvent: KeyboardEvent) => {
      if (!isInRoot(keyEvent)) onKeyDown(keyEvent);
    },
    /** For the root. */
    handlers,
  };
}
