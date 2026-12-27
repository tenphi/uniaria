/**
 * TextField conformance, from the spec approved by @tenphi on 2026-10-15
 * (`packages/core/src/components/text-field/spec.md`): Field composed on a
 * native input or textarea, the value (uncontrolled, controlled and
 * buffered, form reset), disabled and read-only, hover and focus on every
 * part, the wrapper press, public state, render counts and spoken output.
 * Field's own linking is Field's suite. Everything here is phase 3, except
 * what TextField caught up with UI SDK on 2026-12-08 (owner, #362): the
 * `clear` part and Escape, `data-filled`, a textarea that grows, the
 * submit shortcut and filtering keystrokes with `cancel()`, at phase 24.
 * IME composition, which Playwright can't drive in every engine, is left
 * to TextInput's browser tests.
 */

import { defineConformance, h } from '@uniaria/testing';
import type {
  KeyboardInput,
  Mounted,
  TemplateElement,
  TemplateNode,
} from '@uniaria/testing';
import { expect, vi } from 'vitest';

import type {
  TextFieldProps,
  TextFieldState,
  ValueChangeDetails,
} from './types';

type MountedField = Mounted<TextFieldProps, TextFieldState>;

const PHASE = { phase: 3 } as const;
/** A form's reset while a change waits for its owner's answer (#716). */
const LATE_RESET = { phase: 81 } as const;

/** A consumer that answers later hears every text that was shown (#604). */
const LATE = { phase: 69 } as const;

/** Texts whose owner hasn't answered yet as focus leaves (#750). */
const ON_ITS_WAY = { phase: 85 } as const;

/** The catch-up with UI SDK (owner, 2026-12-08, #362). */
const CATCH_UP = { phase: 24 } as const;

const PARTS = ['root', 'wrapper', 'label', 'input', 'description', 'error'];

const STATE_ATTRIBUTES = [
  'data-hovered',
  'data-focused',
  'data-focus-visible',
  'data-disabled',
  'data-readonly',
  'data-invalid',
  'data-required',
];

const EVENTS = ['valueChange', 'focusChange'];

interface EmailOptions {
  readonly input?: TemplateElement;
  /** More markup inside the wrapper, before the input: a prefix, a button. */
  readonly inWrapper?: readonly TemplateNode[];
}

/**
 * A root around a label, a wrapper with an email input, a description and an
 * error.
 */
function email({
  input = h('input', { part: 'input', type: 'email', name: 'email' }),
  inWrapper = [],
}: EmailOptions = {}): TemplateElement {
  return h(
    'div',
    { part: 'root' },
    h('label', { part: 'label' }, 'Email'),
    h('div', { part: 'wrapper' }, ...inWrapper, input),
    h('p', { part: 'description' }, 'We never share it'),
    h('p', { part: 'error' }, 'Enter a valid email'),
  );
}

/** Just a label and the input, as the spec's spoken-output table has it. */
function bare(input = h('input', { part: 'input' })): TemplateElement {
  return h(
    'div',
    { part: 'root' },
    h('label', { part: 'label' }, 'Email'),
    input,
  );
}

/** Types `text` into the focused element, one key press per character. */
async function typeText(
  keyboard: { press(key: string): Promise<void> },
  text: string,
): Promise<void> {
  for (const character of text) await keyboard.press(character);
}

/** The input element, typed. */
function inputOf(mounted: MountedField): HTMLInputElement {
  return mounted.part('input') as HTMLInputElement;
}

/** The `valueChange` details so far, in order. */
function changes(mounted: MountedField): unknown[] {
  return mounted.events
    .filter((event) => event.name === 'valueChange')
    .map((event) => event.detail);
}

/** The `focusChange` details so far, in order. */
function focusChanges(mounted: MountedField): unknown[] {
  return mounted.events
    .filter((event) => event.name === 'focusChange')
    .map((event) => event.detail);
}

/** A state attribute is on every part, or on none. */
function expectOnEveryPart(
  mounted: MountedField,
  attribute: string,
  present: boolean,
): void {
  for (const name of PARTS) {
    expect(
      mounted.part(name).hasAttribute(attribute),
      `${attribute} on ${name}`,
    ).toBe(present);
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function formOf(mounted: MountedField): HTMLFormElement {
  return mounted.container.querySelector('form')!;
}

/** A form with the field and a reset button. */
function inForm(field: TemplateElement): TemplateElement {
  return h('form', null, field, h('button', { type: 'reset' }, 'Reset'));
}

/** The consumer's clear button, named "Clear". */
function clearButton(): TemplateElement {
  return h(
    'button',
    { part: 'clear', type: 'button', 'aria-label': 'Clear' },
    '×',
  );
}

/** The email field with a clear button after the input, in the wrapper. */
function clearable(): TemplateElement {
  return h(
    'div',
    { part: 'root' },
    h('label', { part: 'label' }, 'Email'),
    h(
      'div',
      { part: 'wrapper' },
      h('input', { part: 'input', name: 'email' }),
      clearButton(),
    ),
    h('p', { part: 'description' }, 'We never share it'),
    h('p', { part: 'error' }, 'Enter a valid email'),
  );
}

/** Every part of `clearable()`. */
const CLEARABLE_PARTS = [...PARTS, 'clear'];

/** The events the catch-up scenarios record. */
const SUBMIT_EVENTS = ['valueChange', 'valueSubmit'];

/** The `valueSubmit` details so far, in order. */
function submits(mounted: MountedField): unknown[] {
  return mounted.events
    .filter((event) => event.name === 'valueSubmit')
    .map((event) => event.detail);
}

/**
 * A labelled textarea whose lines are 20px high, with no padding or
 * border, so its height is its lines times 20 while it grows. `style`
 * adds the consumer's own CSS.
 */
function message(style = ''): TemplateElement {
  return h(
    'div',
    { part: 'root' },
    h('label', { part: 'label' }, 'Message'),
    h('textarea', {
      part: 'input',
      name: 'message',
      rows: '1',
      style: `font: 16px/20px monospace; padding: 0; border: 0; width: 240px; resize: none; ${style}`,
    }),
  );
}

/** The textarea's rendered height, in CSS pixels. */
function heightOf(mounted: MountedField): number {
  return mounted.part('input').getBoundingClientRect().height;
}

/** Whether every `keydown` that reached the window was prevented, in order. */
function watchKeydowns(): { prevented: boolean[]; stop(): void } {
  const prevented: boolean[] = [];
  const onKeyDown = (event: KeyboardEvent) => {
    prevented.push(event.defaultPrevented);
  };
  window.addEventListener('keydown', onKeyDown);
  return {
    prevented,
    stop: () => window.removeEventListener('keydown', onKeyDown),
  };
}

/** Holds `modifiers` while pressing `key`. */
async function chord(
  keyboard: KeyboardInput,
  modifiers: readonly string[],
  key: string,
): Promise<void> {
  for (const modifier of modifiers) await keyboard.down(modifier);
  await keyboard.press(key);
  for (const modifier of [...modifiers].reverse()) await keyboard.up(modifier);
}

/** Mod: Meta (Command) on Apple devices, Control elsewhere. */
function mod(): string {
  return /^(Mac|iPhone|iPad)/i.test(navigator.platform) ? 'Meta' : 'Control';
}

/** A change a consumer saw, and whether they cancelled it. */
interface SeenChange {
  readonly value: string;
  readonly reason: string;
  readonly isCanceled: boolean;
}

/**
 * A consumer's `onValueChange` that cancels the values `isRefused` says no
 * to, and every change it saw, in order.
 */
function refusing(isRefused: (value: string) => boolean): {
  seen: SeenChange[];
  onValueChange: (value: string, details: ValueChangeDetails) => void;
} {
  const seen: SeenChange[] = [];
  return {
    seen,
    onValueChange: (value, details) => {
      const isCanceled = isRefused(value);
      if (isCanceled) details.cancel();
      seen.push({ value, reason: details.reason, isCanceled });
    },
  };
}

/** Anything but digits, as a digits-only field refuses. */
function isNotDigits(value: string): boolean {
  return !/^\d*$/.test(value);
}

/** Runs `act` within the second an answer counts for, however slow the page is. */
const inTime = async (act: () => Promise<void>) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    await act();
  } finally {
    vi.useRealTimers();
  }
};

export const textFieldConformance = defineConformance<
  TextFieldProps,
  TextFieldState
>('text-field', ({ scenario, group }) => {
  group('anatomy', () => {
    scenario(
      'composes Field on a native input, with nothing set while idle',
      async ({ mount }) => {
        const mounted = await mount({ template: email() });
        const input = inputOf(mounted);
        const label = mounted.part('label');
        expect(input.tagName).toBe('INPUT');
        expect(label.getAttribute('for')).toBe(input.id);
        expect(input.getAttribute('aria-labelledby')).toBe(label.id);
        expect(input.getAttribute('aria-describedby')).toBe(
          mounted.part('description').id,
        );
        expect(mounted.part('error').hidden).toBe(true);
        for (const name of [
          'disabled',
          'readonly',
          'required',
          'aria-invalid',
          'aria-required',
          'aria-disabled',
          'aria-readonly',
        ]) {
          expect(input.hasAttribute(name), name).toBe(false);
        }
        for (const attribute of STATE_ATTRIBUTES) {
          expectOnEveryPart(mounted, attribute, false);
        }
        expect(input.value).toBe('');
      },
      PHASE,
    );

    scenario(
      'works on a textarea, where Enter adds a line',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: email({
            input: h('textarea', { part: 'input', name: 'bio' }),
          }),
        });
        const input = mounted.part('input') as HTMLTextAreaElement;
        expect(input.tagName).toBe('TEXTAREA');
        expect(mounted.part('label').getAttribute('for')).toBe(input.id);

        input.focus();
        await typeText(keyboard, 'hi');
        await keyboard.press('Enter');
        await typeText(keyboard, 'yo');
        expect(input.value).toBe('hi\nyo');
        expect(mounted.state().value).toBe('hi\nyo');
      },
      PHASE,
    );

    scenario(
      'inputId is the id the label points at',
      async ({ mount }) => {
        const mounted = await mount({
          template: email({
            input: h('input', { part: 'input', id: 'work-email' }),
          }),
          props: { inputId: 'work-email' },
        });
        expect(inputOf(mounted).id).toBe('work-email');
        expect(mounted.part('label').getAttribute('for')).toBe('work-email');
      },
      PHASE,
    );
  });

  group('value', () => {
    scenario(
      'typing reports each change and keeps the text',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: email(), events: EVENTS });
        const input = inputOf(mounted);
        input.focus();
        mounted.clearEvents();

        await typeText(keyboard, 'abc');
        expect(changes(mounted)).toEqual(['a', 'ab', 'abc']);
        expect(input.value).toBe('abc');
        expect(mounted.state().value).toBe('abc');

        await keyboard.press('Backspace');
        expect(changes(mounted).at(-1)).toBe('ab');
        expect(mounted.state().value).toBe('ab');
      },
      PHASE,
    );

    scenario(
      'defaultValue fills the input without reporting a change',
      async ({ mount }) => {
        const mounted = await mount({
          template: email(),
          props: { defaultValue: 'jane' },
          events: EVENTS,
        });
        expect(inputOf(mounted).value).toBe('jane');
        expect(mounted.state().value).toBe('jane');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a controlled value follows props without reporting a change',
      async ({ mount }) => {
        const mounted = await mount({
          template: email(),
          props: { value: 'jane' },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        expect(input.value).toBe('jane');

        await mounted.setProps({ value: 'bob' });
        expect(input.value).toBe('bob');
        expect(mounted.state().value).toBe('bob');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'controlled: the typed text stays while the consumer answers, and a late echo leaves it alone',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          // A text input: an email input has no caret position.
          template: email({
            input: h('input', { part: 'input', name: 'email' }),
          }),
          props: { value: '' },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        input.focus();
        mounted.clearEvents();

        await typeText(keyboard, 'ab');
        expect(changes(mounted)).toEqual(['a', 'ab']);
        expect(input.value).toBe('ab');
        expect(mounted.state().value).toBe('');

        // The consumer answers late: first the echo of the first keystroke.
        await mounted.setProps({ value: 'a' });
        expect(input.value).toBe('ab');
        await mounted.setProps({ value: 'ab' });
        expect(input.value).toBe('ab');
        expect(input.selectionStart).toBe(2);
        expect(mounted.state().value).toBe('ab');
      },
      PHASE,
    );

    for (const isLeftFirst of [false, true]) {
      scenario(
        `controlled: a character typed again before the consumer answered is reported, and stays, ${
          isLeftFirst ? 'left before the answers' : 'left after them'
        }`,
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: email(),
            props: { value: 'ab' },
            events: EVENTS,
          });
          const input = inputOf(mounted);
          input.focus();
          await keyboard.press('End');
          mounted.clearEvents();
          await keyboard.press('Backspace');
          await typeText(keyboard, 'b');
          expect(input.value).toBe('ab');
          expect(changes(mounted)).toEqual(['a', 'ab']);

          if (isLeftFirst) await keyboard.press('Tab');
          await mounted.setProps({ value: 'a' });
          if (!isLeftFirst) expect(input.value).toBe('ab');
          await mounted.setProps({ value: 'ab' });
          if (!isLeftFirst) await keyboard.press('Tab');
          await expect.poll(() => input.value).toBe('ab');
          expect(mounted.state().value).toBe('ab');
          expect(changes(mounted)).toEqual(['a', 'ab']);
        },
        LATE,
      );
    }

    scenario(
      'controlled: a consumer that refuses a text hears the one it holds once that is typed back',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: email(),
          props: { value: 'ab' },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        input.focus();
        await keyboard.press('End');
        mounted.clearEvents();
        await typeText(keyboard, 'c');
        await keyboard.press('Backspace');
        expect(changes(mounted)).toEqual(['abc', 'ab']);
        await keyboard.press('Tab');
        await expect.poll(() => input.value).toBe('ab');
        expect(mounted.state().value).toBe('ab');
        expect(changes(mounted)).toEqual(['abc', 'ab']);
      },
      LATE,
    );

    scenario(
      'controlled: a consumer that answers at once hears each text once',
      async ({ mount, keyboard }) => {
        const holder: { mounted?: MountedField } = {};
        const mounted = await mount({
          template: email(),
          props: {
            value: 'ab',
            onValueChange: (value) => {
              void holder.mounted?.setProps({ value });
            },
          },
          events: EVENTS,
        });
        holder.mounted = mounted;
        const input = inputOf(mounted);
        input.focus();
        await keyboard.press('End');
        mounted.clearEvents();
        for (const key of ['Backspace', 'b', 'c', 'Backspace']) {
          await keyboard.press(key);
          await expect
            .poll(() => mounted.state().value)
            .toBe(changes(mounted).at(-1));
        }
        expect(changes(mounted)).toEqual(['a', 'ab', 'abc', 'ab']);
        expect(input.value).toBe('ab');
      },
      LATE,
    );

    scenario(
      'controlled: a transformed value replaces the typed text at once',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: email(),
          props: { value: '' },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        input.focus();

        await typeText(keyboard, 'a');
        expect(changes(mounted)).toEqual(['a']);
        await mounted.setProps({ value: 'A' });
        expect(input.value).toBe('A');

        await typeText(keyboard, 'b');
        expect(changes(mounted).at(-1)).toBe('Ab');
        await mounted.setProps({ value: 'AB' });
        expect(input.value).toBe('AB');
      },
      PHASE,
    );

    scenario(
      'controlled: a value from outside replaces the typed text at once',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: email(),
          props: { value: '' },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        input.focus();

        await typeText(keyboard, 'ab');
        await mounted.setProps({ value: 'hello' });
        expect(input.value).toBe('hello');
        expect(mounted.state().value).toBe('hello');
      },
      PHASE,
    );

    scenario(
      'controlled: what is typed after leaving and coming back stays, as the answer to the text before comes',
      async ({ mount, keyboard }) => {
        await inTime(async () => {
          const mounted = await mount({
            template: email(),
            props: { value: '' },
            events: EVENTS,
          });
          const input = inputOf(mounted);
          input.focus();
          await typeText(keyboard, 'a');
          input.blur();
          expect(input.value).toBe('');
          input.focus();
          await typeText(keyboard, 'b');
          await mounted.setProps({ value: 'a' });
          expect(input.value).toBe('b');
          await typeText(keyboard, 'c');
          expect(changes(mounted)).toEqual(['a', 'b', 'bc']);
          await mounted.setProps({ value: 'b' });
          await mounted.setProps({ value: 'bc' });
          expect(input.value).toBe('bc');
        });
      },
      ON_ITS_WAY,
    );

    scenario(
      'controlled: a value the consumer never accepts is put back on blur',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: email(),
          props: { value: '' },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        input.focus();

        await typeText(keyboard, 'y');
        expect(changes(mounted)).toEqual(['y']);
        expect(input.value).toBe('y');

        input.blur();
        expect(input.value).toBe('');
        expect(mounted.state().value).toBe('');
      },
      PHASE,
    );

    scenario(
      'form reset returns an uncontrolled field to its default',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: inForm(email()),
          props: { defaultValue: 'jane' },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        input.focus();
        await typeText(keyboard, 'x');
        expect(input.value).not.toBe('jane');

        const reset = mounted.container.querySelector<HTMLElement>(
          'button[type="reset"]',
        )!;
        await pointer.click(reset);
        await expect.poll(() => input.value).toBe('jane');
        expect(mounted.state().value).toBe('jane');
        expect(changes(mounted).at(-1)).toBe('jane');
      },
      PHASE,
    );

    scenario(
      'form reset follows a default set after mount, with or without a change',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: inForm(email()),
          events: EVENTS,
        });
        const input = inputOf(mounted);
        const reset = mounted.container.querySelector<HTMLElement>(
          'button[type="reset"]',
        )!;
        await mounted.setProps({ defaultValue: 'jane' });
        expect(input.value).toBe('jane');

        // Unchanged: the default stays, and nothing is reported.
        await pointer.click(reset);
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(input.value).toBe('jane');
        expect(mounted.state().value).toBe('jane');
        expect(changes(mounted)).toEqual([]);

        // Changed, then a new default: the reset goes back to it.
        input.focus();
        await typeText(keyboard, 'x');
        const typed = input.value;
        expect(typed).not.toBe('jane');
        await mounted.setProps({ defaultValue: 'bob' });
        expect(input.value).toBe(typed);
        await pointer.click(reset);
        await expect.poll(() => input.value).toBe('bob');
        expect(mounted.state().value).toBe('bob');
        expect(changes(mounted)).toEqual([typed, 'bob']);
      },
      PHASE,
    );

    scenario(
      'form reset asks a controlled field for the value it mounted with',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: inForm(email()),
          props: { value: 'jane' },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        await mounted.setProps({ value: 'bob' });
        mounted.clearEvents();

        const reset = mounted.container.querySelector<HTMLElement>(
          'button[type="reset"]',
        )!;
        await pointer.click(reset);
        expect(changes(mounted)).toEqual(['jane']);
        // Still the controlled value until the consumer accepts.
        await expect.poll(() => input.value).toBe('bob');

        await mounted.setProps({ value: 'jane' });
        expect(input.value).toBe('jane');
      },
      PHASE,
    );

    scenario(
      'a reset the page cancels changes nothing',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: inForm(email()),
          props: { defaultValue: 'jane' },
          events: EVENTS,
        });
        mounted.container.addEventListener(
          'reset',
          (event) => event.preventDefault(),
          { capture: true },
        );
        const input = inputOf(mounted);
        input.focus();
        await typeText(keyboard, 'x');
        const typed = input.value;
        mounted.clearEvents();

        const reset = mounted.container.querySelector<HTMLElement>(
          'button[type="reset"]',
        )!;
        await pointer.click(reset);
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(input.value).toBe(typed);
        expect(mounted.state().value).toBe(typed);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('a reset with a change still unanswered', () => {
    const start = async (
      mount: Parameters<Parameters<typeof scenario>[1]>[0]['mount'],
    ) => {
      const mounted = await mount({
        template: inForm(email()),
        props: { value: 'a' },
        events: EVENTS,
      });
      const input = inputOf(mounted);
      input.value = 'ab';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      expect(changes(mounted)).toEqual(['ab']);
      return mounted;
    };

    scenario(
      'is asked for once, and wins over that change',
      async ({ mount }) => {
        const mounted = await start(mount);
        formOf(mounted).reset();
        // The app holds that value still, and the change is on its way to it.
        await expect.poll(() => changes(mounted)).toEqual(['ab', 'a']);
        formOf(mounted).reset();
        await wait(50);
        expect(changes(mounted)).toEqual(['ab', 'a']);
        for (const value of ['ab', 'a']) await mounted.setProps({ value });
        expect(inputOf(mounted).value).toBe('a');
      },
      LATE_RESET,
    );

    scenario(
      'asks for nothing a second later, since the app refused that change',
      async ({ mount }) => {
        const mounted = await start(mount);
        await wait(1100);
        formOf(mounted).reset();
        await wait(50);
        expect(changes(mounted)).toEqual(['ab']);
        expect(inputOf(mounted).value).toBe('a');
      },
      LATE_RESET,
    );

    scenario(
      'leaves what is typed right after it',
      async ({ mount, keyboard }) => {
        const mounted = await start(mount);
        formOf(mounted).reset();
        await expect.poll(() => changes(mounted)).toHaveLength(2);
        const input = inputOf(mounted);
        input.focus();
        input.select();
        await keyboard.press('x');
        for (const value of ['ab', 'a']) {
          await mounted.setProps({ value });
          expect(input.value).toBe('x');
        }
      },
      LATE_RESET,
    );
  });

  group('states', () => {
    scenario(
      'isDisabled disables the input natively and marks every part',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: email(),
          props: { isDisabled: true, isInvalid: true },
        });
        const input = inputOf(mounted);
        expect(input.disabled).toBe(true);
        expectOnEveryPart(mounted, 'data-disabled', true);
        // Field: the error hides while disabled; invalid stays.
        expect(mounted.part('error').hidden).toBe(true);
        expect(input.getAttribute('aria-invalid')).toBe('true');

        await pointer.click(input);
        expect(document.activeElement).not.toBe(input);

        await mounted.setProps({ isDisabled: false });
        expect(input.disabled).toBe(false);
        expectOnEveryPart(mounted, 'data-disabled', false);
      },
      PHASE,
    );

    scenario(
      'isReadOnly makes the input read-only natively and keeps it focusable',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: email(),
          props: { isReadOnly: true, defaultValue: 'jane' },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        expect(input.readOnly).toBe(true);
        expect(input.hasAttribute('aria-readonly')).toBe(false);
        expectOnEveryPart(mounted, 'data-readonly', true);

        input.focus();
        expect(document.activeElement).toBe(input);
        await typeText(keyboard, 'x');
        expect(input.value).toBe('jane');
        expect(changes(mounted)).toEqual([]);

        await mounted.setProps({ isReadOnly: false });
        expect(input.readOnly).toBe(false);
        expectOnEveryPart(mounted, 'data-readonly', false);
      },
      PHASE,
    );

    scenario(
      "isRequired and isInvalid are Field's",
      async ({ mount }) => {
        const mounted = await mount({
          template: email(),
          props: { isRequired: true, isInvalid: true },
        });
        const input = inputOf(mounted);
        expect(input.getAttribute('aria-required')).toBe('true');
        expect(input.hasAttribute('required')).toBe(false);
        expect(input.getAttribute('aria-invalid')).toBe('true');
        expect(input.getAttribute('aria-describedby')?.split(' ')).toContain(
          mounted.part('error').id,
        );
        expectOnEveryPart(mounted, 'data-required', true);
        expectOnEveryPart(mounted, 'data-invalid', true);
      },
      PHASE,
    );
  });

  group('hover and focus', () => {
    scenario(
      'hovering the input marks every part; the label does not count',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: email() });
        const input = inputOf(mounted);

        await pointer.move(mounted.part('label'));
        expect(mounted.state().isHovered).toBe(false);
        expectOnEveryPart(mounted, 'data-hovered', false);

        await pointer.move(input);
        expect(mounted.state().isHovered).toBe(true);
        expectOnEveryPart(mounted, 'data-hovered', true);

        await pointer.moveOutside(input);
        expect(mounted.state().isHovered).toBe(false);
        expectOnEveryPart(mounted, 'data-hovered', false);
      },
      PHASE,
    );

    scenario(
      'focus marks every part, and only keyboard focus is visible',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: [h('button', { type: 'button' }, 'Before'), email()],
        });
        const input = inputOf(mounted);
        mounted.container.querySelector('button')!.focus();

        await keyboard.tab();
        expect(document.activeElement).toBe(input);
        expectOnEveryPart(mounted, 'data-focused', true);
        expectOnEveryPart(mounted, 'data-focus-visible', true);
        expect(mounted.state()).toMatchObject({
          isFocused: true,
          isFocusVisible: true,
        });

        input.blur();
        expectOnEveryPart(mounted, 'data-focused', false);
        expectOnEveryPart(mounted, 'data-focus-visible', false);

        await pointer.click(input);
        expectOnEveryPart(mounted, 'data-focused', true);
        expectOnEveryPart(mounted, 'data-focus-visible', false);
        // Typing never makes focus visible.
        await typeText(keyboard, 'a');
        expectOnEveryPart(mounted, 'data-focus-visible', false);
      },
      PHASE,
    );

    scenario(
      'focusChange reports focus and blur',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: email(), events: EVENTS });
        const input = inputOf(mounted);
        await pointer.click(input);
        input.blur();
        expect(focusChanges(mounted)).toEqual([true, false]);
      },
      PHASE,
    );

    scenario(
      'a press on the wrapper outside any control focuses the input; on the rest of the root, not',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: email({
            inWrapper: [
              h('span', { id: 'prefix' }, '@'),
              // tabindex: WebKit focuses a clicked button only with one.
              h(
                'button',
                { type: 'button', id: 'action', tabindex: '0' },
                'Paste',
              ),
            ],
          }),
        });
        const input = inputOf(mounted);
        const prefix = mounted.container.querySelector('#prefix')!;
        const action = mounted.container.querySelector('#action')!;

        await pointer.click(prefix);
        expect(document.activeElement).toBe(input);

        // Another control inside the wrapper keeps its own press.
        await pointer.click(action);
        expect(document.activeElement).toBe(action);

        // The root around the wrapper only holds the parts.
        await pointer.click(mounted.part('description'));
        expect(document.activeElement).not.toBe(input);
      },
      PHASE,
    );
  });

  group('state and renders', () => {
    scenario(
      'public state reports the value, interaction and the props',
      async ({ mount }) => {
        const mounted = await mount({
          template: email(),
          props: { defaultValue: 'jane' },
        });
        expect(mounted.state()).toEqual({
          value: 'jane',
          isFocused: false,
          isFocusVisible: false,
          isHovered: false,
          isDisabled: false,
          isReadOnly: false,
          isRequired: false,
          isInvalid: false,
          isErrorShown: false,
        });
      },
      PHASE,
    );

    scenario(
      'typing, hovering and focusing never re-render the owner',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({ template: email(), events: EVENTS });
        const input = inputOf(mounted);
        const renders = mounted.renderCount();

        await pointer.move(input);
        await pointer.click(input);
        await typeText(keyboard, 'abc');
        await keyboard.press('Backspace');

        expect(changes(mounted)).toEqual(['a', 'ab', 'abc', 'ab']);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads the label of an empty field',
      async ({ mount, spoken }) => {
        await mount({ template: bare() });
        expect(await spoken()).toContain('textbox, Email');
      },
      PHASE,
    );

    scenario(
      'reads the typed value',
      async ({ mount, keyboard, spoken }) => {
        const mounted = await mount({ template: bare() });
        inputOf(mounted).focus();
        await typeText(keyboard, 'jane');
        expect(await spoken()).toContain('textbox, Email, jane');
      },
      PHASE,
    );

    scenario(
      'reads a controlled value',
      async ({ mount, spoken }) => {
        await mount({
          template: bare(),
          props: { value: 'jane@example.com' },
        });
        expect(await spoken()).toContain('textbox, Email, jane@example.com');
      },
      PHASE,
    );

    scenario(
      'reads the placeholder of an empty field',
      async ({ mount, spoken }) => {
        await mount({
          template: bare(
            h('input', { part: 'input', placeholder: 'you@example.com' }),
          ),
        });
        expect(await spoken()).toContain(
          'textbox, Email, placeholder you@example.com',
        );
      },
      PHASE,
    );

    scenario(
      'reads read only after the value',
      async ({ mount, spoken }) => {
        await mount({
          template: bare(),
          props: { isReadOnly: true, defaultValue: 'jane@example.com' },
        });
        expect(await spoken()).toContain(
          'textbox, Email, jane@example.com, read only',
        );
      },
      PHASE,
    );

    scenario(
      'reads disabled',
      async ({ mount, spoken }) => {
        await mount({ template: bare(), props: { isDisabled: true } });
        expect(await spoken()).toContain('textbox, Email, disabled');
      },
      PHASE,
    );

    scenario(
      'reads a textarea as a textbox',
      async ({ mount, spoken }) => {
        await mount({ template: bare(h('textarea', { part: 'input' })) });
        expect(await spoken()).toContain('textbox, Email');
      },
      PHASE,
    );

    scenario(
      'reads the value before the description',
      async ({ mount, spoken }) => {
        await mount({ template: email(), props: { defaultValue: 'jane' } });
        expect(await spoken()).toContain(
          'textbox, Email, jane, We never share it',
        );
      },
      PHASE,
    );
  });

  group('real screen readers', () => {
    scenario(
      'Tab reads the field by its label and description, and typing echoes',
      async ({ mount, screenReader }) => {
        const heard = {
          voiceover: { field: /Email We never share it/, typed: /^a$/ },
          nvda: {
            field: /Email, edit, We never share it, blank/,
            typed: /^a$/,
          },
        }[screenReader.name];
        const mounted = await mount({
          template: [
            h('input', { id: 'before', 'aria-label': 'Before' }),
            email(),
          ],
        });
        await screenReader.startFrom(
          mounted.container.querySelector<HTMLElement>('#before')!,
        );
        await screenReader.press('Tab');
        expect.soft(await screenReader.spoken()).toMatch(heard.field);
        await screenReader.type('a');
        expect.soft(await screenReader.spoken()).toMatch(heard.typed);
      },
      { ...PHASE, needs: ['screenReader'] },
    );
  });

  group('clearing', () => {
    scenario(
      'the clear part stays out of the tab order and is hidden until there is text to clear',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: clearable() });
        const input = inputOf(mounted);
        const clear = mounted.part('clear');
        expect(clear.getAttribute('tabindex')).toBe('-1');
        expect(clear.hidden).toBe(true);

        input.focus();
        await typeText(keyboard, 'a');
        expect(clear.hidden).toBe(false);
        expect(clear.getAttribute('tabindex')).toBe('-1');

        await keyboard.press('Backspace');
        expect(clear.hidden).toBe(true);
      },
      CATCH_UP,
    );

    scenario(
      'the clear part hides while the field is disabled or read-only, even with text',
      async ({ mount }) => {
        const mounted = await mount({
          template: clearable(),
          props: { defaultValue: 'jane', isDisabled: true },
        });
        const clear = mounted.part('clear');
        expect(clear.hidden).toBe(true);

        await mounted.setProps({ isDisabled: false, isReadOnly: true });
        expect(clear.hidden).toBe(true);

        await mounted.setProps({ isReadOnly: false });
        expect(clear.hidden).toBe(false);
      },
      CATCH_UP,
    );

    scenario(
      'a press clears the value and keeps focus in the input',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: clearable(),
          events: EVENTS,
        });
        const input = inputOf(mounted);
        const clear = mounted.part('clear');
        input.focus();
        await typeText(keyboard, 'ab');
        mounted.clearEvents();

        await pointer.click(clear);
        expect(changes(mounted)).toEqual(['']);
        expect(input.value).toBe('');
        expect(mounted.state().value).toBe('');
        expect(document.activeElement).toBe(input);
        expect(clear.hidden).toBe(true);
      },
      CATCH_UP,
    );

    scenario(
      'a press with focus elsewhere moves focus to the input, never to the button',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: [h('button', { type: 'button' }, 'Before'), clearable()],
          props: { defaultValue: 'jane' },
          events: EVENTS,
        });
        mounted.container.querySelector<HTMLElement>('button')!.focus();

        await pointer.click(mounted.part('clear'));
        expect(changes(mounted)).toEqual(['']);
        expect(document.activeElement).toBe(inputOf(mounted));
      },
      CATCH_UP,
    );

    scenario(
      'a controlled field asks for an empty value and clears once the consumer passes it',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: clearable(),
          props: { value: 'jane' },
          events: EVENTS,
        });
        const input = inputOf(mounted);

        await pointer.click(mounted.part('clear'));
        expect(changes(mounted)).toEqual(['']);
        expect(input.value).toBe('jane');

        await mounted.setProps({ value: '' });
        expect(input.value).toBe('');
        expect(mounted.part('clear').hidden).toBe(true);
      },
      CATCH_UP,
    );

    scenario(
      'Escape clears a filled field that has a clear part and is prevented; on an empty one it propagates',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: clearable(),
          events: EVENTS,
        });
        const input = inputOf(mounted);
        input.focus();
        await typeText(keyboard, 'ab');
        mounted.clearEvents();
        const keys = watchKeydowns();
        try {
          await keyboard.press('Escape');
          expect(changes(mounted)).toEqual(['']);
          expect(input.value).toBe('');
          expect(document.activeElement).toBe(input);

          await keyboard.press('Escape');
          expect(changes(mounted)).toEqual(['']);
          expect(keys.prevented).toEqual([true, false]);
        } finally {
          keys.stop();
        }
      },
      CATCH_UP,
    );

    scenario(
      'Escape is left alone without a clear part',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: email(),
          props: { defaultValue: 'jane' },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        input.focus();
        const keys = watchKeydowns();
        try {
          await keyboard.press('Escape');
          expect(keys.prevented).toEqual([false]);
        } finally {
          keys.stop();
        }
        expect(input.value).toBe('jane');
        expect(changes(mounted)).toEqual([]);
      },
      CATCH_UP,
    );

    scenario(
      'Escape is left alone in a read-only field',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: clearable(),
          props: { defaultValue: 'jane', isReadOnly: true },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        input.focus();
        const keys = watchKeydowns();
        try {
          await keyboard.press('Escape');
          expect(keys.prevented).toEqual([false]);
        } finally {
          keys.stop();
        }
        expect(input.value).toBe('jane');
        expect(changes(mounted)).toEqual([]);
      },
      CATCH_UP,
    );

    scenario(
      'reads the clear button only while it can clear',
      async ({ mount, spoken }) => {
        const mounted = await mount({ template: clearable() });
        expect(await spoken()).not.toContain('button, Clear');

        await mounted.setProps({ defaultValue: 'jane' });
        const phrases = await spoken();
        expect(phrases).toContain('textbox, Email, jane, We never share it');
        expect(phrases).toContain('button, Clear');
      },
      CATCH_UP,
    );
  });

  group('input group', () => {
    scenario(
      'data-filled marks every part while the input has text',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: clearable() });
        const input = inputOf(mounted);
        for (const name of CLEARABLE_PARTS) {
          expect(
            mounted.part(name).hasAttribute('data-filled'),
            `data-filled on ${name}`,
          ).toBe(false);
        }

        input.focus();
        await typeText(keyboard, 'a');
        for (const name of CLEARABLE_PARTS) {
          expect(
            mounted.part(name).hasAttribute('data-filled'),
            `data-filled on ${name}`,
          ).toBe(true);
        }

        await keyboard.press('Backspace');
        expect(mounted.part('wrapper').hasAttribute('data-filled')).toBe(false);
      },
      CATCH_UP,
    );

    scenario(
      'data-filled follows a controlled value, and typed text the consumer has not answered',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: clearable(),
          props: { value: 'jane' },
        });
        const wrapper = mounted.part('wrapper');
        expect(wrapper.hasAttribute('data-filled')).toBe(true);

        await mounted.setProps({ value: '' });
        expect(wrapper.hasAttribute('data-filled')).toBe(false);

        inputOf(mounted).focus();
        await typeText(keyboard, 'b');
        expect(mounted.state().value).toBe('');
        expect(wrapper.hasAttribute('data-filled')).toBe(true);
      },
      CATCH_UP,
    );

    scenario(
      'a press on an element with a tabindex inside the wrapper keeps its own focus',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: email({
            inWrapper: [h('span', { id: 'chip', tabindex: '-1' }, 'Work')],
          }),
        });
        const chip = mounted.container.querySelector('#chip')!;
        await pointer.click(chip);
        expect(document.activeElement).toBe(chip);
      },
      CATCH_UP,
    );
  });

  group('growing a textarea', () => {
    scenario(
      'shouldAutoResize grows a textarea line by line and shrinks it back',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: message(),
          props: { shouldAutoResize: true },
        });
        const input = mounted.part('input');
        await expect.poll(() => heightOf(mounted)).toBeCloseTo(20, 0);

        input.focus();
        await typeText(keyboard, 'a');
        await keyboard.press('Enter');
        await typeText(keyboard, 'b');
        await keyboard.press('Enter');
        await typeText(keyboard, 'c');
        await expect.poll(() => heightOf(mounted)).toBeCloseTo(60, 0);

        for (let index = 0; index < 4; index++) {
          await keyboard.press('Backspace');
        }
        expect((input as HTMLTextAreaElement).value).toBe('a');
        await expect.poll(() => heightOf(mounted)).toBeCloseTo(20, 0);
      },
      CATCH_UP,
    );

    scenario(
      'grows to fit a value set from outside',
      async ({ mount }) => {
        const mounted = await mount({
          template: message(),
          props: { shouldAutoResize: true, value: 'one' },
        });
        await expect.poll(() => heightOf(mounted)).toBeCloseTo(20, 0);

        await mounted.setProps({ value: 'one\ntwo\nthree\nfour' });
        await expect.poll(() => heightOf(mounted)).toBeCloseTo(80, 0);
      },
      CATCH_UP,
    );

    scenario(
      'stops at the CSS max-height, and the textarea scrolls past it',
      async ({ mount }) => {
        const mounted = await mount({
          template: message('max-height: 40px;'),
          props: { shouldAutoResize: true, defaultValue: 'a\nb\nc\nd\ne' },
        });
        const input = mounted.part('input');
        await expect.poll(() => heightOf(mounted)).toBeCloseTo(40, 0);
        expect(input.scrollHeight).toBeGreaterThan(input.clientHeight);
      },
      CATCH_UP,
    );

    scenario(
      'keeps its rows without shouldAutoResize, and goes back to them when it is turned off',
      async ({ mount }) => {
        const mounted = await mount({
          template: message(),
          props: { defaultValue: 'a\nb\nc' },
        });
        const rowsHeight = heightOf(mounted);

        await mounted.setProps({ shouldAutoResize: true });
        await expect.poll(() => heightOf(mounted)).toBeCloseTo(60, 0);

        await mounted.setProps({ shouldAutoResize: false });
        await expect.poll(() => heightOf(mounted)).toBeCloseTo(rowsHeight, 0);
      },
      CATCH_UP,
    );

    scenario(
      "the consumer's inline height wins",
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: message('height: 50px;'),
          props: { shouldAutoResize: true },
        });
        mounted.part('input').focus();
        await typeText(keyboard, 'a');
        await keyboard.press('Enter');
        await typeText(keyboard, 'b');
        await keyboard.press('Enter');
        await typeText(keyboard, 'c');
        expect(heightOf(mounted)).toBeCloseTo(50, 0);
      },
      CATCH_UP,
    );
  });

  group('submit shortcut', () => {
    scenario(
      "'enter': Enter reports valueSubmit outside a form and adds no line; Shift+Enter adds one",
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: message(),
          props: { submitShortcut: 'enter' },
          events: SUBMIT_EVENTS,
        });
        const input = mounted.part('input') as HTMLTextAreaElement;
        input.focus();
        await typeText(keyboard, 'hi');
        await keyboard.press('Enter');
        expect(submits(mounted)).toEqual(['hi']);
        expect(input.value).toBe('hi');

        await chord(keyboard, ['Shift'], 'Enter');
        await typeText(keyboard, 'yo');
        expect(input.value).toBe('hi\nyo');
        expect(submits(mounted)).toEqual(['hi']);

        await keyboard.press('Enter');
        expect(submits(mounted)).toEqual(['hi', 'hi\nyo']);
      },
      CATCH_UP,
    );

    scenario(
      "'mod+enter': Enter adds a line and Mod+Enter submits",
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: message(),
          props: { submitShortcut: 'mod+enter' },
          events: SUBMIT_EVENTS,
        });
        const input = mounted.part('input') as HTMLTextAreaElement;
        input.focus();
        await typeText(keyboard, 'a');
        await keyboard.press('Enter');
        await typeText(keyboard, 'b');
        expect(input.value).toBe('a\nb');
        expect(submits(mounted)).toEqual([]);

        await chord(keyboard, [mod()], 'Enter');
        expect(submits(mounted)).toEqual(['a\nb']);
        expect(input.value).toBe('a\nb');
      },
      CATCH_UP,
    );

    scenario(
      'another modifier with the shortcut leaves the key alone',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: message(),
          props: { submitShortcut: 'enter' },
          events: SUBMIT_EVENTS,
        });
        mounted.part('input').focus();
        await typeText(keyboard, 'a');
        await chord(keyboard, ['Alt'], 'Enter');
        await chord(keyboard, [mod()], 'Enter');
        expect(submits(mounted)).toEqual([]);
      },
      CATCH_UP,
    );

    scenario(
      'in a form, the shortcut submits the form instead of reporting valueSubmit',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: h('form', null, message()),
          props: { submitShortcut: 'enter' },
          events: SUBMIT_EVENTS,
        });
        const form = mounted.container.querySelector('form')!;
        let submitted = 0;
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          submitted += 1;
        });
        const input = mounted.part('input') as HTMLTextAreaElement;
        input.focus();
        await typeText(keyboard, 'hi');
        await keyboard.press('Enter');
        expect(submitted).toBe(1);
        expect(submits(mounted)).toEqual([]);
        expect(input.value).toBe('hi');
      },
      CATCH_UP,
    );

    scenario(
      'without submitShortcut, Enter adds a line and submits nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: h('form', null, message()),
          events: SUBMIT_EVENTS,
        });
        const form = mounted.container.querySelector('form')!;
        let submitted = 0;
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          submitted += 1;
        });
        const input = mounted.part('input') as HTMLTextAreaElement;
        input.focus();
        await typeText(keyboard, 'a');
        await keyboard.press('Enter');
        expect(input.value).toBe('a\n');
        expect(submitted).toBe(0);
        expect(submits(mounted)).toEqual([]);
      },
      CATCH_UP,
    );

    scenario(
      'an input leaves Enter to the browser',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: email({ input: h('input', { part: 'input' }) }),
          props: { submitShortcut: 'enter' },
          events: SUBMIT_EVENTS,
        });
        inputOf(mounted).focus();
        await typeText(keyboard, 'a');
        const keys = watchKeydowns();
        try {
          await keyboard.press('Enter');
          expect(keys.prevented).toEqual([false]);
        } finally {
          keys.stop();
        }
        expect(submits(mounted)).toEqual([]);
      },
      CATCH_UP,
    );
  });

  group('catch-up renders', () => {
    scenario(
      'clearing, growing and submitting never re-render the owner',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: h(
            'div',
            { part: 'root' },
            h('label', { part: 'label' }, 'Message'),
            h(
              'div',
              { part: 'wrapper' },
              h('textarea', { part: 'input', rows: '1' }),
              clearButton(),
            ),
          ),
          props: { shouldAutoResize: true, submitShortcut: 'enter' },
          events: SUBMIT_EVENTS,
        });
        const renders = mounted.renderCount();
        mounted.part('input').focus();
        await typeText(keyboard, 'hi');
        await chord(keyboard, ['Shift'], 'Enter');
        await typeText(keyboard, 'yo');
        await keyboard.press('Enter');
        await pointer.click(mounted.part('clear'));
        await typeText(keyboard, 'a');
        await keyboard.press('Escape');

        expect(submits(mounted)).toEqual(['hi\nyo']);
        expect(mounted.renderCount()).toBe(renders);
      },
      CATCH_UP,
    );
  });

  group('filtering keystrokes', () => {
    scenario(
      'a cancelled edit goes back with its caret, and an accepted one stays',
      async ({ mount, keyboard }) => {
        const digits = refusing(isNotDigits);
        const mounted = await mount({
          template: email({ input: h('input', { part: 'input' }) }),
          props: { onValueChange: digits.onValueChange },
        });
        const input = inputOf(mounted);
        input.focus();
        await typeText(keyboard, '12');
        await keyboard.press('ArrowLeft');
        await keyboard.press('a');
        expect(input.value).toBe('12');
        expect([input.selectionStart, input.selectionEnd]).toEqual([1, 1]);
        expect(mounted.state().value).toBe('12');

        await keyboard.press('3');
        expect(input.value).toBe('132');
        expect([input.selectionStart, input.selectionEnd]).toEqual([2, 2]);
        expect(mounted.state().value).toBe('132');
        expect(digits.seen).toEqual([
          { value: '1', reason: 'input', isCanceled: false },
          { value: '12', reason: 'input', isCanceled: false },
          { value: '1a2', reason: 'input', isCanceled: true },
          { value: '132', reason: 'input', isCanceled: false },
        ]);
      },
      CATCH_UP,
    );

    scenario(
      'a cancelled edit in a controlled field goes back at once with its caret, not on blur',
      async ({ mount, keyboard }) => {
        const digits = refusing(isNotDigits);
        const mounted = await mount({
          template: email({ input: h('input', { part: 'input' }) }),
          props: { value: '12', onValueChange: digits.onValueChange },
        });
        const input = inputOf(mounted);
        input.focus();
        await keyboard.press('End');
        await keyboard.press('ArrowLeft');
        await keyboard.press('a');
        expect(input.value).toBe('12');
        expect([input.selectionStart, input.selectionEnd]).toEqual([1, 1]);
        expect(document.activeElement).toBe(input);

        await keyboard.press('End');
        await keyboard.press('3');
        expect(input.value).toBe('123');
        expect(mounted.state().value).toBe('12');

        await mounted.setProps({ value: '123' });
        expect(input.value).toBe('123');
        expect(digits.seen).toEqual([
          { value: '1a2', reason: 'input', isCanceled: true },
          { value: '123', reason: 'input', isCanceled: false },
        ]);
      },
      CATCH_UP,
    );

    scenario(
      'an input event that leaves the text as it was reports nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: email({ input: h('input', { part: 'input' }) }),
          props: { defaultValue: 'abc' },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        input.focus();
        await keyboard.press('End');
        await chord(keyboard, ['Shift'], 'ArrowLeft');
        await keyboard.press('c');
        expect(input.value).toBe('abc');
        expect(changes(mounted)).toEqual([]);

        await keyboard.press('d');
        expect(changes(mounted)).toEqual(['abcd']);
      },
      CATCH_UP,
    );

    scenario(
      'a cancelled clear keeps the text, from the clear part and from Escape',
      async ({ mount, keyboard, pointer }) => {
        const keep = refusing((value) => value === '');
        const mounted = await mount({
          template: clearable(),
          props: { defaultValue: 'jane', onValueChange: keep.onValueChange },
        });
        const input = inputOf(mounted);
        const clear = mounted.part('clear');

        await pointer.click(clear);
        expect(input.value).toBe('jane');
        expect(mounted.state().value).toBe('jane');
        expect(clear.hidden).toBe(false);
        expect(document.activeElement).toBe(input);

        await keyboard.press('Escape');
        expect(input.value).toBe('jane');
        expect(mounted.state().value).toBe('jane');
        expect(mounted.part('wrapper').hasAttribute('data-filled')).toBe(true);
        expect(keep.seen).toEqual([
          { value: '', reason: 'clear', isCanceled: true },
          { value: '', reason: 'clear', isCanceled: true },
        ]);
      },
      CATCH_UP,
    );

    scenario(
      'cancelling never re-renders the owner',
      async ({ mount, keyboard, pointer }) => {
        const digits = refusing((value) => value === '' || isNotDigits(value));
        const mounted = await mount({
          template: clearable(),
          props: { defaultValue: '12', onValueChange: digits.onValueChange },
        });
        const input = inputOf(mounted);
        const renders = mounted.renderCount();
        input.focus();
        await keyboard.press('End');
        await keyboard.press('a');
        await keyboard.press('3');
        await pointer.click(mounted.part('clear'));
        await keyboard.press('Escape');

        expect(input.value).toBe('123');
        expect(digits.seen.map((change) => change.isCanceled)).toEqual([
          true,
          false,
          true,
          true,
        ]);
        expect(mounted.renderCount()).toBe(renders);
      },
      CATCH_UP,
    );
  });
});
