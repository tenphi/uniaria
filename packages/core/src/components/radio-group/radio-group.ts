/**
 * RadioGroup, from the approved spec (`./spec.md`): Field composed on a
 * `role="radiogroup"` root, the value its radios read and change through
 * `ctx.owner()` (decision 11), the `name` they share, and the arrow keys,
 * which UniAria handles so every browser wraps and Safari reaches the group by
 * Tab. The radios stay Radio instances (`../radio/radio.ts`).
 */

import { arrowDirection } from '../../collections';
import {
  changeOf,
  createFocusWithin,
  isRtl,
  partEffect,
  partElement,
} from '../../dom';
import type { DomPartProps } from '../../dom';
import type { AskInTurn } from '../../dom/restored';
import { onFormReset } from '../../dom/form-reset';
import type { ChangeOptions, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { memberItems } from '../agent';
import { formFieldProps, readFormProps } from '../field/binding';
import {
  labelControl,
  labellingProps,
  validityProps,
} from '../field/labelling';
import { formLink } from '../form/link';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

type Orientation = 'horizontal' | 'vertical';

export const radioGroup = defineBehavior({
  name: 'radio-group',
  parts: ['root', 'label', 'description', 'error', 'errorText'],
  links: [formLink],
  props: {
    value: bindable<string | null>(null, { attribute: false }),
    isDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    ...validityProps,
    orientation: prop<Orientation | undefined>(undefined, { type: 'string' }),
    // A group can't be labelled natively.
    ...labellingProps('span'),
    // `name` is written to every radio, so they form one native group.
    ...formFieldProps,
  },
  events: {
    focusChange: event<boolean>(),
  },
  setup(ctx) {
    const { props } = ctx;
    const labelling = labelControl(ctx, { control: 'root' });
    const focusWithin = createFocusWithin(ctx, {
      part: 'root',
      isDisabled: labelling.api.isDisabled,
    });
    ctx.watch(focusWithin.isFocusWithin, (isFocusWithin) => {
      ctx.emit('focusChange', isFocusWithin);
    });

    // From the generated id, read before any element attaches: an id the
    // consumer gives the root doesn't rename the radios' form field.
    const generatedName = ctx.ids.root;
    const name = () => labelling.api.submitAttrs().name ?? generatedName;
    const groupRadios = () => {
      const current = name();
      return Array.from(
        partElement(ctx, 'root')?.querySelectorAll<HTMLInputElement>(
          'input[type="radio"]',
        ) ?? [],
      ).filter((radio) => radio.name === current);
    };

    // Until the first change, an uncontrolled group with no default takes
    // the value of the radio that was checked when it linked: the element's
    // markup `checked`, or a click before upgrade.
    const adopted = ctx.state<string | null>(null);
    let isPristine = true;
    const value = (): string | null => {
      const current = props.value.get();
      return isPristine && !props.value.isControlled() && current === null
        ? adopted.get()
        : current;
    };
    // The adopted radio is forgotten only once a change takes: a cancelled
    // or refused one keeps it. Batched, so the flush reads the outcome.
    const setValue = (next: string | null, change?: ChangeOptions) =>
      ctx.batch(() => {
        const wasPristine = isPristine;
        isPristine = false;
        const isTaken = props.value.set(next, change);
        if (!isTaken) isPristine = wasPristine;
        return isTaken;
      });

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

    /** The radio a person picked before the page's scripts ran (#518). */
    let early:
      | {
          readonly input: HTMLInputElement;
          readonly item?: string;
          readonly askInTurn?: AskInTurn;
        }
      | undefined;
    let hasStarted = false;
    // Another choice since then is newer.
    ctx.watch(value, () => {
      early = undefined;
    });
    /**
     * Told by each radio as it starts, before its state is written. One that
     * was picked sees it in itself. The radio of the group's value looks for
     * another where it isn't checked any more: once it is written, the
     * browser unchecks the picked one.
     */
    const startedEarly = (
      item: string,
      input: HTMLInputElement,
      options: { readonly canAsk: boolean; readonly askInTurn: AskInTurn },
    ) => {
      const isPicked = (radio: HTMLInputElement) =>
        radio.checked && !radio.defaultChecked;
      if (isPicked(input)) early = { input };
      else if (!early && !input.checked && value() === item) {
        const around =
          input.closest('[data-uni="radio-group"]') ??
          (input.getRootNode() as Document | ShadowRoot);
        const picked = Array.from(
          around.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
        ).find(
          (radio) =>
            isPicked(radio) &&
            input.name !== '' &&
            radio.name === input.name &&
            radio.form === input.form,
        );
        if (picked) early = { input: picked };
      }
      if (early?.input !== input) return;
      early =
        options.canAsk && value() !== item
          ? { input, item, askInTurn: options.askInTurn }
          : undefined;
      if (hasStarted) askEarly();
    };
    const askEarly = () => {
      const { input, item, askInTurn } = early ?? {};
      if (!input || item === undefined) return;
      early = undefined;
      askInTurn!(input, () => select(item, input));
    };
    // After Field's effect: in a form, it is a change to a field the form has.
    ctx.effect(() => {
      hasStarted = true;
      askEarly();
      return () => {
        hasStarted = false;
      };
    });

    // The arrow key whose click checks the next radio, while it runs.
    let navigation: KeyboardEvent | null = null;

    /**
     * A radio's `input`: the browser checked it. A controlled change the
     * consumer hasn't accepted, or a cancelled one, goes back after it.
     */
    const select = (item: string, input: HTMLInputElement, event?: Event) => {
      const change = navigation
        ? changeOf('navigation', navigation, input)
        : changeOf('press', event, input);
      const isTaken = value() === item || setValue(item, change);
      if (!isTaken || props.value.isControlled()) settleAfterChange(input);
    };

    // The values of the radios linked now, so the group stays reachable by
    // Tab when its value matches none of them.
    const items = ctx.state<readonly string[]>([]);
    const register = (item: string) => {
      items.set([...items.get(), item]);
      return () => {
        const next = [...items.get()];
        next.splice(next.indexOf(item), 1);
        items.set(next);
      };
    };
    /** Tab enters at the selected radio, or at any when none is. */
    const isTabStop = (item: string) => {
      const current = value();
      return (
        current === item || current === null || !items.get().includes(current)
      );
    };

    // In a form, the form holds the value (Form spec, Field binds).
    labelling.api.bindValue({
      value: props.value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      toField: (next) => (typeof next === 'string' ? next : null),
      kind: 'radio',
      defaultTrigger: 'change',
      isFocusWithin: focusWithin.isFocusWithin,
      holdsFocus: focusWithin.holdsFocus,
      // Its tab stop: the checked radio, else the first enabled one.
      focusTarget: () => {
        const enabled = groupRadios().filter((radio) => !radio.disabled);
        return enabled.find((radio) => radio.checked) ?? enabled[0] ?? null;
      },
      submitControls: groupRadios,
      isControlSubmitted: false,
      // The radio checked in markup gives the form its default.
      markupDefault: () => adopted.get() ?? undefined,
    });

    const adopt = (item: string) => {
      if (!isPristine || adopted.get() !== null) return;
      // In a form, the form decides whether it makes the default: its own
      // defaults come first (Field's `markupDefault`).
      if (
        !labelling.api.isBound() &&
        (props.value.isControlled() || props.value.get() !== null)
      ) {
        return;
      }
      adopted.set(item);
      initial = item;
    };

    // Form reset goes back to the default, as TextField's does: an
    // uncontrolled group follows defaultValue again, even one set after
    // mount, and without one the radio it adopted; a controlled one asks for
    // it, or without one for the value it mounted with.
    let initial: string | null | undefined;
    ctx.effect(() => {
      initial ??= value();
    });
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
      const onReset = (resetEvent: Event) => {
        if (initial === undefined) return;
        ctx.batch(() => {
          isRefusing = false;
          // Before the report, so its listeners read the adopted radio.
          if (!props.value.isControlled()) isPristine = true;
          props.value.reset({
            change: changeOf('reset', resetEvent),
            fallback: initial,
            readDefault: (raw) =>
              raw === null && !props.value.isControlled() ? adopted.get() : raw,
          });
        });
        // The native reset runs after this event and checks the radios from
        // their attributes, so the value is written again after it.
        clearTimeout(timer);
        timer = setTimeout(writeAgain);
      };
      const stop = onFormReset(element.getRootNode(), onReset, {
        capture: true,
        accepts: (resetEvent) => isOwnForm(resetEvent.target),
      });
      return () => {
        stop();
        clearTimeout(timer);
      };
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
        isRtl: props.orientation() === 'horizontal' && isRtl(root),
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

    return {
      field: labelling,
      isFocusWithin: focusWithin.isFocusWithin,
      isFocusVisible: focusWithin.isFocusVisible,
      value,
      name,
      /** `name` and `form` for each radio. */
      submitAttrs: () => ({ ...labelling.api.submitAttrs(), name: name() }),
      isSelected: (item: string) => value() === item,
      startedEarly,
      select,
      setValue,
      adopt,
      register,
      /** Writes every radio's state again, as the browser may have changed it. */
      writeAgain,
      isTabStop,
      /** The group's error, while shown, for each radio's description. */
      errorId: (): string | undefined =>
        labelling.api.isErrorShown() && labelling.api.isRendered('error')
          ? ctx.ids.error
          : undefined,
      /** A radio's keydown, which the group handles outside its root. */
      onRadioKeyDown: (keyEvent: KeyboardEvent) => {
        if (!isInRoot(keyEvent)) onKeyDown(keyEvent);
      },
      handlers: {
        keydown: (keyEvent: KeyboardEvent) => {
          if (isInRoot(keyEvent)) onKeyDown(keyEvent);
        },
      },
    };
  },
  expose({ props, api }) {
    return {
      value: api.value(),
      isDisabled: api.field.api.isDisabled(),
      isReadOnly: api.field.api.isReadOnly(),
      isRequired: props.isRequired(),
      isInvalid: api.field.api.isInvalid(),
      isErrorShown: api.field.api.isErrorShown(),
      isFocusWithin: api.isFocusWithin(),
      isFocusVisible: api.isFocusVisible(),
    };
  },
  connect({ props, api }) {
    const { root, control, ...parts } = api.field.connect();
    const isReadOnly = api.field.api.isReadOnly();
    const orientation = props.orientation();
    // Every part, so the box around the group and its label can be styled.
    const state = {
      'data-readonly': flag(isReadOnly),
      'data-focus-within': flag(api.isFocusWithin()),
      'data-focus-visible': flag(api.isFocusVisible()),
      'data-orientation': orientation,
    };
    const withState = (part: PartProps): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state },
    });
    const rootPart: DomPartProps = {
      attrs: {
        ...root.attrs,
        ...control.attrs,
        ...state,
        role: 'radiogroup',
        'aria-disabled': api.field.api.isDisabled() ? 'true' : undefined,
        'aria-readonly': isReadOnly ? 'true' : undefined,
        'aria-orientation': orientation,
      },
      on: api.handlers,
    };
    return {
      root: rootPart,
      // A group can't be labelled natively: no `for`, whatever the label's
      // tag.
      label: withState({ attrs: { ...parts.label.attrs, for: undefined } }),
      description: withState(parts.description),
      error: withState(parts.error),
      errorText: withState(parts.errorText),
    };
  },
  // The agent bridge's radio group (agent bridge spec, Resolved questions
  // 3): one entry, with its radios as items.
  agent: {
    kind: 'radio',
    state: { value: (state) => state.value },
    actions: {
      setValue: {
        args: ['item'],
        run: (api, [key]) =>
          api.setValue(key === null ? null : String(key), changeOf('action')),
      },
    },
    items: (_api, members) => memberItems(members),
    isClosed: true,
  },
});
