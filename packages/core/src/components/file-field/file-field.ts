/**
 * FileField (`./spec.md`): choosing, dropping and pasting files. The control is the
 * browser's own `<input type="file">`, laid invisibly over a label that looks
 * like the button, so it opens the dialog, takes the keyboard and submits
 * before any script runs. Field labels it.
 *
 * - **The input takes the press itself.** Left to the label, a press that
 *   moves a little selects its text and opens nothing.
 * - **The value** is a list of files, which the input holds too, written
 *   through a `DataTransfer`: the browser submits it. A choice is taken on
 *   `input`, before `change`, so the page's listeners find every file.
 *   Chromium makes a new object for the same file, so files are compared by
 *   name, type, size and time.
 * - **Refused files** never join the value. Their message is Field's own
 *   error, one that doesn't fail a submit.
 * - **Removing** moves the focus and is announced only for a press; an
 *   action does neither.
 *
 * What is chosen shows in the element-owned `value` part, so choosing renders
 * nothing. Who gets files that are dropped or pasted is `dom/file-drop.ts`'s.
 */

import { isDevelopmentMode, warn } from '#dev';

import {
  announce,
  changeOf,
  createDescription,
  createFocus,
  createHover,
  createItemHover,
  createItemPress,
  createPressFocus,
  followItems,
  localeOf,
  mergeHandlers,
  partEffect,
  partElement,
  watchLanguage,
} from '../../dom';
import type { DomItemPartProps, DomPartProps, PressEvent } from '../../dom';
import { createFileDrop, followPastes } from '../../dom/file-drop';
import type { FileDropScope } from '../../dom/file-drop';
import { onFormReset } from '../../dom/form-reset';
import { modalityTrackerFor } from '../../dom/modality';
import { createBaseStyle } from '../../dom/base-style';
import { createOwnAttributes } from '../../dom/own-attributes';
import { createPendingCommit } from '../../dom/pending-commit';
import { followRestored } from '../../dom/restored';
import { canonicalLocale } from '../../collections';
import type { ChangeOptions, ItemPartProps, PartProps } from '../../runtime';
import { bindable, defineBehavior, event, prop } from '../../runtime';
import { NO_ITEM_PARTS, button } from '../button/button';
import { formFieldProps, readFormProps } from '../field/binding';
import {
  labelControl,
  labellingProps,
  nativelyDisabled,
  validityProps,
} from '../field/labelling';
import { formLink } from '../form/link';
import type { Name } from '../form/values';
import { linkTooltip, tooltipLink } from '../tooltip/link';
import {
  checkFiles,
  getFileKey,
  hasSameFiles,
  isSameList,
  messageFor,
} from './files';
import type {
  FileItem,
  FileRejection,
  FileRejectionDetails,
  ValidateFile,
} from './files';

const flag = (isOn: boolean): string | undefined => (isOn ? '' : undefined);

const NONE: readonly File[] = [];

/** By its tag, for a file of another window too. */
const isFile = (value: unknown): value is File =>
  Object.prototype.toString.call(value) === '[object File]';

/** Lays the input over its trigger (spec, The press). */
const INPUT_BASE = createBaseStyle({
  position: 'absolute',
  inset: '0px',
  width: '100%',
  height: '100%',
  opacity: '0',
  cursor: 'inherit',
  'box-sizing': 'border-box',
  // Moves the browser's own button out of the box.
  'padding-inline-start': '100%',
  overflow: 'hidden',
});

const TRIGGER_BASE = createBaseStyle({ position: 'relative' });

/** Said by name up to here, then as a number. */
const NAMED = 3;

const spokenNames = (verb: string) => (names: readonly string[]) =>
  `${verb} ${names.length > NAMED ? `${names.length} files` : names.join(', ')}`;

const valueText = (files: readonly File[]): string =>
  files.length === 0
    ? 'No file chosen'
    : files.length === 1
      ? files[0]!.name
      : `${files.length} files`;

/** What `open()` asks the dialog for, that one time. */
export interface FileDialogOptions {
  /** Asks a phone for its camera: `environment` for the back one. */
  readonly capture?: 'user' | 'environment';
  /** The types it offers, instead of the field's. */
  readonly accept?: string;
}

export const fileField = defineBehavior({
  name: 'file-field',
  parts: [
    'root',
    'label',
    'trigger',
    'input',
    'value',
    'dropZone',
    'list',
    'clear',
    'description',
    'error',
    'errorText',
  ],
  itemParts: ['item', 'remove'],
  links: [tooltipLink, formLink],
  props: {
    value: bindable<readonly File[]>(NONE, { attribute: false }),
    allowsMultiple: prop(false, {
      attribute: 'multiple',
      adopt: { part: 'input', property: 'multiple' },
    }),
    accept: prop<string | undefined>(undefined, {
      type: 'string',
      adopt: { part: 'input', attribute: 'accept' },
    }),
    maxFiles: prop(Infinity),
    maxSize: prop(Infinity),
    validateFile: prop<ValidateFile | undefined>(undefined, {
      attribute: false,
    }),
    fileScope: prop<FileDropScope>('field'),
    getValueText: prop<(files: readonly File[]) => string>(valueText, {
      attribute: false,
    }),
    removeLabel: prop('Remove'),
    clearLabel: prop('Clear'),
    rejectionMessage: prop<
      ((rejections: readonly FileRejectionDetails[]) => string) | undefined
    >(undefined, { attribute: false }),
    addAnnouncement: prop<(names: readonly string[]) => string>(
      spokenNames('Added'),
      { attribute: false },
    ),
    removeAnnouncement: prop<(names: readonly string[]) => string>(
      spokenNames('Removed'),
      { attribute: false },
    ),
    requiredDescription: prop('Required'),
    locale: prop<string | undefined>(undefined, { type: 'string' }),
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
    filesChange: event<readonly FileItem[]>(),
    filesReject: event<readonly FileRejection[]>({ hasDetails: true }),
    focusChange: event<boolean>(),
  },
  actions: ['open', 'addFiles', 'removeFile', 'clear'],
  setup(ctx) {
    const { props } = ctx;
    const inputElement = () =>
      partElement(ctx, 'input') as HTMLInputElement | null;

    const isRendered = ctx.state(false);
    partEffect(ctx, 'trigger', () => {
      isRendered.set(true);
      return () => isRendered.set(false);
    });
    // A native `required` of the consumer's is read by itself (Required).
    const required = createDescription(ctx, {
      part: 'input',
      text: () =>
        props.isRequired() && !inputElement()?.hasAttribute('required')
          ? props.requiredDescription()
          : '',
    });
    const tooltip = linkTooltip(ctx, {
      hover: 'trigger',
      focus: 'input',
      text: ['trigger'],
      textFallback: null,
    });
    const labelling = labelControl(ctx, {
      control: 'input',
      controlId: props.inputId,
      labelledBy: () => [
        isRendered.get() ? ctx.ids.trigger : undefined,
        tooltip.labelledBy(),
      ],
      describedBy: () => [tooltip.describedBy(), required.id()],
    });
    const { isDisabled, isReadOnly } = labelling.api;
    const isLocked = () => isDisabled() || isReadOnly();

    // The value: a list, of one file at most on a single field.
    const files = ctx.memo(
      () => [props.value.get(), props.allowsMultiple()] as const,
      (value, allowsMultiple): readonly File[] => {
        if (!Array.isArray(value)) return NONE;
        const list = value.every(isFile) ? value : value.filter(isFile);
        if (isDevelopmentMode && list !== value) {
          warn(
            'file-field: a value that is no File, such as an address or a ' +
              'draft read from JSON, is left out.',
          );
        }
        return allowsMultiple || list.length < 2 ? list : list.slice(0, 1);
      },
    );

    // In a form, the form holds the file, or the list of them.
    let fromForm: unknown;
    let asFiles: readonly File[] = NONE;
    const focus = createFocus(ctx, 'input');
    ctx.watch(focus.isFocused, (isFocused) =>
      ctx.emit('focusChange', isFocused),
    );
    labelling.api.bindValue<readonly File[]>({
      value: props.value,
      link: (select) => ctx.link(formLink, select),
      props: () => readFormProps(props),
      // Field asks for an unset default too.
      toForm: (value: readonly File[] | undefined) =>
        props.allowsMultiple() ? value : (value?.[0] ?? null),
      toField: (value) => {
        if (Object.is(value, fromForm)) return asFiles;
        fromForm = value;
        asFiles = Array.isArray(value)
          ? (value as readonly File[])
          : value
            ? [value as File]
            : NONE;
        return asFiles;
      },
      get kind() {
        return props.allowsMultiple() ? ('files' as const) : ('file' as const);
      },
      defaultTrigger: 'change',
      // The dialog takes the window's focus, and leaves the input the page's.
      isFocusWithin: () => {
        const input = inputElement();
        return (
          focus.isFocused() ||
          (input !== null && input.ownerDocument.activeElement === input)
        );
      },
      // Taken before the form was there: an element can upgrade before its
      // form. What is in the input as the field starts is checked first.
      readControl: () => {
        const held = [...(inputElement()?.files ?? [])];
        return isNew || isSameList(held, props.value.getDefault() ?? NONE)
          ? undefined
          : { value: held, ownDefault: NONE };
      },
    });

    /** Has the input hold `list`, for the browser to submit. */
    const writeInput = (list: readonly File[] = files()) => {
      const input = inputElement();
      if (!input || isSameList([...(input.files ?? [])], list)) return;
      const { DataTransfer: Transfer } = input.ownerDocument.defaultView ?? {};
      if (!Transfer) return;
      const data = new Transfer();
      for (const file of list) data.items.add(file);
      input.files = data.files;
    };
    ctx.watch(files, () => writeInput());
    partEffect(ctx, 'input', () => writeInput());

    // Refused files (spec, Refused files).
    interface Refused {
      readonly details: readonly FileRejectionDetails[];
      readonly shown: readonly FileRejection[];
      /** Field's own error: a new object is announced. */
      readonly error: {
        message: string;
        readonly isPassive: true;
        readonly isSilent: boolean;
        readonly over: readonly unknown[];
      } | null;
    }
    const ACCEPTED: Refused = { details: [], shown: [], error: null };
    const refused = ctx.state<Refused>(ACCEPTED);
    const inherited = ctx.state('en-US');
    partEffect(ctx, 'root', (root) => {
      const read = () => inherited.set(localeOf(root) ?? 'en-US');
      read();
      return watchLanguage(root.ownerDocument, () => ctx.batch(read));
    });
    const textOf = (list: readonly FileRejectionDetails[]): string =>
      props.rejectionMessage()?.(list) ??
      messageFor(list, canonicalLocale(props.locale()) ?? inherited.get());
    const refuse = (
      details: readonly FileRejectionDetails[],
      isSilent = false,
    ) => {
      const message = details.length > 0 ? textOf(details) : '';
      refused.set(
        details.length === 0
          ? ACCEPTED
          : {
              details,
              shown: details.map((each) => ({
                ...each,
                message: textOf([each]),
              })),
              error: message
                ? {
                    message,
                    isPassive: true,
                    isSilent,
                    over: labelling.api.errors(),
                  }
                : null,
            },
      );
    };
    const forgive = () => {
      if (refused.get() !== ACCEPTED) refused.set(ACCEPTED);
    };
    labelling.api.showOwnError(() => refused.get().error);
    ctx.watch(isLocked, (isNow) => {
      if (isNow) forgive();
    });

    ctx.watch(files, (now, before) => {
      if (isSameList(now, before)) return;
      if (now.length < before.length) forgive();
      ctx.emit(
        'filesChange',
        now.map((file) => ({ key: getFileKey(file), file })),
      );
    });

    // What a change says or focuses, once the value took it.
    const pending = createPendingCommit(ctx, {
      read: files,
      // An owner may sort the files, or make new objects of them.
      isSame: hasSameFiles,
    });
    const say = (message: string) => {
      const document = inputElement()?.ownerDocument;
      if (message && document) {
        announce(message, { politeness: 'polite', document });
      }
    };
    const namesOf = (list: readonly File[]) => list.map(({ name }) => name);

    /** Asks for `next`, the input already holding it, as a native one does. */
    const setFiles = (
      next: readonly File[],
      change: ChangeOptions,
      onTaken?: () => void,
    ): boolean => {
      writeInput(next);
      const isTaken = props.value.set(next, change);
      const isControlled = props.value.isControlled();
      if (!isTaken || isControlled) writeInput();
      pending.after(next, isTaken, isControlled, () => onTaken?.());
      return isTaken;
    };

    /** Takes the files of one choice: skips, checks, adds and refuses. */
    const receive = (
      chosen: readonly File[],
      change: ChangeOptions,
      isSilent = false,
      folders: readonly File[] = [],
    ): boolean => {
      if (isLocked() || chosen.length + folders.length === 0) {
        writeInput();
        return false;
      }
      const held = files();
      const allowsMultiple = props.allowsMultiple();
      let checked;
      try {
        checked = checkFiles(
          chosen,
          held,
          {
            allowsMultiple,
            accept: props.accept(),
            maxFiles: props.maxFiles(),
            maxSize: props.maxSize(),
            validateFile: props.validateFile(),
          },
          folders,
        );
      } finally {
        // A check of the app's that throws: unchecked files aren't sent.
        if (!checked) writeInput();
      }
      const { accepted, rejected } = checked;
      forgive();
      let isTaken = false;
      if (accepted.length > 0) {
        const next = allowsMultiple ? [...held, ...accepted] : accepted;
        isTaken = setFiles(next, change, () => {
          if (!isSilent) say(props.addAnnouncement()(namesOf(accepted)));
        });
      } else writeInput();
      if (rejected.length > 0) {
        refuse(rejected, isSilent);
        ctx.emit('filesReject', refused.get().shown, change);
      }
      return isTaken;
    };

    /**
     * What the browser left in the input: a choice, or on `cancel` a file of
     * the same path that changed on disk.
     */
    let taken: readonly File[] | null = null;
    const takeInput = (inputEvent: Event) => {
      const input = inputElement();
      if (!input || inputEvent.target !== input) return;
      const now = [...(input.files ?? [])];
      // Where the input can't be written (jsdom), `change` finds the choice
      // that `input` took.
      const isTaken =
        inputEvent.type === 'change' && !!taken && isSameList(now, taken);
      taken = inputEvent.type === 'input' ? now : null;
      if (isTaken || isSameList(now, files())) return;
      receive(now, changeOf('input', inputEvent, input));
    };

    // Chosen before the scripts ran, or put back by the browser: once, with
    // no event, and nothing is said (#518, #583). A choice made while the
    // field was stopped is taken too: React's Suspense can hide it while the
    // dialog is open.
    let isNew = true;
    let left: readonly File[] = NONE;
    ctx.effect(() => {
      const input = inputElement();
      const now = [...(input?.files ?? [])];
      const isEarly = isNew;
      isNew = false;
      if (
        input &&
        now.length > 0 &&
        !isSameList(now, files()) &&
        (isEarly || !isSameList(now, left))
      ) {
        askInTurn(input, () => {
          receive(now, changeOf('input', undefined, input), isEarly);
        });
      }
      return () => {
        left = [...(inputElement()?.files ?? [])];
      };
    });
    let restored: readonly File[] = NONE;
    const askInTurn = followRestored(ctx, inputElement, {
      held: () => {
        restored = [...(inputElement()?.files ?? [])];
        return restored.map(getFileKey);
      },
      value: () => files().map(getFileKey),
      hasOwner: () => labelling.api.hasOwner(),
      take: () => {
        receive(
          restored,
          changeOf('input', undefined, inputElement() ?? undefined),
          true,
        );
      },
      write: () => writeInput(),
    });

    // Dropped and pasted (spec, Dropping, Pasting): one area for both, the
    // root, unless a part of its own takes the drops.
    const root = () => partElement(ctx, 'root');
    const isPageWide = () => props.fileScope() === 'page';
    const drop = createFileDrop(ctx, {
      part: () => partElement(ctx, 'dropZone') ?? root(),
      input: inputElement,
      accept: props.accept,
      maxFiles: () =>
        props.allowsMultiple() ? props.maxFiles() - files().length : 1,
      scope: props.fileScope,
      isDisabled: isLocked,
      onDrop: ({ files: dropped, folders, event: dropEvent }) => {
        receive(dropped, changeOf('drop', dropEvent), false, folders);
      },
    });
    followPastes(ctx, {
      element: root,
      isPageWide,
      isDisabled: isLocked,
      paste: (pasted, pasteEvent) => {
        receive(pasted, changeOf('paste', pasteEvent, inputElement()));
      },
    });

    // A form reset goes back to the default. The native reset empties the
    // input after this event, so it is written again then.
    let initial: readonly File[] | undefined;
    partEffect(ctx, 'input', (element) => {
      initial ??= files();
      const { form } = element as HTMLInputElement;
      if (!form) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const stop = onFormReset(form, (resetEvent) => {
        ctx.batch(() => {
          forgive();
          props.value.reset({
            change: changeOf('reset', resetEvent),
            fallback: initial,
            isEqual: isSameList,
          });
        });
        clearTimeout(timer);
        timer = setTimeout(() => writeInput());
      });
      return () => {
        stop();
        clearTimeout(timer);
      };
    });

    // Removing (spec, The list, Focus).
    const removeElement = (key: string) =>
      ctx.itemElement('remove', key) as HTMLButtonElement | null;
    /**
     * Moves focus once a press removed something, unless the person went
     * elsewhere while its owner was answering.
     */
    const moveFocus = (target: () => HTMLElement | null) => {
      const doc = inputElement()?.ownerDocument;
      const from = doc?.activeElement;
      return () =>
        ctx.afterFlush(() => {
          const now = doc?.activeElement;
          if (now && now !== from && now !== doc.body) return;
          target()?.focus();
        });
    };
    /** Where focus goes once `key`'s button is gone. */
    const afterRemoval = (key: string): (() => void) => {
      const keys = files().map(getFileKey);
      // A removed file takes the refusals with it.
      if (!keys.includes(key)) {
        keys.push(...refused.get().details.map((each) => each.key));
      }
      const buttons = keys
        .map(removeElement)
        .filter((element) => element !== null)
        .sort((a, b) =>
          a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
            ? -1
            : 1,
        );
      const at = buttons.indexOf(removeElement(key)!);
      const target = buttons[at + 1] ?? buttons[at - 1];
      return moveFocus(() => (target?.isConnected ? target : inputElement()));
    };
    const remove = (
      removed: readonly string[],
      change: ChangeOptions,
      onTaken?: (names: readonly string[]) => void,
    ): boolean => {
      if (isLocked()) return false;
      const keys = new Set(removed);
      const { details, error } = refused.get();
      const left = details.filter(({ key }) => !keys.has(key));
      if (left.length < details.length) {
        refuse(left);
        // The same error with other words isn't a new one.
        const next = refused.get().error;
        if (error && next) {
          error.message = next.message;
          refused.set({ ...refused.get(), error });
        }
        onTaken?.([]);
      }
      const held = files();
      const gone = held.filter((file) => keys.has(getFileKey(file)));
      if (gone.length === 0) return left.length < details.length;
      return setFiles(
        held.filter((file) => !gone.includes(file)),
        change,
        () => onTaken?.(namesOf(gone)),
      );
    };
    const removeAll = (
      change: ChangeOptions,
      onTaken?: (names: readonly string[]) => void,
    ): boolean => {
      if (isLocked()) return false;
      forgive();
      const gone = files();
      if (gone.length === 0) return true;
      return setFiles(NONE, change, () => onTaken?.(namesOf(gone)));
    };
    const sayRemoved = (names: readonly string[]) => {
      if (names.length > 0) say(props.removeAnnouncement()(names));
    };

    const removePress = createItemPress(ctx, {
      part: 'remove',
      isDisabled: isLocked,
      onPress: (key, pressEvent: PressEvent) => {
        const focusNext = afterRemoval(key);
        remove(
          [key],
          changeOf('clear', pressEvent, removeElement(key)),
          (names) => {
            sayRemoved(names);
            focusNext();
          },
        );
      },
    });
    const removeHover = createItemHover(ctx, {
      part: 'remove',
      isDisabled: isLocked,
      presses: [removePress],
    });
    // The focused button and whether its focus shows: the button's own.
    const focusedRemove = ctx.state<string | null>(null);
    const isRemoveFocusVisible = ctx.state(false);
    const removeFocus = {
      focusin: (_event: FocusEvent, key: string) => {
        const element = removeElement(key);
        focusedRemove.set(key);
        isRemoveFocusVisible.set(
          (element && modalityTrackerFor(element)?.isFocusVisible()) ?? true,
        );
      },
      focusout: () => focusedRemove.set(null),
    };
    followItems(ctx, focusedRemove.get);
    ctx.watchItems(isLocked);
    ctx.watchItems(files);

    const clearButton = ctx.use(
      button,
      () => ({
        isDisabled: isLocked(),
        onPress: (pressEvent: unknown) => {
          const focusInput = moveFocus(inputElement);
          removeAll(changeOf('clear', pressEvent), (names) => {
            sayRemoved(names);
            focusInput();
          });
        },
      }),
      { parts: { root: 'clear', ...NO_ITEM_PARTS } },
    );

    const hover = createHover(ctx, { part: 'trigger', isDisabled });
    const pressFocus = createPressFocus(ctx, 'input');
    const ownTitle = createOwnAttributes(ctx, 'input', ['title']);

    if (isDevelopmentMode) {
      partEffect(ctx, 'trigger', (trigger) => {
        const input = inputElement();
        if (trigger.localName === 'button') {
          warn(
            'file-field: the trigger is a <button>, which can hold no input. ' +
              'Make it a <label> around the input, or call `open()` from a ' +
              'button of your own.',
          );
        } else if (input && !trigger.contains(input)) {
          warn(
            "file-field: the input isn't inside the trigger, so it doesn't " +
              'lie over it.',
          );
        }
      });
    }

    return {
      field: labelling,
      files,
      rejections: () => refused.get().shown,
      isLocked,
      isDisabled,
      isReadOnly,
      isMultiple: props.allowsMultiple,
      accept: props.accept,
      isFull: () =>
        props.allowsMultiple() && files().length >= props.maxFiles(),
      isFocused: focus.isFocused,
      isFocusVisible: focus.isFocusVisible,
      isHovered: hover.isHovered,
      drop,
      clearButton,
      hoveredRemove: removeHover.hoveredKey,
      pressedRemove: removePress.pressedKey,
      focusedRemove: focusedRemove.get,
      isRemoveFocusVisible: isRemoveFocusVisible.get,
      fileOf: (key: string): File | undefined =>
        files().find((file) => getFileKey(file) === key) ??
        refused.get().details.find((each) => each.key === key)?.file,
      inputTitle: () => ownTitle({ title: '' }),
      triggerHandlers: mergeHandlers(hover.handlers, pressFocus.handlers),
      labelHandlers: pressFocus.handlers,
      inputHandlers: mergeHandlers(
        focus.handlers,
        {
          input: takeInput,
          change: takeInput,
          cancel: takeInput,
          // A label's press and the keyboard come as a click too.
          click: (clickEvent: MouseEvent) => {
            if (isReadOnly()) clickEvent.preventDefault();
          },
        },
        pressFocus.handlers,
      ),
      removeHandlers: mergeHandlers(
        removePress.handlers,
        removeHover.handlers,
        removeFocus,
      ),

      /** Opens the dialog, from a press (spec, Actions). */
      open: (options: FileDialogOptions = {}): void => {
        const input = inputElement();
        if (!input || isLocked()) return;
        const before = (['capture', 'accept'] as const).flatMap((name) => {
          const value = options[name];
          if (value === undefined) return [];
          const had = input.getAttribute(name);
          input.setAttribute(name, value);
          return [[name, had] as const];
        });
        try {
          // Not `showPicker()`, which goes around `click` listeners.
          input.click();
        } finally {
          for (const [name, value] of before) {
            if (value === null) input.removeAttribute(name);
            else input.setAttribute(name, value);
          }
        }
      },
      addFiles: (added: Iterable<File>): boolean =>
        receive([...added], changeOf('action')),
      removeFile: (key: string): boolean => remove([key], changeOf('action')),
      clear: (): boolean => removeAll(changeOf('action')),
      /** The agent bridge's. */
      removeForAgent: (keys: readonly string[]) =>
        remove(keys, changeOf('action')),
      clearForAgent: () => removeAll(changeOf('clear')),
    };
  },
  expose({ props, api }) {
    return {
      value: api.files(),
      rejections: api.rejections(),
      isFull: api.isFull(),
      isDropTarget: api.drop.isDropTarget(),
      isDropRejecting: api.drop.isRejecting(),
      isFileDragActive: api.drop.isFileDragActive(),
      isFocused: api.isFocused(),
      isFocusVisible: api.isFocusVisible(),
      isDisabled: api.isDisabled(),
      isReadOnly: api.isReadOnly(),
      isRequired: props.isRequired(),
      isInvalid: api.field.api.isInvalid(),
      isErrorShown: api.field.api.isErrorShown(),
    };
  },
  connect({ props, api, ids }) {
    const { control, ...parts } = api.field.connect();
    const files = api.files();
    const isEmpty = files.length === 0;
    const state = {
      'data-empty': flag(isEmpty),
      'data-full': flag(api.isFull()),
      'data-readonly': flag(api.isReadOnly()),
      'data-file-drag': flag(api.drop.isFileDragActive()),
      'data-drop-target': flag(api.drop.isDropTarget()),
      'data-drop-rejecting': flag(api.drop.isRejecting()),
    };
    // The input can't be seen, so its focus shows here.
    const focused = {
      'data-focused': flag(api.isFocused()),
      'data-focus-visible': flag(api.isFocusVisible()),
    };
    const withState = (part: PartProps, own = {}): PartProps => ({
      ...part,
      attrs: { ...part.attrs, ...state, ...own },
    });
    const shared = parts.root.attrs;
    const isReadOnly = api.isReadOnly();
    const input: DomPartProps = {
      attrs: {
        ...control.attrs,
        ...state,
        ...api.inputTitle(),
        type: 'file',
        accept: props.accept(),
        multiple: flag(props.allowsMultiple()),
        disabled: flag(api.isDisabled()),
        // ARIA in HTML allows it here, and there is no `readonly`.
        'aria-disabled': isReadOnly ? 'true' : undefined,
      },
      baseStyle: INPUT_BASE,
      on: api.inputHandlers,
    };
    const trigger: DomPartProps = {
      attrs: {
        id: ids.trigger,
        ...shared,
        ...state,
        ...focused,
        'data-hovered': flag(api.isHovered()),
      },
      baseStyle: TRIGGER_BASE,
      on: api.triggerHandlers,
    };
    const clear = api.clearButton.connect().root as DomPartProps;
    return {
      root: {
        ...withState(parts.root, focused),
        // For the drops of a root that is the area itself.
        on: api.drop.handlers,
      },
      label: { ...withState(parts.label), on: api.labelHandlers },
      trigger,
      input: nativelyDisabled(input, api.field.api.isNativelyDisabled()),
      value: {
        attrs: { ...shared, ...state, 'aria-hidden': 'true' },
        properties: { textContent: props.getValueText()(files) },
      },
      dropZone: { attrs: { ...shared, ...state }, on: api.drop.handlers },
      list: {
        attrs: {
          ...shared,
          ...state,
          role: 'list',
          'aria-labelledby': control.attrs['aria-labelledby']?.includes(
            ids.label,
          )
            ? ids.label
            : undefined,
        },
      },
      // Its own focus and hover, over the field's state.
      clear: {
        ...clear,
        attrs: {
          ...shared,
          ...state,
          ...clear.attrs,
          'data-disabled': shared['data-disabled'],
          'aria-label': props.clearLabel(),
          hidden: flag(isEmpty || api.isLocked()),
        },
      },
      description: withState(parts.description),
      error: withState(parts.error),
      errorText: withState(parts.errorText),
    };
  },
  connectItem({ props, api }, part, key) {
    const common = {
      'data-disabled': flag(api.isDisabled()),
      'data-readonly': flag(api.isReadOnly()),
    };
    if (part === 'item') return { attrs: common };
    const isFocused = api.focusedRemove() === key;
    const name = api.fileOf(key)?.name;
    const remove: DomItemPartProps = {
      attrs: {
        type: 'button',
        'aria-label': [props.removeLabel(), name].filter(Boolean).join(' '),
        disabled: flag(api.isLocked()),
        'data-hovered': flag(api.hoveredRemove() === key),
        'data-pressed': flag(api.pressedRemove() === key),
        'data-focused': flag(isFocused),
        'data-focus-visible': flag(isFocused && api.isRemoveFocusVisible()),
        ...common,
      },
      on: api.removeHandlers,
    };
    return remove as ItemPartProps;
  },
  // UI SDK's file input, without what an agent can't do: a dialog needs a
  // person's press, and its JSON holds no file (spec, Agents).
  agent: {
    kind: 'file-input',
    state: {
      value: (state, api) => {
        const names = state.value.map(({ name }) => name);
        return api.isMultiple() ? names : (names[0] ?? null);
      },
      multiple: (_state, api) => api.isMultiple(),
      accept: (_state, api) => api.accept() ?? null,
    },
    actions: {
      remove: {
        args: ['items'],
        run: (api, [keys]) =>
          api.removeForAgent(
            Array.isArray(keys) ? (keys as string[]) : [keys as string],
          ),
      },
      clear: { run: (api) => api.clearForAgent() },
    },
    items: (api) =>
      api
        .files()
        .map((file) => ({ value: getFileKey(file), label: file.name })),
    isClosed: true,
  },
});
