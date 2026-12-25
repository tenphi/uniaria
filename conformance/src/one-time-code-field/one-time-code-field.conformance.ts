/**
 * OneTimeCodeField conformance, from the spec approved by @tenphi on
 * 2026-12-24 (`packages/core/src/components/one-time-code-field/spec.md`): one
 * native input shown as a slot for each character. Its anatomy, what typing,
 * pasting and deleting make of the code, the caret on the slots, when a code
 * is complete, submitting by itself, a hidden code, what keeps the input
 * invisible, render counts, the agent bridge and spoken output, then the field
 * in UniAria's Form. Field's own linking is Field's suite, the value's rules
 * TextField's. Phase 58.
 *
 * Phase 63 holds what the review of the first build added or changed. The
 * changed rules (a press selects the character, `data-caret`, a code taken out
 * of a message) were decided by the coordinating session, delegated by @tenphi
 * on 2026-12-24.
 *
 * Phase 66 holds what its second review changed, decided the same way: a code
 * typed over a full one, a message that says the code twice, words that are
 * letters without their spaces, and what stops a submit by itself.
 *
 * An input method and the browser's autofill, which Playwright can't drive in
 * every engine, are left to the component's browser tests. So are a real
 * double click, which the pointer here doesn't count, and a code typed before
 * the scripts ran.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h, nested, partSelector } from '@uniaria/testing';
import type {
  KeyboardInput,
  Mounted,
  TemplateElement,
  TemplateNode,
} from '@uniaria/testing';
import { expect } from 'vitest';

import type { FormProps, FormState, FormValues } from '../form/types';
import type { CodeFieldProps, CodeFieldState } from './types';

const COMPONENT = 'one-time-code-field';

type MountedCode = Mounted<CodeFieldProps, CodeFieldState>;

const PHASE = { phase: 58 } as const;
const REVIEWED = { phase: 63 } as const;
const REVIEWED_AGAIN = { phase: 66 } as const;
/** An owner that answers later hears every code that was shown (#604). */
const LATE = { phase: 69 } as const;
const SCREEN_READER = { phase: 58, needs: ['screenReader'] } as const;
const EVENTS = ['valueChange', 'valueComplete', 'focusChange'];
const PARTS = [
  'root',
  'label',
  'wrapper',
  'input',
  'description',
  'error',
] as const;

/** Slots 30 pixels wide, side by side in a box the input lies over. */
const LAYOUT = h(
  'style',
  null,
  `.otc-box { position: relative; display: flex; width: 180px; height: 40px }
   .otc-slot { flex: none; width: 30px; height: 40px }`,
);

interface CodeOptions {
  readonly slots?: number;
  readonly input?: Readonly<Record<string, string>>;
  readonly wrapper?: Readonly<Record<string, string>>;
}

function code({
  slots = 6,
  input = {},
  wrapper = {},
}: CodeOptions = {}): TemplateElement {
  return h(
    'div',
    { part: 'root' },
    h('label', { part: 'label' }, 'Security code'),
    h(
      'div',
      { part: 'wrapper', class: 'otc-box', ...wrapper },
      ...Array.from({ length: slots }, (_, index) =>
        h('span', {
          part: 'slot',
          'data-key': String(index),
          class: 'otc-slot',
        }),
      ),
      h('input', { part: 'input', ...input }),
    ),
    h('p', { part: 'description' }, '6 digits from the message'),
    h('p', { part: 'error' }, 'That code is wrong.'),
  );
}

const page = (...nodes: readonly TemplateNode[]): readonly TemplateNode[] => [
  LAYOUT,
  ...nodes,
];

const inputOf = (mounted: MountedCode) =>
  mounted.part('input') as HTMLInputElement;

/** What the slots show, `_` for an empty one. */
const shown = (mounted: MountedCode) =>
  mounted
    .parts('slot')
    .map((slot) => slot.textContent || '_')
    .join('');

/** Which side of which slot the caret is on, as `2 before`. */
const caretSide = (mounted: MountedCode) =>
  mounted
    .parts('slot')
    .flatMap((slot, index) =>
      slot.hasAttribute('data-caret')
        ? [`${index} ${slot.getAttribute('data-caret')}`]
        : [],
    );

/** The indexes of the slots with an attribute. */
const slotsWith = (mounted: MountedCode, attribute: string) =>
  mounted
    .parts('slot')
    .flatMap((slot, index) => (slot.hasAttribute(attribute) ? [index] : []));

const details = (mounted: MountedCode, name: string) =>
  mounted.events
    .filter((event) => event.name === name)
    .map((event) => event.detail);

const caret = (mounted: MountedCode) => {
  const { selectionStart, selectionEnd } = inputOf(mounted);
  return selectionStart === selectionEnd
    ? selectionStart
    : [selectionStart, selectionEnd];
};

async function typeText(keyboard: KeyboardInput, text: string): Promise<void> {
  for (const character of text) await keyboard.press(character);
}

/** Text put in at once, as a paste does: one `input` event in every engine. */
const insert = (mounted: MountedCode, text: string) => {
  const input = inputOf(mounted);
  input.focus();
  input.ownerDocument.execCommand('insertText', false, text);
};

const placeCaret = async (mounted: MountedCode, start: number, end = start) => {
  inputOf(mounted).focus();
  inputOf(mounted).setSelectionRange(start, end);
  // The browser tells about it a moment later.
  await expect
    .poll(() => caret(mounted))
    .toEqual(start === end ? start : [start, end]);
  await new Promise((resolve) => setTimeout(resolve, 30));
};

export const oneTimeCodeFieldConformance = defineConformance<
  CodeFieldProps,
  CodeFieldState
>(COMPONENT, ({ scenario, group }) => {
  group('anatomy', () => {
    scenario(
      'one input for a code from a message, over slots nobody reads',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(code()),
          props: { defaultValue: '482' },
        });
        const input = inputOf(mounted);
        expect(input.value).toBe('482');
        expect(input.getAttribute('autocomplete')).toBe('one-time-code');
        expect(input.getAttribute('inputmode')).toBe('numeric');
        expect(input.getAttribute('autocapitalize')).toBe('none');
        expect(input.getAttribute('autocorrect')).toBe('off');
        expect(input.getAttribute('spellcheck')).toBe('false');
        // It would cut a pasted "482-915".
        expect(input.hasAttribute('maxlength')).toBe(false);
        expect(input.labels?.[0]).toBe(mounted.part('label'));
        expect(shown(mounted)).toBe('482___');
        for (const slot of mounted.parts('slot')) {
          expect(slot.getAttribute('aria-hidden')).toBe('true');
        }
        expect(slotsWith(mounted, 'data-filled')).toEqual([0, 1, 2]);
        expect(mounted.state()).toMatchObject({
          value: '482',
          isComplete: false,
        });
      },
      PHASE,
    );

    scenario(
      "the input's own autocomplete and inputmode win, and the box's dir",
      async ({ mount }) => {
        const mounted = await mount({
          template: page(
            code({
              input: { autocomplete: 'off', inputmode: 'text' },
              wrapper: { dir: 'rtl' },
            }),
          ),
        });
        await mounted.setProps({ defaultValue: '1' });
        expect(inputOf(mounted).getAttribute('autocomplete')).toBe('off');
        expect(inputOf(mounted).getAttribute('inputmode')).toBe('text');
        expect(mounted.part('wrapper').getAttribute('dir')).toBe('rtl');
      },
      PHASE,
    );

    scenario(
      'goes left to right in a page that does not',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(h('div', { dir: 'rtl' }, code())),
          props: { defaultValue: '482915' },
        });
        const lefts = mounted
          .parts('slot')
          .map((slot) => slot.getBoundingClientRect().left);
        expect(lefts).toEqual([...lefts].sort((a, b) => a - b));
      },
      PHASE,
    );

    scenario(
      'letters ask for the keyboard with letters',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(code()),
          props: { characters: 'alphanumeric' },
        });
        expect(inputOf(mounted).getAttribute('inputmode')).toBe('text');
      },
      PHASE,
    );

    scenario(
      'the parts and one slot say where focus is, from the keyboard or not',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({ template: page(code()), events: EVENTS });
        const on = (attribute: string) =>
          PARTS.filter((part) => mounted.part(part).hasAttribute(attribute));
        await keyboard.tab();
        expect(on('data-focused')).toEqual(PARTS);
        expect(on('data-focus-visible')).toEqual(PARTS);
        await expect
          .poll(() => slotsWith(mounted, 'data-focused'))
          .toEqual([0]);
        inputOf(mounted).blur();
        expect(on('data-focused')).toEqual([]);
        await pointer.click(mounted.parts('slot')[0]!);
        expect(on('data-focused')).toEqual(PARTS);
        expect(details(mounted, 'focusChange')).toEqual([true, false, true]);
      },
      PHASE,
    );

    scenario(
      'every part says that it is filled, complete, disabled and read-only',
      async ({ mount }) => {
        const mounted = await mount({ template: page(code()), props: {} });
        const on = (attribute: string) =>
          PARTS.filter((part) => mounted.part(part).hasAttribute(attribute));
        expect(on('data-filled')).toEqual([]);
        await mounted.setProps({ value: '48' });
        expect(on('data-filled')).toEqual(PARTS);
        expect(on('data-complete')).toEqual([]);
        await mounted.setProps({ value: '482915' });
        expect(on('data-complete')).toEqual(PARTS);
        expect(slotsWith(mounted, 'data-complete')).toHaveLength(6);
        expect(mounted.state().isComplete).toBe(true);
        await mounted.setProps({ isInvalid: true });
        expect(slotsWith(mounted, 'data-invalid')).toHaveLength(6);
        await mounted.setProps({
          isInvalid: false,
          isDisabled: true,
          isReadOnly: true,
        });
        expect(on('data-disabled')).toEqual(PARTS);
        expect(on('data-readonly')).toEqual(PARTS);
        expect(slotsWith(mounted, 'data-disabled')).toHaveLength(6);
        expect(slotsWith(mounted, 'data-readonly')).toHaveLength(6);
        expect(inputOf(mounted).disabled).toBe(true);
        expect(inputOf(mounted).readOnly).toBe(true);
      },
      PHASE,
    );
  });

  group('typing', () => {
    scenario(
      'fills the slots, reports each change, and renders nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: page(code()), events: EVENTS });
        const renders = mounted.renderCount();
        await keyboard.tab();
        await typeText(keyboard, '482');
        expect(shown(mounted)).toBe('482___');
        expect(details(mounted, 'valueChange')).toEqual(['4', '48', '482']);
        await keyboard.press('Backspace');
        expect(shown(mounted)).toBe('48____');
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );

    scenario(
      'a character the code does not take changes nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: page(code()), events: EVENTS });
        await keyboard.tab();
        await typeText(keyboard, '4a8 -2');
        expect(shown(mounted)).toBe('482___');
        expect(inputOf(mounted).value).toBe('482');
        expect(details(mounted, 'valueChange')).toEqual(['4', '48', '482']);
      },
      PHASE,
    );

    scenario(
      'a refused character keeps the selection it would replace, and the caret',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(code()),
          props: { defaultValue: '482915' },
          events: EVENTS,
        });
        for (const refused of ['a', ' ', '-']) {
          await placeCaret(mounted, 0, 6);
          await keyboard.press(refused);
          expect(shown(mounted), `after "${refused}"`).toBe('482915');
          expect(inputOf(mounted).value).toBe('482915');
          expect(caret(mounted), `after "${refused}"`).toEqual([0, 6]);
        }
        await keyboard.press('End');
        await keyboard.press('Backspace');
        await keyboard.press('Backspace');
        mounted.clearEvents();
        await placeCaret(mounted, 2);
        await keyboard.press('a');
        expect(shown(mounted)).toBe('4829__');
        expect(caret(mounted)).toBe(2);
        // The next one goes where the refused one would have.
        await keyboard.press('7');
        expect(details(mounted, 'valueChange')).toEqual(['48729']);
      },
      REVIEWED,
    );

    scenario(
      'takes letters',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(code()),
          props: { characters: 'alphanumeric' },
        });
        await keyboard.tab();
        await typeText(keyboard, 'a4!B');
        expect(shown(mounted)).toBe('a4B___');
      },
      PHASE,
    );

    scenario(
      'takes what an expression matches, a global one too',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(code()),
          // `test()` with `g` goes on from the last match.
          props: { characters: /[0-9a-f]/g },
        });
        await keyboard.tab();
        await typeText(keyboard, 'gcdB');
        expect(shown(mounted)).toBe('cd____');
        insert(mounted, '12-ab');
        expect(shown(mounted)).toBe('cd12ab');
      },
      PHASE,
    );

    scenario(
      'inserts while there is room, and replaces the next one in a full code',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(code()),
          props: { defaultValue: '48915' },
          events: EVENTS,
        });
        await placeCaret(mounted, 2);
        await keyboard.press('2');
        expect(shown(mounted)).toBe('482915');
        expect(caret(mounted)).toBe(3);
        await keyboard.press('7');
        expect(shown(mounted)).toBe('482715');
        expect(caret(mounted)).toBe(4);
        mounted.clearEvents();
        await placeCaret(mounted, 6);
        await keyboard.press('3');
        expect(shown(mounted)).toBe('482715');
        expect(mounted.events).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a value from outside is shown as the code in it',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(code()),
          props: { value: '482-915-7' },
          events: EVENTS,
        });
        expect(shown(mounted)).toBe('482915');
        expect(inputOf(mounted).value).toBe('482915');
        expect(mounted.state().value).toBe('482915');
        expect(mounted.events).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a cancelled change puts the code back',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(code()),
          props: {
            defaultValue: '48291',
            onValueChange: (_value, { cancel }) => cancel(),
          },
          events: EVENTS,
        });
        await placeCaret(mounted, 5);
        await keyboard.press('5');
        expect(shown(mounted)).toBe('48291_');
        expect(inputOf(mounted).value).toBe('48291');
        await placeCaret(mounted, 2);
        await keyboard.press('7');
        expect(shown(mounted)).toBe('48291_');
        expect(caret(mounted)).toBe(2);
        expect(details(mounted, 'valueComplete')).toEqual([]);
      },
      PHASE,
    );
  });

  group('pasting', () => {
    scenario(
      'takes a code with spaces and dashes, wherever the caret is',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(code()),
          props: { defaultValue: '11' },
          events: EVENTS,
        });
        await placeCaret(mounted, 1);
        insert(mounted, ' 482-915 ');
        expect(shown(mounted)).toBe('482915');
        expect(inputOf(mounted).value).toBe('482915');
        expect(details(mounted, 'valueChange')).toEqual(['482915']);
        expect(details(mounted, 'valueComplete')).toEqual(['482915']);
      },
      PHASE,
    );

    scenario(
      'refuses a sentence whole, since its digits make a wrong code',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(code()),
          props: { defaultValue: '48' },
          events: EVENTS,
        });
        await placeCaret(mounted, 2);
        insert(mounted, 'Code 2 of 3: 482915');
        expect(shown(mounted)).toBe('48____');
        expect(inputOf(mounted).value).toBe('48');
        // Nor does it take what is selected.
        await placeCaret(mounted, 0, 2);
        insert(mounted, 'Code 2 of 3: 482915');
        expect(shown(mounted)).toBe('48____');
        expect(details(mounted, 'valueChange')).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'takes the code out of a message that has no other number',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(code()),
          props: { defaultValue: '11' },
          events: EVENTS,
        });
        await placeCaret(mounted, 2);
        insert(mounted, 'G-482915 is your code.');
        expect(shown(mounted)).toBe('482915');
        expect(inputOf(mounted).value).toBe('482915');
        expect(details(mounted, 'valueComplete')).toEqual(['482915']);
        await placeCaret(mounted, 0, 6);
        // Written in equal groups, as many services do.
        insert(mounted, 'Your code: 111-222. Tell nobody.');
        expect(shown(mounted)).toBe('111222');
        // These are other numbers.
        for (const text of [
          'Order 4829157 is on its way',
          'Order 12 3456 is on its way',
          'Step 2 482915',
        ]) {
          await placeCaret(mounted, 0, 6);
          insert(mounted, text);
          expect(shown(mounted), text).toBe('111222');
        }
        expect(details(mounted, 'valueChange')).toEqual(['482915', '111222']);
      },
      REVIEWED,
    );

    scenario(
      'takes the code out of a message that says it twice',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(code()),
          events: EVENTS,
        });
        // The last line is for a page that reads the message itself (WebOTP).
        await placeCaret(mounted, 0);
        insert(mounted, 'Your code is 482915. @example.com #482915');
        expect(shown(mounted)).toBe('482915');
        expect(details(mounted, 'valueComplete')).toEqual(['482915']);
        await placeCaret(mounted, 0, 6);
        insert(mounted, 'Use 417203 or 111222');
        expect(shown(mounted)).toBe('482915');
        expect(details(mounted, 'valueChange')).toEqual(['482915']);
      },
      REVIEWED_AGAIN,
    );

    scenario(
      'refuses words that would be letters of the code without their spaces',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(code({ slots: 8 })),
          props: { length: 8, characters: 'alphanumeric' },
          events: EVENTS,
        });
        await placeCaret(mounted, 0);
        for (const text of ['Your code is AB12CD34', 'Hello there']) {
          insert(mounted, text);
          expect(shown(mounted), text).toBe('________');
          expect(inputOf(mounted).value, text).toBe('');
        }
        insert(mounted, ' AB12 CD34 ');
        expect(shown(mounted)).toBe('AB12CD34');
        expect(details(mounted, 'valueComplete')).toEqual(['AB12CD34']);
      },
      REVIEWED_AGAIN,
    );

    scenario(
      'refuses a longer number written in groups',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(code()),
          events: EVENTS,
        });
        await placeCaret(mounted, 0);
        for (const text of ['1 800 555 0199', '482915 617203']) {
          insert(mounted, text);
          expect(shown(mounted), text).toBe('______');
        }
        insert(mounted, '482 915');
        expect(shown(mounted)).toBe('482915');
        expect(details(mounted, 'valueChange')).toEqual(['482915']);
      },
      REVIEWED_AGAIN,
    );

    scenario(
      'a part of a code goes where the caret is',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(code()),
          props: { defaultValue: '4815' },
        });
        await placeCaret(mounted, 2);
        insert(mounted, '29');
        expect(shown(mounted)).toBe('482915');
        expect(caret(mounted)).toBe(4);
      },
      PHASE,
    );

    scenario(
      "writes another script's digits as plain ones",
      async ({ mount }) => {
        const mounted = await mount({ template: page(code()) });
        insert(mounted, '٤٨٢٩١٥');
        expect(shown(mounted)).toBe('482915');
      },
      PHASE,
    );
  });

  group('the caret', () => {
    scenario(
      'shows on the slot that typing goes to, while the field has focus',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: page(code()) });
        expect(slotsWith(mounted, 'data-focused')).toEqual([]);
        await keyboard.tab();
        await expect
          .poll(() => slotsWith(mounted, 'data-focused'))
          .toEqual([0]);
        await typeText(keyboard, '48');
        expect(slotsWith(mounted, 'data-focused')).toEqual([2]);
        await keyboard.press('ArrowLeft');
        await expect
          .poll(() => slotsWith(mounted, 'data-focused'))
          .toEqual([1]);
        expect(slotsWith(mounted, 'data-selected')).toEqual([]);
        await keyboard.press('End');
        await typeText(keyboard, '2915');
        // A full code has no empty slot: the last one.
        expect(slotsWith(mounted, 'data-focused')).toEqual([5]);
        inputOf(mounted).blur();
        await expect.poll(() => slotsWith(mounted, 'data-focused')).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'Tab selects the whole code, on every slot',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(code()),
          props: { defaultValue: '482915' },
        });
        await keyboard.tab();
        await expect
          .poll(() => slotsWith(mounted, 'data-selected'))
          .toEqual([0, 1, 2, 3, 4, 5]);
      },
      PHASE,
    );

    scenario(
      'a selection shows on its slots, and typing replaces it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(code()),
          props: { defaultValue: '482915' },
        });
        await placeCaret(mounted, 0, 6);
        await expect
          .poll(() => slotsWith(mounted, 'data-selected'))
          .toEqual([0, 1, 2, 3, 4, 5]);
        await keyboard.press('7');
        expect(shown(mounted)).toBe('7_____');
        expect(slotsWith(mounted, 'data-selected')).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'data-caret says on which side of its slot the caret is',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: page(code()) });
        expect(caretSide(mounted)).toEqual([]);
        await keyboard.tab();
        await expect.poll(() => caretSide(mounted)).toEqual(['0 before']);
        await typeText(keyboard, '482');
        await expect.poll(() => caretSide(mounted)).toEqual(['3 before']);
        await keyboard.press('ArrowLeft');
        await expect.poll(() => caretSide(mounted)).toEqual(['2 before']);
        // A selection has no caret.
        await placeCaret(mounted, 0, 3);
        await expect.poll(() => caretSide(mounted)).toEqual([]);
        await placeCaret(mounted, 3);
        await typeText(keyboard, '915');
        // Behind the last character no slot is left.
        await expect.poll(() => caretSide(mounted)).toEqual(['5 after']);
        await keyboard.press('ArrowLeft');
        await expect.poll(() => caretSide(mounted)).toEqual(['5 before']);
        inputOf(mounted).blur();
        await expect.poll(() => caretSide(mounted)).toEqual([]);
      },
      REVIEWED,
    );

    scenario(
      'goes to the first slot when the app empties the code',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(code()),
          props: { value: '482915' },
          events: EVENTS,
        });
        await placeCaret(mounted, 6);
        await expect
          .poll(() => slotsWith(mounted, 'data-focused'))
          .toEqual([5]);
        await mounted.setProps({ value: '' });
        expect(shown(mounted)).toBe('______');
        await expect
          .poll(() => slotsWith(mounted, 'data-focused'))
          .toEqual([0]);
        expect(caretSide(mounted)).toEqual(['0 before']);
        await keyboard.press('7');
        expect(details(mounted, 'valueChange')).toEqual(['7']);
      },
      REVIEWED,
    );

    scenario(
      'a press on a character selects it, so that typing replaces it',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: page(code()),
          props: { defaultValue: '4829' },
        });
        const slots = mounted.parts('slot');
        await pointer.click(slots[1]!);
        expect(document.activeElement).toBe(inputOf(mounted));
        await expect.poll(() => caret(mounted)).toEqual([1, 2]);
        await expect
          .poll(() => slotsWith(mounted, 'data-selected'))
          .toEqual([1]);
        await keyboard.press('7');
        expect(shown(mounted)).toBe('4729__');
        // Typing goes on behind it, with a caret again.
        expect(caret(mounted)).toBe(2);
        await pointer.click(slots[3]!);
        await expect.poll(() => caret(mounted)).toEqual([3, 4]);
        await keyboard.press('Backspace');
        expect(shown(mounted)).toBe('472___');
      },
      REVIEWED,
    );

    scenario(
      'a press on an empty slot puts it after the last character',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page(code()),
          props: { defaultValue: '4829' },
        });
        await pointer.click(mounted.parts('slot')[5]!);
        expect(document.activeElement).toBe(inputOf(mounted));
        await expect.poll(() => caret(mounted)).toBe(4);
        expect(slotsWith(mounted, 'data-focused')).toEqual([4]);
        expect(slotsWith(mounted, 'data-selected')).toEqual([]);
      },
      REVIEWED,
    );

    scenario(
      'a tap does the same',
      async ({ mount, touch }) => {
        const mounted = await mount({
          template: page(code()),
          props: { defaultValue: '4829' },
        });
        await touch.tap(mounted.parts('slot')[2]!);
        await expect.poll(() => caret(mounted)).toEqual([2, 3]);
        expect(document.activeElement).toBe(inputOf(mounted));
      },
      { phase: 63, needs: ['touch'] },
    );

    scenario(
      'a press between two slots counts for the nearest',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page(
            h(
              'style',
              null,
              `.otc-box { width: 210px }
               .otc-slot:nth-child(3) { margin-right: 30px }
               .otc-spot { position: fixed; width: 2px; height: 2px;
                 pointer-events: none }`,
            ),
            code(),
            h('span', { class: 'otc-spot' }),
          ),
          props: { defaultValue: '482915' },
        });
        const third = mounted.parts('slot')[2]!.getBoundingClientRect();
        const spot = mounted.container.querySelector<HTMLElement>('.otc-spot')!;
        // 6 pixels behind the third slot, and 24 before the fourth.
        spot.style.left = `${third.right + 5}px`;
        spot.style.top = `${third.top + 20}px`;
        await pointer.click(spot);
        await expect.poll(() => caret(mounted)).toEqual([2, 3]);
      },
      REVIEWED,
    );
  });

  group('a complete code', () => {
    scenario(
      'is reported as the last slot fills, after the change',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(code({ slots: 4 })),
          props: { length: 4 },
          events: ['valueChange', 'valueComplete'],
        });
        await keyboard.tab();
        await typeText(keyboard, '4829');
        expect(mounted.eventNames().slice(-2)).toEqual([
          'valueChange',
          'valueComplete',
        ]);
        expect(details(mounted, 'valueComplete')).toEqual(['4829']);
      },
      PHASE,
    );

    scenario(
      'not for a digit corrected in place, but for one deleted and typed',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(code()),
          props: { defaultValue: '482915' },
          events: EVENTS,
        });
        await placeCaret(mounted, 0);
        await keyboard.press('7');
        expect(shown(mounted)).toBe('782915');
        expect(details(mounted, 'valueComplete')).toEqual([]);
        await keyboard.press('End');
        await keyboard.press('Backspace');
        await keyboard.press('6');
        expect(details(mounted, 'valueComplete')).toEqual(['782916']);
      },
      PHASE,
    );

    scenario(
      'for another code over a full one, and not for the same one again',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(code()),
          props: { defaultValue: '482915' },
          events: EVENTS,
        });
        await placeCaret(mounted, 0, 6);
        insert(mounted, '482-915');
        expect(details(mounted, 'valueComplete')).toEqual([]);
        await placeCaret(mounted, 0, 6);
        insert(mounted, '111-222');
        expect(details(mounted, 'valueComplete')).toEqual(['111222']);
      },
      PHASE,
    );

    scenario(
      'for another code that begins or ends as the old one does',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(code()),
          props: { defaultValue: '482915' },
          events: EVENTS,
        });
        await placeCaret(mounted, 0, 6);
        insert(mounted, '417203');
        expect(shown(mounted)).toBe('417203');
        expect(details(mounted, 'valueComplete')).toEqual(['417203']);
        await placeCaret(mounted, 0, 6);
        insert(mounted, '555503');
        expect(details(mounted, 'valueComplete')).toEqual(['417203', '555503']);
      },
      REVIEWED,
    );

    scenario(
      'for a whole code pasted at a caret in a full one',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(code()),
          props: { defaultValue: '482915' },
          events: EVENTS,
        });
        await placeCaret(mounted, 3);
        insert(mounted, '111-222');
        expect(shown(mounted)).toBe('111222');
        expect(details(mounted, 'valueChange')).toEqual(['111222']);
        expect(details(mounted, 'valueComplete')).toEqual(['111222']);
      },
      PHASE,
    );

    scenario(
      'for a code typed over a full one, from the first slot to the last',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: page(code()),
          props: { defaultValue: '482915' },
          events: EVENTS,
        });
        const codes = [
          '617203',
          // Begins, then ends as the code it replaces.
          '617999',
          '123459',
        ];
        for (const [index, next] of codes.entries()) {
          await pointer.click(mounted.parts('slot')[0]!);
          await expect.poll(() => caret(mounted)).toEqual([0, 1]);
          await typeText(keyboard, next);
          expect(shown(mounted)).toBe(next);
          expect(details(mounted, 'valueComplete')).toEqual(
            codes.slice(0, index + 1),
          );
        }
      },
      REVIEWED_AGAIN,
    );

    scenario(
      'not for a part of a full code typed over, nor for its parts in another order',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: page(code()),
          props: { defaultValue: '482915' },
          events: EVENTS,
        });
        const slots = mounted.parts('slot');
        await pointer.click(slots[3]!);
        await expect.poll(() => caret(mounted)).toEqual([3, 4]);
        await typeText(keyboard, '999');
        await pointer.click(slots[0]!);
        await expect.poll(() => caret(mounted)).toEqual([0, 1]);
        await typeText(keyboard, '111');
        expect(shown(mounted)).toBe('111999');
        expect(details(mounted, 'valueComplete')).toEqual([]);
        // On to the end, all six are new.
        await typeText(keyboard, '222');
        expect(details(mounted, 'valueComplete')).toEqual(['111222']);
      },
      REVIEWED_AGAIN,
    );

    scenario(
      'not for a value from props or from a reset',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(h('form', null, code())),
          props: { defaultValue: '482915' },
          events: EVENTS,
        });
        await keyboard.tab();
        await keyboard.press('Backspace');
        expect(shown(mounted)).toBe('______');
        mounted.container.querySelector('form')!.reset();
        await expect.poll(() => shown(mounted)).toBe('482915');
        await mounted.setProps({ value: '111222' });
        expect(shown(mounted)).toBe('111222');
        expect(details(mounted, 'valueComplete')).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'at once, for an owner that answers later',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(code()),
          props: { value: '48291' },
          events: EVENTS,
        });
        await placeCaret(mounted, 5);
        await keyboard.press('5');
        expect(details(mounted, 'valueComplete')).toEqual(['482915']);
        await mounted.setProps({ value: '482915' });
        expect(shown(mounted)).toBe('482915');
        expect(details(mounted, 'valueComplete')).toEqual(['482915']);
      },
      PHASE,
    );

    scenario(
      'for a digit typed again before its owner answered',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(code()),
          props: { value: '482915' },
          events: EVENTS,
        });
        await placeCaret(mounted, 6);
        await keyboard.press('Backspace');
        await keyboard.press('5');
        expect(shown(mounted)).toBe('482915');
        expect(details(mounted, 'valueChange')).toEqual(['48291', '482915']);
        expect(details(mounted, 'valueComplete')).toEqual(['482915']);
        await mounted.setProps({ value: '48291' });
        expect(shown(mounted)).toBe('482915');
        await mounted.setProps({ value: '482915' });
        inputOf(mounted).blur();
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(shown(mounted)).toBe('482915');
        expect(details(mounted, 'valueComplete')).toEqual(['482915']);
      },
      LATE,
    );

    scenario(
      'may be emptied by the one who hears it',
      async ({ mount, keyboard }) => {
        const holder: { mounted?: MountedCode } = {};
        const mounted = await mount({
          template: page(code()),
          props: {
            value: '48291',
            onValueComplete: () => {
              void holder.mounted?.setProps({ value: '' });
            },
          },
        });
        holder.mounted = mounted;
        await placeCaret(mounted, 5);
        await keyboard.press('5');
        await expect.poll(() => shown(mounted)).toBe('______');
        expect(inputOf(mounted).value).toBe('');
        expect(document.activeElement).toBe(inputOf(mounted));
      },
      PHASE,
    );
  });

  group('submitting by itself', () => {
    /** The codes a form was sent with. */
    const sentBy = (mounted: MountedCode) => {
      const sent: unknown[] = [];
      mounted.container
        .querySelector('form')!
        .addEventListener('submit', (event) => {
          event.preventDefault();
          sent.push(new FormData(event.target as HTMLFormElement).get('code'));
        });
      return sent;
    };
    const inForm = () =>
      page(h('form', null, code(), h('button', { type: 'submit' }, 'Send')));
    const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

    scenario(
      'only when asked to',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: inForm(),
          props: { name: 'code' },
        });
        const sent = sentBy(mounted);
        await keyboard.tab();
        await typeText(keyboard, '482915');
        await settle();
        expect(sent).toEqual([]);
        await keyboard.press('Enter');
        expect(sent).toEqual(['482915']);
      },
      PHASE,
    );

    scenario(
      'sends a code once, and Enter right after sends nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: inForm(),
          props: { name: 'code', shouldSubmitOnComplete: true },
        });
        const sent = sentBy(mounted);
        await keyboard.tab();
        await typeText(keyboard, '482915');
        // At once: a poll would use up the second Enter waits for.
        await keyboard.press('Enter');
        await settle();
        expect(sent).toEqual(['482915']);
        // The same code, full again.
        await keyboard.press('Backspace');
        await keyboard.press('5');
        await settle();
        expect(sent).toEqual(['482915']);
        await keyboard.press('Backspace');
        await keyboard.press('6');
        await expect.poll(() => sent).toEqual(['482915', '482916']);
      },
      PHASE,
    );

    scenario(
      'Enter sends the same code again a second later',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: inForm(),
          props: { name: 'code', shouldSubmitOnComplete: true },
        });
        const sent = sentBy(mounted);
        await keyboard.tab();
        await typeText(keyboard, '482915');
        await expect.poll(() => sent).toEqual(['482915']);
        await new Promise((resolve) => setTimeout(resolve, 1100));
        await keyboard.press('Enter');
        expect(sent).toEqual(['482915', '482915']);
      },
      PHASE,
    );

    scenario(
      'goes through the button of the form, as Enter does',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: inForm(),
          props: { name: 'code', shouldSubmitOnComplete: true },
        });
        const button = mounted.container.querySelector('button')!;
        const submitters: unknown[] = [];
        mounted.container
          .querySelector('form')!
          .addEventListener('submit', (event) => {
            event.preventDefault();
            submitters.push(event.submitter);
          });
        // A button that is disabled stops Enter too.
        button.disabled = true;
        await keyboard.tab();
        await typeText(keyboard, '482915');
        await settle();
        expect(submitters).toEqual([]);
        button.disabled = false;
        await keyboard.press('Backspace');
        await keyboard.press('6');
        await expect.poll(() => submitters.length).toBe(1);
        expect(submitters[0]).toBe(button);
      },
      REVIEWED,
    );

    scenario(
      'a button that prevents its click stops it, as it stops Enter',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: inForm(),
          props: { name: 'code', shouldSubmitOnComplete: true },
        });
        const sent = sentBy(mounted);
        let isPending = true;
        let clicks = 0;
        mounted.container
          .querySelector('button')!
          .addEventListener('click', (event) => {
            clicks++;
            if (isPending) event.preventDefault();
          });
        await keyboard.tab();
        await typeText(keyboard, '482915');
        await expect.poll(() => clicks).toBe(1);
        await settle();
        expect(sent).toEqual([]);
        // It wasn't sent, so the same code goes once it is full again.
        isPending = false;
        await keyboard.press('Backspace');
        await keyboard.press('5');
        await expect.poll(() => sent).toEqual(['482915']);
        expect(clicks).toBe(2);
      },
      REVIEWED_AGAIN,
    );

    scenario(
      'never sends a code twice, though another one went between',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: inForm(),
          props: { name: 'code', shouldSubmitOnComplete: true },
          events: EVENTS,
        });
        const sent = sentBy(mounted);
        insert(mounted, '482915');
        await expect.poll(() => sent).toEqual(['482915']);
        await placeCaret(mounted, 0, 6);
        insert(mounted, '417203');
        await expect.poll(() => sent).toEqual(['482915', '417203']);
        await placeCaret(mounted, 0, 6);
        insert(mounted, '482915');
        expect(details(mounted, 'valueComplete')).toEqual([
          '482915',
          '417203',
          '482915',
        ]);
        await settle();
        expect(sent).toEqual(['482915', '417203']);
        // The person still can.
        await pointer.click(mounted.container.querySelector('button')!);
        expect(sent).toEqual(['482915', '417203', '482915']);
      },
      REVIEWED_AGAIN,
    );

    scenario(
      'sends the code as its owner writes it',
      async ({ mount, keyboard }) => {
        const holder: { mounted?: MountedCode } = {};
        const mounted = await mount({
          template: inForm(),
          props: {
            name: 'code',
            value: '',
            characters: 'alphanumeric',
            shouldSubmitOnComplete: true,
            onValueChange: (value) => {
              void holder.mounted?.setProps({ value: value.toUpperCase() });
            },
          },
        });
        holder.mounted = mounted;
        const sent = sentBy(mounted);
        await keyboard.tab();
        for (const [index, character] of [...'ab12cd'].entries()) {
          await keyboard.press(character);
          await expect
            .poll(() => shown(mounted).replaceAll('_', ''))
            .toBe('AB12CD'.slice(0, index + 1));
        }
        await expect.poll(() => sent).toEqual(['AB12CD']);
        await settle();
        expect(sent).toEqual(['AB12CD']);
      },
      REVIEWED,
    );

    scenario(
      'comes after valueComplete',
      async ({ mount, keyboard }) => {
        const order: string[] = [];
        const mounted = await mount({
          template: inForm(),
          props: {
            name: 'code',
            shouldSubmitOnComplete: true,
            onValueComplete: (value) => order.push(`complete ${value}`),
          },
        });
        mounted.container
          .querySelector('form')!
          .addEventListener('submit', (event) => {
            event.preventDefault();
            order.push('submit');
          });
        await keyboard.tab();
        await typeText(keyboard, '482915');
        await expect.poll(() => order).toEqual(['complete 482915', 'submit']);
      },
      PHASE,
    );

    scenario(
      "runs the form's checks, as any submit does",
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(
            h(
              'form',
              null,
              code(),
              h('input', { id: 'name', required: '', 'aria-label': 'Name' }),
            ),
          ),
          props: { name: 'code', shouldSubmitOnComplete: true },
        });
        const sent = sentBy(mounted);
        await keyboard.tab();
        await typeText(keyboard, '482915');
        await settle();
        expect(sent).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a corrected code goes with Enter, and any with the button, at once',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: inForm(),
          props: { name: 'code', shouldSubmitOnComplete: true },
        });
        const sent = sentBy(mounted);
        await keyboard.tab();
        await typeText(keyboard, '482915');
        await settle();
        // The button is no habit.
        await pointer.click(mounted.container.querySelector('button')!);
        expect(sent).toEqual(['482915', '482915']);
        await placeCaret(mounted, 0);
        await keyboard.press('7');
        await keyboard.press('Enter');
        expect(sent).toEqual(['482915', '482915', '782915']);
      },
      PHASE,
    );

    scenario(
      'does nothing outside a form',
      async ({ mount, keyboard }) => {
        const errors: unknown[] = [];
        const onError = (event: ErrorEvent) => errors.push(event.message);
        window.addEventListener('error', onError);
        try {
          const mounted = await mount({
            template: page(code()),
            props: { shouldSubmitOnComplete: true },
            events: EVENTS,
          });
          await keyboard.tab();
          await typeText(keyboard, '482915');
          await settle();
          await keyboard.press('Enter');
          expect(details(mounted, 'valueComplete')).toEqual(['482915']);
          expect(errors).toEqual([]);
        } finally {
          window.removeEventListener('error', onError);
        }
      },
      PHASE,
    );

    scenario(
      'not for a value from props, nor for an agent',
      async ({ mount }) => {
        const mounted = await mount({
          template: inForm(),
          props: { name: 'code', shouldSubmitOnComplete: true },
          events: EVENTS,
        });
        const sent = sentBy(mounted);
        const [entry] = createAgent()
          .snapshot()
          .filter((each) => each.component === 'otp-input' && !each.offPage);
        await createAgent().act({
          steps: [{ ref: entry!.ref, action: 'setValue', args: ['482915'] }],
        } as never);
        expect(shown(mounted)).toBe('482915');
        expect(details(mounted, 'valueComplete')).toEqual(['482915']);
        await mounted.setProps({ value: '111222' });
        await settle();
        expect(sent).toEqual([]);
      },
      PHASE,
    );
  });

  group('a hidden code', () => {
    scenario(
      'type="password" hides the characters in the slots, and follows it',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(code({ input: { type: 'password' } })),
          props: { defaultValue: '482' },
        });
        await expect.poll(() => shown(mounted)).toBe('•••___');
        inputOf(mounted).type = 'text';
        await expect.poll(() => shown(mounted)).toBe('482___');
      },
      PHASE,
    );

    scenario(
      'an agent never reads a code, whatever the input asks the browser for',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(code({ input: { autocomplete: 'off' } })),
          props: { defaultValue: '482915' },
        });
        const read = () =>
          createAgent()
            .snapshot()
            .filter((each) => each.component === 'otp-input' && !each.offPage);
        const [entry] = read();
        expect(entry!.label).toBe('Security code');
        expect(JSON.stringify(entry)).not.toContain('482');
        expect(entry!.actions).toEqual(
          expect.arrayContaining(['setValue', 'clear']),
        );
        const cleared = await createAgent().act({
          steps: [{ ref: entry!.ref, action: 'clear' }],
        });
        expect(cleared.ok).toBe(true);
        expect(JSON.stringify(cleared)).not.toContain('482');
        expect(shown(mounted)).toBe('______');
      },
      PHASE,
    );
  });

  group('the input over the slots', () => {
    scenario(
      'covers them and shows nothing of its own',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(
            // A page's own color for the text of every input.
            h('style', null, 'input { -webkit-text-fill-color: red }'),
            code(),
          ),
          props: { defaultValue: '482915' },
        });
        const input = inputOf(mounted);
        input.focus();
        const style = getComputedStyle(input);
        const clear = 'rgba(0, 0, 0, 0)';
        expect(style.position).toBe('absolute');
        expect(style.color).toBe(clear);
        expect(style.webkitTextFillColor).toBe(clear);
        expect(style.caretColor).toBe(clear);
        expect(style.backgroundColor).toBe(clear);
        expect(style.borderTopWidth).toBe('0px');
        expect(style.borderInlineStartWidth).toBe('0px');
        expect(style.outlineStyle).toBe('none');
        // iOS zooms into a field with smaller text.
        expect(style.fontSize).toBe('16px');
        // iOS offers no paste menu over a field with no opacity.
        expect(style.opacity).toBe('1');
        const over = input.getBoundingClientRect();
        const box = mounted.part('wrapper').getBoundingClientRect();
        for (const side of ['left', 'top', 'right', 'bottom'] as const) {
          expect(over[side], side).toBeCloseTo(box[side], 0);
        }
      },
      PHASE,
    );

    scenario(
      'covers only them in a page that positions nothing',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(
            h('style', null, '.otc-box.otc-box { position: static }'),
            code(),
          ),
        });
        const over = inputOf(mounted).getBoundingClientRect();
        const box = mounted.part('wrapper').getBoundingClientRect();
        for (const side of ['left', 'top', 'right', 'bottom'] as const) {
          expect(over[side], side).toBeCloseTo(box[side], 0);
        }
      },
      REVIEWED,
    );

    scenario(
      'yields to an inline style of its own',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(code({ input: { style: 'font-size: 20px' } })),
        });
        expect(getComputedStyle(inputOf(mounted)).fontSize).toBe('20px');
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads one field, and no slots',
      async ({ mount, spoken }) => {
        await mount({
          template: page(code()),
          props: { defaultValue: '482' },
        });
        const phrases = await spoken();
        expect(phrases).toContain(
          'textbox, Security code, 482, 6 digits from the message',
        );
        expect(phrases).not.toContain('4');
      },
      PHASE,
    );

    scenario(
      'a real screen reader says each digit and nothing more, then the error',
      async ({ mount, screenReader }) => {
        const holder: { mounted?: MountedCode } = {};
        const mounted = await mount({
          template: page(
            h('input', { id: 'field', 'aria-label': 'Name' }),
            code(),
          ),
          props: {
            // As an app that checks the code answers: right after a key, the
            // only time a test hears VoiceOver.
            onValueComplete: () => {
              void holder.mounted?.setProps({ isInvalid: true });
            },
          },
        });
        holder.mounted = mounted;
        await screenReader.startFrom(
          mounted.container.querySelector<HTMLElement>('#field')!,
        );
        await screenReader.press('Tab');
        expect(await screenReader.spoken()).toMatch(
          /Security code.*(edit text|edit)/,
        );
        await screenReader.type('48');
        const digits = await screenReader.spoken();
        expect(digits).toMatch(/4.*8/);
        expect(digits).not.toMatch(/Security|selected|of 6/i);
        await screenReader.press('ArrowLeft');
        const moved = await screenReader.spoken();
        expect(moved).toMatch(/8/);
        expect(moved).not.toMatch(/selected/i);
        await screenReader.type('2915');
        let said = '';
        await expect
          .poll(async () => (said += await screenReader.spoken()), {
            timeout: 10_000,
          })
          .toMatch(/That code is wrong/);
      },
      SCREEN_READER,
    );
  });
});

type MountedForm = Mounted<FormProps, FormState>;

/** The field under the name `code` in UniAria's Form, with a Send button. */
const signIn = (
  props: Readonly<Record<string, unknown>> = {},
): readonly TemplateNode[] => [
  LAYOUT,
  h(
    'form',
    { part: 'root', 'aria-label': 'Sign in' },
    nested(
      COMPONENT,
      { name: 'code', ...props },
      h(
        'div',
        { part: 'root' },
        h('label', { part: 'label' }, 'Security code'),
        h(
          'div',
          { part: 'wrapper', class: 'otc-box' },
          ...Array.from({ length: 6 }, (_, index) =>
            h('span', {
              part: 'slot',
              'data-key': String(index),
              class: 'otc-slot',
            }),
          ),
          h('input', { part: 'input' }),
        ),
        h('p', { part: 'error' }, h('span', { part: 'errorText' })),
      ),
    ),
    h('button', { type: 'submit', id: 'send' }, 'Send'),
  ),
];

const codePart = (mounted: MountedForm, name: string) =>
  mounted.container.querySelector<HTMLElement>(partSelector(COMPONENT, name))!;

const codeShown = (mounted: MountedForm) =>
  Array.from(
    mounted.container.querySelectorAll(partSelector(COMPONENT, 'slot')),
    (slot) => slot.textContent || '_',
  ).join('');

/** A `handleSubmit` that records what it was called with. */
const submissions = () => {
  const calls: FormValues[] = [];
  return {
    calls,
    handleSubmit: (values: FormValues) => void calls.push(values),
  };
};

/** OneTimeCodeField in UniAria's Form (spec, Errors and Submitting by itself). */
export const oneTimeCodeFieldFormConformance = defineConformance<
  FormProps,
  FormState
>('form', ({ scenario, group }) => {
  group('one-time code field', () => {
    scenario(
      'a code that is not full is too short, and is not submitted',
      async ({ mount, keyboard, pointer }) => {
        const { calls, handleSubmit } = submissions();
        const mounted = await mount({
          template: signIn(),
          props: { handleSubmit },
          events: ['submitted', 'submitFailed'],
        });
        const send = mounted.container.querySelector<HTMLElement>('#send')!;
        codePart(mounted, 'input').focus();
        await typeText(keyboard, '482');
        await pointer.click(send);
        await expect.poll(() => mounted.eventNames()).toEqual(['submitFailed']);
        expect(codePart(mounted, 'errorText').textContent).toBe(
          'Use at least 6 characters',
        );
        await expect
          .poll(() => document.activeElement)
          .toBe(codePart(mounted, 'input'));
        await keyboard.press('End');
        await typeText(keyboard, '915');
        await pointer.click(send);
        await expect.poll(() => calls).toEqual([{ code: '482915' }]);
      },
      PHASE,
    );

    scenario(
      "the form's setValue fills the slots, and completes nothing",
      async ({ mount }) => {
        const { calls, handleSubmit } = submissions();
        const completed: unknown[] = [];
        const mounted = await mount({
          template: signIn({
            shouldSubmitOnComplete: true,
            onValueComplete: (value: unknown) => completed.push(value),
          }),
          props: { handleSubmit },
        });
        await mounted.call('setValue', 'code', '482915');
        await expect.poll(() => codeShown(mounted)).toBe('482915');
        await new Promise((resolve) => setTimeout(resolve, 60));
        expect(completed).toEqual([]);
        expect(calls).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a field still invalid from the last code sends the new one',
      async ({ mount, keyboard }) => {
        const { calls, handleSubmit } = submissions();
        const mounted = await mount({
          template: signIn({ shouldSubmitOnComplete: true }),
          props: { handleSubmit },
        });
        codePart(mounted, 'input').focus();
        await typeText(keyboard, '111222');
        await expect.poll(() => calls).toEqual([{ code: '111222' }]);
        await mounted.call('setFieldErrors', 'code', ['That code is wrong.']);
        expect(codePart(mounted, 'errorText').textContent).toBe(
          'That code is wrong.',
        );
        (codePart(mounted, 'input') as HTMLInputElement).select();
        await typeText(keyboard, '482915');
        await expect
          .poll(() => calls)
          .toEqual([{ code: '111222' }, { code: '482915' }]);
      },
      PHASE,
    );

    scenario(
      'a code the form had no time for is sent when it is full again',
      async ({ mount, keyboard }) => {
        const calls: FormValues[] = [];
        let answer: (() => void) | undefined;
        const mounted = await mount({
          template: signIn({ shouldSubmitOnComplete: true }),
          props: {
            handleSubmit: (values: FormValues) => {
              calls.push(values);
              return new Promise<void>((resolve) => {
                answer = resolve;
              });
            },
          },
        });
        codePart(mounted, 'input').focus();
        await typeText(keyboard, '111222');
        await expect.poll(() => calls).toEqual([{ code: '111222' }]);
        // The form ignores this one, since it is still sending.
        (codePart(mounted, 'input') as HTMLInputElement).select();
        await typeText(keyboard, '482915');
        await new Promise((resolve) => setTimeout(resolve, 60));
        answer!();
        await expect.poll(() => mounted.state().isSubmitting).toBe(false);
        expect(calls).toHaveLength(1);
        await keyboard.press('Backspace');
        await keyboard.press('5');
        await expect
          .poll(() => calls)
          .toEqual([{ code: '111222' }, { code: '482915' }]);
      },
      REVIEWED,
    );
  });
});
