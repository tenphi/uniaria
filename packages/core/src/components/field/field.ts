/**
 * Field, from the approved spec (`./spec.md`): gives any control its label,
 * description and error message, wires them together with ids and ARIA, and
 * announces a new error. UniAria inputs compose it with
 * `ctx.use(field, props, { parts: { control: 'input' } })`.
 *
 * Field also binds a field to its form (Form spec, Field binds): a composing
 * field hands it its value (`api.bindValue()`), and Field alone binds its
 * own `value`, following a native control. While bound, the value is the
 * form's under the field's name, the form decides `isInvalid` unless the
 * consumer sets it, and Field shows the form's first error in `errorText`.
 * The checks run in the form; Field registers what they need.
 *
 * A composer may show an error of its own ahead of the form's
 * (`api.showOwnError()`, TagField's refusal; TagField spec, Changes outside
 * this spec): the field is invalid while it shows, `errorText` holds it,
 * it is announced on each attempt, and it fails the form's submit.
 */

import {
  announce,
  changeOf,
  createFieldsetDisabled,
  isDevelopmentMode,
  partEffect,
  partElement,
  warn,
} from '../../dom';
import type { DomPartProps } from '../../dom';
import {
  cleanedDefaultOf,
  isEdited,
  isTickedEarly,
  pickedBeside,
  wasChecked,
} from '../../dom/edited';
import { followRestored, isTakenEarly } from '../../dom/restored';
import { createLeave, holdsFocus, passingFocus } from '../../dom/focusable';
import type { Bindable, Linked } from '../../runtime';
import { bindable, defineBehavior, prop } from '../../runtime';
import type { ControlKind } from '../form/constraints';
import { formLink } from '../form/link';
import type {
  FieldRegistration,
  FieldStatus,
  FieldView,
  FormLinkApi,
} from '../form/link';
import { keyOf, pathOf } from '../form/values';
import type { Path } from '../form/values';
import { formFieldProps, readFormProps } from './binding';
import type { FieldBinding, FormFieldProps } from './binding';

type FieldPart =
  'root' | 'label' | 'control' | 'description' | 'error' | 'errorText';

const PARTS: readonly FieldPart[] = [
  'root',
  'label',
  'control',
  'description',
  'error',
  'errorText',
];

const NO_ERRORS: readonly unknown[] = Object.freeze([]);

/**
 * How long an error shown on blur waits before it is announced, in ms. The
 * blur comes before focus lands: sent at once, VoiceOver read the error alone
 * or not at all in 2 of 3 tries, and both in 6 of 6 after 100 or 300 ms (real
 * VoiceOver, 2026-12-23).
 */
const BLUR_DELAY = 100;

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

/** Ids joined for an `aria-*` reference; `undefined` when there are none. */
const references = (...ids: (string | undefined)[]): string | undefined =>
  ids.filter(Boolean).join(' ') || undefined;

/** The error's text as a screen reader reads it. */
const textOf = (element: HTMLElement): string =>
  (element.textContent ?? '').replace(/\s+/g, ' ').trim();

const identity = <T>(value: T) => value;
/** Whether two values are the same, or lists of the same ones. */
const isSameValue = (a: unknown, b: unknown): boolean =>
  Object.is(a, b) ||
  (Array.isArray(a) &&
    Array.isArray(b) &&
    a.length === b.length &&
    a.every((each, index) => Object.is(each, b[index])));

/**
 * A composer's own error (`api.showOwnError()`): its message. Each attempt
 * is a new object, so the same message shown again is announced again.
 */
export interface FieldOwnError {
  readonly message: string;
  /**
   * It doesn't fail a submit, and gives way to an error one finds: a file
   * FileField refused isn't in the field, so nobody could fix it there.
   */
  readonly isPassive?: boolean;
  /** The form's errors as it came, which it stands in front of. */
  readonly over?: readonly unknown[];
  /** It isn't announced: found as the page loaded. */
  readonly isSilent?: boolean;
}

/** How Field alone follows a native control: by its value or its checked state. */
type NativeKind = 'value' | 'checked' | 'multiple' | 'file';

function nativeKindOf(element: unknown): NativeKind | null {
  if (!element || typeof element !== 'object') return null;
  const control = element as HTMLInputElement | HTMLSelectElement;
  if (control.localName === 'select') {
    return (control as HTMLSelectElement).multiple ? 'multiple' : 'value';
  }
  if (control.localName === 'textarea') return 'value';
  if (control.localName !== 'input') return null;
  const { type } = control as HTMLInputElement;
  if (type === 'file') return 'file';
  return type === 'checkbox' || type === 'radio' ? 'checked' : 'value';
}

function readNative(element: HTMLElement, kind: NativeKind): unknown {
  if (kind === 'checked') return (element as HTMLInputElement).checked;
  if (kind === 'multiple') {
    return Array.from((element as HTMLSelectElement).selectedOptions).map(
      (option) => option.value,
    );
  }
  return (element as HTMLInputElement).value;
}

/** A multiple select's keys, as Field compares and writes them. */
const keysOf = (value: unknown): string =>
  JSON.stringify(Array.isArray(value) ? value.map(String) : []);

/** What Field writes to its native control for `value`; a multiple select has its options. */
function nativeValueOf(
  kind: NativeKind | null,
  value: unknown,
): string | boolean | undefined {
  if (kind === 'checked') return value === true;
  if (kind === null || kind === 'multiple') return undefined;
  const text = value === null || value === undefined ? '' : String(value);
  // The browser throws for a path: only a person picks a file.
  return kind === 'file' && text !== '' ? undefined : text;
}

/**
 * The default the markup gives a native control, as it holds it after a reset:
 * cleaned by the browser (a color's letters, a number out of a range), and
 * for a `<select>` what a copy of it chooses from the options.
 */
function nativeDefaultOf(element: HTMLElement, kind: NativeKind): unknown {
  if (element.localName === 'select') {
    return readNative(element.cloneNode(true) as HTMLElement, kind);
  }
  if (kind === 'checked') return (element as HTMLInputElement).defaultChecked;
  if (kind === 'file') return '';
  return cleanedDefaultOf(element as HTMLInputElement);
}

/** What the control holds as long as nobody has changed it. */
function untouchedOf(element: HTMLElement, kind: NativeKind): unknown {
  // The server's, which its default isn't once React has hydrated it (#688).
  if (kind === 'checked') return wasChecked(element as HTMLInputElement);
  if (kind === 'value') {
    // Nobody picks a disabled option. WebKit starts with one of a disabled
    // group, which its copy doesn't.
    const isUntouched =
      element.localName === 'select'
        ? (element as HTMLSelectElement).selectedOptions[0]?.closest(
            'option:disabled, optgroup:disabled',
          )
        : !isEdited(element as HTMLInputElement);
    if (isUntouched) return readNative(element, kind);
  }
  return nativeDefaultOf(element, kind);
}

/** The empty-required message's kind for Field alone's control. */
function controlKindOf(element: unknown): ControlKind {
  const kind = nativeKindOf(element);
  if (kind === 'checked') {
    return (element as HTMLInputElement).type === 'radio'
      ? 'radio'
      : 'checkbox';
  }
  if (
    kind === 'multiple' ||
    (element as Element | null)?.localName === 'select'
  ) {
    return 'select';
  }
  return 'text';
}

/** A name's key, or `undefined` when it has none or can't be one. */
function keyFor(name: FormFieldProps['name']): string | undefined {
  if (name === undefined || name === null || name === '') return undefined;
  if (typeof name !== 'string' && name.length === 0) return undefined;
  try {
    return keyOf(name);
  } catch (error) {
    if (isDevelopmentMode) warn(String((error as Error).message ?? error));
    return undefined;
  }
}

export const field = defineBehavior({
  name: 'field',
  parts: ['root', 'label', 'control', 'description', 'error', 'errorText'],
  links: [formLink],
  props: {
    // Field alone's value: what its native control holds, or what
    // `setValue()` gives a custom one (Form spec, Field binds).
    value: bindable<unknown>(undefined, { attribute: false }),
    // Unset, a bound field shows its form's state (Form spec, Field props
    // for the form).
    isInvalid: prop<boolean | undefined>(undefined, { type: 'boolean' }),
    isRequired: prop(false),
    isDisabled: prop(false),
    isReadOnly: prop(false, { attribute: 'readonly' }),
    // The control's id where it has none of its own; an id on the element
    // wins (root AGENTS.md → DOM, lifecycle and SSR).
    controlId: prop<string | undefined>(undefined, {
      attribute: false,
      idOf: 'control',
    }),
    // The element reads the label's tag instead of taking an attribute.
    labelElementType: prop('label', {
      attribute: false,
      adopt: { part: 'label', tag: true },
    }),
    labelledBy: prop<string | undefined>(undefined, { type: 'string' }),
    describedBy: prop<string | undefined>(undefined, { type: 'string' }),
    ...formFieldProps,
    // Elements read the name from the native control's (Form spec, Field
    // props for the form).
    name: prop<FormFieldProps['name']>(undefined, {
      type: 'string',
      adopt: { part: 'control', attribute: 'name' },
    }),
  },
  actions: ['setValue'],
  setup(ctx) {
    const { props } = ctx;

    // What a composing field handed over; Field alone binds its own value.
    let handed: FieldBinding<unknown> | undefined;
    // A composer's own error, shown ahead of the form's.
    let readOwnError: (() => FieldOwnError | null) | undefined;
    const ownError = (): FieldOwnError | null => {
      const error = readOwnError?.() ?? null;
      if (!error?.isPassive || errors().length === 0) return error;
      return errors() === error.over ? error : null;
    };
    const valueOf = (): Bindable<unknown> => handed?.value ?? props.value;
    const toForm = (value: unknown) => (handed?.toForm ?? identity)(value);
    const toField = (value: unknown) => (handed?.toField ?? identity)(value);
    const formProps = (): FormFieldProps =>
      handed ? handed.props() : readFormProps(props);
    const key = () => keyFor(formProps().name);

    /**
     * A change from before the start whose field focus has left by then: no
     * blur will come, so the form hears of one, for the fields it checks on
     * blur (#623).
     */
    let isTellingLeft = false;
    const tellLeft = (form: FormLinkApi, name: string) => {
      if (isTellingLeft) return;
      isTellingLeft = true;
      ctx.afterFlush(() => {
        isTellingLeft = false;
        const control = partElement(ctx, 'control');
        const isIn =
          isFocusWithin() || (handed?.holdsFocus?.() ?? holdsFocus(control));
        if (registered && !isIn) form.leftEarly(name);
      });
    };

    /** The form this field is bound to now, following only its own name. */
    const bound = (): Linked<FormLinkApi> | undefined => {
      if (handed?.isBindable && !handed.isBindable()) return undefined;
      // The link first: outside a form, the name goes unread, since a
      // composed field's every prop read runs its composer's props.
      if (!(handed ? handed.link() : ctx.link(formLink))) return undefined;
      const current = key();
      if (current === undefined) return undefined;
      const select = (api: FormLinkApi) => api.view(current);
      return handed ? handed.link(select) : ctx.link(formLink, select);
    };
    const view = (): FieldView | undefined => {
      const form = bound();
      const current = form && key();
      return current === undefined ? undefined : form?.api.view(current);
    };

    /** While the field reads the value it has without its form. */
    let isAlone = false;
    const bindTo = (target: Bindable<unknown>) =>
      target.bind(() => {
        const form = isAlone ? undefined : bound();
        const current = form && key();
        if (!form || current === undefined) return null;
        const path = pathOf(current);
        return {
          get: () => toField(form.api.read(path)),
          set: (value) => {
            form.api.write(path, toForm(value));
            if (isTakenEarly()) tellLeft(form.api, current);
          },
        };
      });
    bindTo(props.value);
    /** Whether the field was made with a default of its own. */
    let hasOwnDefault = props.value.getDefault() !== undefined;

    /** Whether the page's code holds the value, and not the form. */
    const hasOwner = () => valueOf().isControlled() && !bound();

    // Focus in Field alone's control; a composing field reports its own.
    const isFocused = ctx.state(false);
    const isFocusWithin = () =>
      handed ? handed.isFocusWithin() : isFocused.get();

    // Field alone's native control.
    const native = ctx.state<NativeKind | null>(null);
    partEffect(ctx, 'control', (element) => {
      native.set(nativeKindOf(element));
      // It may have had focus first (`autofocus`).
      if (!handed && holdsFocus(element)) isFocused.set(true);
      return () => {
        native.set(null);
        if (!isFocused.get()) return;
        // Gone, without a `focusout` (WebKit, Firefox), or about to give its
        // focus to the control in its place, as React swaps one, or hands a
        // ref made anew on each render. That is no blur, so it is asked
        // after both.
        queueMicrotask(() => {
          if (holdsFocus(partElement(ctx, 'control'))) return;
          ctx.batch(() => isFocused.set(false));
        });
      };
    });
    // No blur either: a stop, as when an element moves elsewhere.
    ctx.effect(() => () => isFocused.set(false));
    /** Whether a multiple select's keys are the ones the value has. */
    const isHeld = (keys: unknown): boolean => {
      const current = props.value.get();
      return (
        Array.isArray(keys) &&
        Array.isArray(current) &&
        current.length === keys.length &&
        current.every((item, index) => item === keys[index])
      );
    };
    const onNativeChange = (event: Event) => {
      const kind = native.get();
      const control = partElement(ctx, 'control');
      if (handed || !kind || !control) return;
      const value = readNative(control, kind);
      if (isHeld(value)) return;
      props.value.set(value, changeOf('input', event, control));
    };
    // A multiple select's selection is on its options, not in a property
    // `connect()` can write, so Field sets each option's `selected` while a
    // form or the consumer controls the value (Form spec, Field binds).
    /** An early change on screen until its owner has answered. */
    const early = ctx.state<{ readonly value: unknown } | null>(null);
    const selection = (): string | null => {
      if (handed || native.get() !== 'multiple') return null;
      if (!props.value.isControlled()) return null;
      if (early.get()) return keysOf(early.get()!.value);
      return keysOf(props.value.get());
    };
    const select = (keys: string | null) => {
      const control = partElement(ctx, 'control') as HTMLSelectElement | null;
      if (keys === null || !control) return;
      const chosen = new Set(JSON.parse(keys) as string[]);
      for (const option of control.options) {
        const isChosen = chosen.has(option.value);
        if (option.selected !== isChosen) option.selected = isChosen;
      }
    };
    partEffect(ctx, 'control', () => select(selection()));
    ctx.watch(selection, select);
    // Field alone's native control, put back by the browser once the page has
    // loaded (#583). While nothing controls the value, the control has it.
    const resync = ctx.state(0);
    const writeNative = () => {
      resync.set(resync.get() + 1);
      select(selection());
    };
    const nativeControl = () =>
      handed || native.get() === null ? null : partElement(ctx, 'control');
    const askInTurn = followRestored(ctx, nativeControl, {
      held: () => {
        const kind = native.get();
        const control = partElement(ctx, 'control');
        return kind && control ? readNative(control, kind) : null;
      },
      // With its options: other ones make the browser choose anew, which is
      // nobody's choice.
      value: () => [
        props.value.isControlled()
          ? (nativeValueOf(native.get(), props.value.get()) ?? selection())
          : null,
        Array.from(
          (nativeControl() as HTMLSelectElement | null)?.options ?? [],
          (option) => option.value,
        ),
      ],
      hasOwner: () => hasOwner(),
      take: (value) => {
        const control = nativeControl();
        if (value === null || !control) return;
        if (!isDisabled() && !isReadOnly() && !isHeld(value)) {
          props.value.set(value, changeOf('input', undefined, control));
        }
        writeNative();
      },
      write: writeNative,
    });
    const controlHandlers = {
      input: onNativeChange,
      change: onNativeChange,
      focusin: () => isFocused.set(true),
      focusout: (event: FocusEvent) => {
        const control = partElement(ctx, 'control');
        const next = event.relatedTarget as Node | null;
        if (control && next && control.contains(next)) return;
        isFocused.set(false);
      },
    };

    // Only parts with an element are referenced, so no reference points at
    // nothing. React attaches elements before `start()`, so the effect reads
    // them then; the watch follows parts added or removed later.
    const present = () =>
      PARTS.filter((part) => ctx.element(part) !== null).join(' ');
    const rendered = ctx.state('');
    ctx.effect(() => rendered.set(present()));
    ctx.watch(present, (value) => rendered.set(value));
    const isRendered = (part: FieldPart) =>
      rendered.get().split(' ').includes(part);

    // The state a bound field takes from its form (Form spec, What a bound
    // field hands over).
    const errors = () => view()?.state?.errors ?? NO_ERRORS;
    const isInvalid = () =>
      ownError() !== null || (props.isInvalid() ?? errors().length > 0);
    // Its own `isDisabled` or its form's: what its native controls take as
    // `disabled`.
    const isNativelyDisabled = () =>
      props.isDisabled() || view()?.settings.isDisabled === true;
    // A disabled `<fieldset>` around the field disables it too, as it does
    // a native control (Field spec, A disabled fieldset), but leaves its
    // native controls to the browser, which disables them at once.
    const isInDisabledFieldset = createFieldsetDisabled(
      ctx,
      () => partElement(ctx, 'root') ?? partElement(ctx, 'control'),
    );
    const isDisabled = () => isNativelyDisabled() || isInDisabledFieldset();
    const isReadOnly = () =>
      props.isReadOnly() || view()?.settings.isReadOnly === true;
    const isErrorShown = () => isInvalid() && !isDisabled();
    const status = (): FieldStatus => view()?.state?.status ?? 'unvalidated';

    /** `name` and `form` for the native controls the field submits through. */
    const submitAttrs = (): Record<string, string> => {
      const current = key();
      if (current === undefined) return {};
      const attrs: Record<string, string> = { name: current };
      const settings = view()?.settings;
      const control = partElement(ctx, 'control');
      // A control outside its form's `<form>` joins it by id, so a native
      // post and reset follow; `contains()` doesn't change when it does.
      if (settings?.element && control && !settings.element.contains(control)) {
        attrs.form = settings.id;
      }
      return attrs;
    };

    const controls = (): readonly Element[] => {
      if (handed?.submitControls) return handed.submitControls();
      const control = partElement(ctx, 'control');
      return control && nativeKindOf(control) ? [control] : [];
    };

    // Registering (Form spec, Registering).
    /**
     * The control's own default, where the field's default is the value the
     * control held when the field first bound (an element adopts it): what
     * the control held is the user's change, not the default.
     */
    let adoptedOver: { readonly held: unknown; readonly own: unknown } | null =
      null;
    const defaultOf = (): unknown => {
      const fallback = valueOf().getDefault();
      return adoptedOver && Object.is(fallback, adoptedOver.held)
        ? adoptedOver.own
        : fallback;
    };

    const registrationFor = (path: Path): FieldRegistration => ({
      path,
      options: () => {
        const current = formProps();
        const fallback = defaultOf();
        return {
          validate: current.validate,
          trigger: current.validationTrigger,
          defaultTrigger: handed?.defaultTrigger ?? 'blur',
          delay: current.validationDelay,
          messages: current.validationMessages,
          dependsOn: current.dependsOn,
          isEqual: current.isEqual,
          shouldPreserve: current.shouldPreserve,
          hasDefault: fallback !== undefined,
          defaultValue: fallback === undefined ? undefined : toForm(fallback),
          isRequired: props.isRequired(),
          isDisabled: props.isDisabled(),
          isReadOnly: props.isReadOnly(),
          kind: handed?.kind ?? controlKindOf(partElement(ctx, 'control')),
        };
      },
      check: handed?.check,
      control: () => partElement(ctx, 'control'),
      element: () => partElement(ctx, 'root') ?? partElement(ctx, 'control'),
      focusTarget: () => handed?.focusTarget?.() ?? partElement(ctx, 'control'),
      hasFocus: isFocusWithin,
      settle: () => handed?.settle?.(),
      ownError: () => {
        const error = ownError();
        return error && !error.isPassive ? error.message : null;
      },
      announcement: () =>
        references(
          isRendered('label') ? ctx.ids.label : props.labelledBy(),
          isRendered('error') ? ctx.ids.error : undefined,
        ),
      submitControls: controls,
    });

    let registered:
      | { readonly form: unknown; readonly key: string; release(): void }
      | undefined;
    /**
     * Whether the field has bound once: only its first bind takes what the
     * control holds. After that the value lives in the form, which a field
     * that moves, restarts or changes its name doesn't overwrite.
     */
    let hasBound = false;
    const release = () => {
      registered?.release();
      registered = undefined;
    };
    /** What the control holds apart from its own default, and that default. */
    const readHeld = ():
      { readonly value: unknown; readonly ownDefault: unknown } | undefined => {
      if (handed) return handed.readControl?.();
      const control = partElement(ctx, 'control');
      const kind = nativeKindOf(control);
      if (!control || kind === null || kind === 'multiple') return undefined;
      const value = readNative(control, kind);
      const ownDefault = untouchedOf(control, kind);
      return Object.is(value, ownDefault) ? undefined : { value, ownDefault };
    };
    /**
     * Whether `held` is the field's default, taken from the control: that of an
     * element, whose markup gives it later. React and Vue have theirs from the
     * start, and what they show can be the form's instead.
     */
    const isAdopted = (held: unknown): boolean => {
      const own = valueOf().getDefault();
      return (
        !hasOwnDefault &&
        own !== undefined &&
        Object.is(toForm(held), toForm(own))
      );
    };
    /** Whether the instance starts for the first time. */
    let isStarting = false;
    /** The field's own value; none where the page's code holds it. */
    const ownValue = (): unknown => {
      isAlone = true;
      try {
        return valueOf().isControlled() ? undefined : valueOf().get();
      } finally {
        isAlone = false;
      }
    };
    let ownFirst: unknown;
    /**
     * What a person changed in a field that ran before its form was there
     * (#687): its own value, which isn't its default.
     */
    const readChanged = (): ReturnType<typeof readHeld> => {
      const value = isStarting ? undefined : ownValue();
      const ownDefault = valueOf().getDefault() ?? ownFirst;
      return value === undefined || isSameValue(value, ownDefault)
        ? undefined
        : { value, ownDefault };
    };
    /**
     * The same for the ticks from before its start that a group took as its
     * default: they win over the form's. Asked a microtask later, when the
     * form that was just defined has its `defaultValues`.
     */
    const handOverTicks = (path: Path) => {
      const ticks = isStarting ? undefined : handed?.markupDefault?.();
      const isTicked = (controls() as readonly HTMLInputElement[]).some(
        isTickedEarly,
      );
      const mine = registered;
      if (ticks === undefined || !isTicked) return;
      queueMicrotask(() => {
        const form = registered === mine ? bound() : undefined;
        if (!form || isSameValue(toForm(ticks), form.api.read(path))) return;
        ctx.batch(() => form.api.write(path, toForm(ticks)));
      });
    };
    /**
     * Whether the field takes what a person did before the start, `held`, as
     * their change itself, as outside a form: it reports it, and the form gets
     * it with that (#623). An element has it as its default, and says nothing.
     */
    const willReport = (held: unknown): boolean => {
      const control = partElement(ctx, 'control');
      if (!isStarting || !control || isDisabled() || isReadOnly()) return false;
      if (!handed) return isChangedEarly(control);
      return (
        !isAdopted(held) &&
        (handed.kind === 'checkbox' || isEdited(control as HTMLInputElement))
      );
    };
    const register = () => {
      const form = bound();
      const current = key();
      if (
        registered &&
        registered.form === form?.instance &&
        registered.key === current
      ) {
        return;
      }
      release();
      if (!form || current === undefined) return;
      const path = pathOf(current);
      // A value the control holds apart from its own default is the
      // user's: the form takes it (Form spec, Defaults).
      const isFirst = !hasBound;
      hasBound = true;
      const held = isFirst ? (readHeld() ?? readChanged()) : undefined;
      // Compared as the form holds them: an adopted default can be text.
      const fallback = valueOf().getDefault();
      if (held && isAdopted(held.value)) {
        adoptedOver = { held: fallback, own: held.ownDefault };
      }
      registered = {
        form: form.instance,
        key: current,
        release: form.api.register(registrationFor(path)),
      };
      if (held && !Object.is(toForm(held.value), form.api.read(path))) {
        if (!willReport(held.value)) form.api.write(path, toForm(held.value));
      }
      adoptMarkupDefault();
      if (isFirst && !held) handOverTicks(path);
    };
    /**
     * The default the markup gives, as a native form resets to it: a
     * group's checked controls, or the own default of Field alone's native
     * control (its `value` attribute, its `checked`, a select's selected
     * option).
     */
    const markupDefault = (): unknown => {
      if (handed) return handed.markupDefault?.();
      const control = partElement(ctx, 'control');
      const kind = nativeKindOf(control);
      return control && kind && kind !== 'multiple'
        ? nativeDefaultOf(control, kind)
        : undefined;
    };
    /**
     * The field's default for the form where it registered without one: its
     * own, which can come later (the rows of a TagField's markup, #678), else
     * the markup's.
     */
    const adoptable = () =>
      registered ? (valueOf().getDefault() ?? markupDefault()) : undefined;
    const adoptMarkupDefault = () => {
      const value = adoptable();
      if (value === undefined) return;
      bound()?.api.adoptDefault(pathOf(registered!.key), toForm(value));
    };
    // Changed before the page's scripts ran (#518, #595): read once, before
    // the binder writes the value over it. Only where this control or its label
    // was in the page before the field: Vue sets a value the way a person does.
    const page = (ctx.env.document ?? globalThis.document) as
      Document | undefined;
    const served = [ctx.ids.label, ctx.ids.control].map(
      (id) => page?.getElementById?.(id) ?? null,
    );
    /** Whether a person changed Field alone's native control in that page. */
    const isChangedEarly = (control: HTMLElement): boolean => {
      const kind = nativeKindOf(control);
      if (!kind) return false;
      if (!served.includes(control)) {
        const label = partElement(ctx, 'label');
        if (!label || !served.includes(label)) return false;
      }
      return (
        JSON.stringify(readNative(control, kind)) !==
        JSON.stringify(untouchedOf(control, kind))
      );
    };
    let isNew = true;
    ctx.effect(() => {
      isStarting = isNew;
      if (isNew) ownFirst = ownValue();
      register();
      isStarting = isNew = false;
      return release;
    });
    let hasServed = served.some(Boolean);
    ctx.effect(() => {
      if (!hasServed) return;
      hasServed = false;
      const control = partElement(ctx, 'control');
      if (handed || !control) return;
      // Another radio of its native group was picked: writing this one as
      // checked would uncheck that one, so it waits until all have asked.
      const input = control as HTMLInputElement;
      if (
        input.type === 'radio' &&
        !input.checked &&
        hasOwner() &&
        props.value.get() === true &&
        pickedBeside(input)
      ) {
        early.set({ value: false });
        const inTurn = (onDone: () => void) =>
          askInTurn(control, () => undefined, onDone);
        // The others start in this task, and stand in line by its own turn.
        inTurn(() => inTurn(() => early.set(null)));
        return;
      }
      if (isDisabled() || isReadOnly() || !isChangedEarly(control)) return;
      const kind = nativeKindOf(control)!;
      const value = readNative(control, kind);
      const isSame = (other: unknown) =>
        JSON.stringify(value) === JSON.stringify(other);
      if (props.value.isControlled()) {
        const held = props.value.get();
        if (
          isSame(
            kind === 'multiple'
              ? JSON.parse(keysOf(held))
              : nativeValueOf(kind, held),
          )
        ) {
          return;
        }
        // Not written over, for the caret in it.
        early.set({ value });
      }
      askInTurn(
        control,
        () => {
          props.value.set(value, changeOf('input', undefined, control));
        },
        () => early.set(null),
      );
    });
    ctx.watch(() => bound()?.instance, register);
    ctx.watch(key, register);
    ctx.watch(adoptable, adoptMarkupDefault);

    // A `<select>` whose options come later or are replaced (#623): the
    // browser chooses anew, and tells nobody. While a form or the consumer
    // holds the value, it ends as it would have with those options from the
    // start. An observer, since a value whose option has come must show then,
    // not once somebody reads the form.
    partEffect(
      ctx,
      'control',
      (element) => {
        const view = element.ownerDocument.defaultView;
        if (element.localName !== 'select' || !view) return;
        const control = element as HTMLSelectElement;
        const read = () => Array.from(control.options, ({ value }) => value);
        let known = read();
        const onOptions = () => {
          const before = known;
          const options = read();
          // None at all: they are on their way, and the form keeps its value.
          if (options.length === 0) return;
          known = options;
          adoptMarkupDefault();
          const held = String(props.value.get() ?? '');
          if (
            !registered ||
            control.multiple ||
            options.includes(held) ||
            !before.includes(held)
          ) {
            return writeNative();
          }
          // Its option is gone. Read from a copy: the binder may have written
          // the old value already, which leaves the control empty.
          bound()?.api.follow(
            pathOf(registered.key),
            nativeDefaultOf(control, 'value'),
          );
        };
        const observer = new view.MutationObserver(() => ctx.batch(onOptions));
        observer.observe(control, {
          childList: true,
          subtree: true,
          characterData: true,
          attributeFilter: ['value'],
        });
        return () => observer.disconnect();
      },
      () => !handed && props.value.isControlled(),
    );

    // Focus leaving a bound field is a blur for its form. Not when only the
    // window lost focus, nor when focus passed on its way into a dialog that
    // opens: the person left nothing (#588).
    const passing = passingFocus(
      () =>
        (partElement(ctx, 'control') ?? partElement(ctx, 'root'))
          ?.ownerDocument,
    );
    const leave = createLeave(ctx);
    ctx.watch(isFocusWithin, (isIn) => {
      if (isIn) return passing.arrive();
      if (!registered || passing.isPassing()) return;
      const control = partElement(ctx, 'control');
      leave(
        control ?? partElement(ctx, 'root'),
        () => handed?.holdsFocus?.() ?? holdsFocus(control),
        () => registered && bound()?.api.blurred(registered.key),
      );
    });

    // A new error is announced as Cube UI Kit's `role="alert"` would read
    // it, through the live announcer. An error already shown on start is not.
    let spoken = '';
    const speak = (element: HTMLElement) => {
      spoken = textOf(element);
      announce(spoken, { document: element.ownerDocument });
    };
    ctx.watch(isErrorShown, (isShown) => {
      const error = partElement(ctx, 'error');
      if (isShown && error && !bound() && ownError() === null) speak(error);
    });
    // While shown, new text is announced too: the consumer owns it.
    partEffect(
      ctx,
      'error',
      (error) => {
        spoken = textOf(error);
        const view = error.ownerDocument.defaultView;
        if (!view) return;
        const observer = new view.MutationObserver(() => {
          if (textOf(error) !== spoken) speak(error);
        });
        observer.observe(error, {
          childList: true,
          characterData: true,
          subtree: true,
        });
        return () => observer.disconnect();
      },
      () => isErrorShown() && !bound() && ownError() === null,
    );

    // A composer's own error is announced on each attempt, bound or not, as
    // an error that appears: the error part's text once the binder wrote
    // it, else the message itself.
    ctx.watch(ownError, (error) => {
      if (error === null || error.isSilent) return;
      ctx.afterFlush(() => {
        const element = partElement(ctx, 'error');
        const doc =
          element?.ownerDocument ??
          partElement(ctx, 'control')?.ownerDocument ??
          (ctx.env.document as Document | undefined);
        if (element && !element.hidden && textOf(element)) {
          spoken = textOf(element);
          announce(spoken, { document: element.ownerDocument });
        } else if (doc) {
          announce(error.message, { document: doc });
        }
      });
    });

    // A bound field's errors come from its checks, so what is said depends
    // on why they changed (Form spec, Live announcements).
    const shownError = () =>
      isErrorShown() && view() && ownError() === null ? errors()[0] : null;
    const say = (isBlur: boolean) =>
      ctx.afterFlush(() => {
        const error = partElement(ctx, 'error');
        if (!error) return;
        spoken = textOf(error);
        const ids = isBlur
          ? references(
              isRendered('label') ? ctx.ids.label : props.labelledBy(),
              ctx.ids.error,
            )
          : ctx.ids.error;
        if (ids && spoken) {
          announce(
            { 'aria-labelledby': ids },
            {
              document: error.ownerDocument,
              politeness: isBlur ? 'polite' : 'assertive',
            },
          );
        }
      });
    let blurTimer: ReturnType<typeof setTimeout> | undefined;
    ctx.effect(() => () => clearTimeout(blurTimer));
    ctx.watch(shownError, (error, previous) => {
      if (error === null || error === undefined) return;
      const cause = view()?.cause;
      const hasFocus = isFocusWithin();
      // On blur, focus moves on to another field: the message names its own
      // field, and comes once the reader has started on that one, politely, so
      // it reads both (#484). A blur the press on a submit button caused is the
      // submit's, which moves focus to it.
      if (cause === 'blur') {
        if (bound()?.api.isSubmitPressed()) return;
        clearTimeout(blurTimer);
        blurTimer = setTimeout(() => {
          // Focus that came back reads the error with the control.
          if ((shownError() ?? null) !== null && !isFocusWithin()) say(true);
        }, BLUR_DELAY);
        return;
      }
      // New text while the control has focus: its description holds it.
      if (previous !== null && previous !== undefined && hasFocus) return;
      if (cause === 'change' || (cause === 'dependency' && hasFocus)) {
        say(false);
      }
    });

    if (isDevelopmentMode) {
      // A label or message with no control links to nothing; the likely
      // cause is a field wrapped around a UniAria input, which has its own.
      ctx.effect(() => {
        const check = () => {
          const parts = ['label', 'description', 'error'] as const;
          if (
            partElement(ctx, 'control') ||
            !parts.some((part) => partElement(ctx, part))
          ) {
            return;
          }
          warn(
            'field: a label or message is rendered without a control part, so ' +
              'nothing links to it. A UniAria input renders its own label and ' +
              'messages: put them inside it instead of wrapping it in a field.',
          );
        };
        // Custom elements get their parts while the document parses.
        const doc = (ctx.env.document ?? globalThis.document) as
          Document | undefined;
        if (doc?.readyState === 'loading') {
          doc.addEventListener('DOMContentLoaded', check, { once: true });
          return () => doc.removeEventListener('DOMContentLoaded', check);
        }
        const timer = setTimeout(check);
        return () => clearTimeout(timer);
      });
    }

    return {
      isRendered,
      isErrorShown,
      isInvalid,
      isDisabled,
      /**
       * Whether its native controls take `disabled`: its own `isDisabled`
       * or its form's. A disabled fieldset around them disables them
       * natively, and enables them again at once, where a `disabled` the
       * binder wrote would stay until the watcher runs (Field spec, A
       * disabled fieldset).
       */
      isNativelyDisabled,
      isReadOnly,
      isBound: () => bound() !== undefined,
      hasOwner,
      errors,
      status,
      view,
      submitAttrs,
      value: () => valueOf().get(),
      /** What Field writes to its native control. */
      written: () =>
        props.value.isControlled()
          ? nativeValueOf(
              native.get(),
              (early.get() ?? { value: props.value.get() }).value,
            )
          : undefined,
      native: () => (handed ? null : native.get()),
      /** Field alone follows its control's value and focus. */
      controlHandlers: () => (handed ? undefined : controlHandlers),
      /** Whether `name` and `form` go on the control part. */
      isControlSubmitted: () =>
        key() !== undefined && (handed?.isControlSubmitted ?? true),
      /**
       * Binds a composing field's value to the form instead of Field's own
       * (Form spec, Field binds). Call it once, in the composer's `setup()`.
       */
      bindValue<T>(binding: FieldBinding<T>) {
        props.value.bind(() => null);
        handed = binding as FieldBinding<unknown>;
        bindTo(handed.value);
        hasOwnDefault = handed.value.getDefault() !== undefined;
      },
      /** A user's change from a custom control (Form spec, Actions). */
      setValue: (value: unknown) => valueOf().set(value),
      /**
       * Shows a composer's own error ahead of the form's, while `read`
       * returns one (TagField's refusal). Call it once, in the composer's
       * `setup()`.
       */
      showOwnError(read: () => FieldOwnError | null) {
        readOwnError = read;
      },
      ownError,
    };
  },
  expose({ props, api }) {
    const view = api.view();
    const state = view?.state;
    return {
      value: api.value(),
      isInvalid: api.isInvalid(),
      isRequired: props.isRequired(),
      isDisabled: api.isDisabled(),
      isErrorShown: api.isErrorShown(),
      errors: api.errors(),
      status: api.status(),
      isTouched: state?.isTouched ?? false,
      isDirty: state?.isDirty ?? false,
      isBound: view !== undefined,
    };
  },
  connect({ props, ids, api }) {
    const isInvalid = api.isInvalid();
    const isRequired = props.isRequired();
    const isDisabled = api.isDisabled();
    const isErrorShown = api.isErrorShown();
    const controlId = ids.control;
    const state = {
      'data-invalid': flag(isInvalid),
      'data-required': flag(isRequired),
      'data-disabled': flag(isDisabled),
      'data-validating': flag(api.status() === 'validating'),
    };
    const has = api.isRendered;
    const errors = api.errors();
    // Field alone writes its native control while a form or the consumer
    // controls the value; otherwise the control keeps what it holds.
    const written = api.written();
    const properties =
      written === undefined
        ? undefined
        : typeof written === 'boolean'
          ? { checked: written }
          : { value: written };
    const control: DomPartProps = {
      attrs: {
        id: controlId,
        'aria-labelledby': references(
          has('label') ? ids.label : undefined,
          props.labelledBy(),
        ),
        'aria-describedby': references(
          has('description') ? ids.description : undefined,
          // Screen readers read a hidden element a reference points at.
          isErrorShown && has('error') ? ids.error : undefined,
          props.describedBy(),
        ),
        // Removed, never "false", which reads "not invalid".
        'aria-invalid': isInvalid ? 'true' : undefined,
        // Not the native `required`, which starts the browser's validation.
        'aria-required': isRequired ? 'true' : undefined,
        ...state,
        ...(api.isControlSubmitted() ? api.submitAttrs() : {}),
      },
      ...(api.controlHandlers() ? { on: api.controlHandlers() } : {}),
      ...(properties ? { properties } : {}),
    };
    return {
      root: { attrs: state },
      label: {
        attrs: {
          id: ids.label,
          // Native labelling: clicks focus the control, and it is named
          // before JavaScript runs.
          for: props.labelElementType() === 'label' ? controlId : undefined,
          ...state,
        },
      },
      control,
      description: { attrs: { id: ids.description, ...state } },
      error: {
        attrs: { id: ids.error, hidden: flag(!isErrorShown), ...state },
      },
      // Element-owned: a composer's own error, else the first error, when
      // it is text (Form spec, Errors shown).
      errorText: {
        attrs: state,
        properties: {
          textContent:
            api.ownError()?.message ??
            (typeof errors[0] === 'string' ? errors[0] : ''),
        },
      },
    };
  },
  // Listed on its own only while it shows errors (agent bridge spec,
  // Finding components): its control carries its label otherwise.
  agent: { isShown: (state) => state.isErrorShown },
});
