/**
 * Toolbar conformance, from the spec approved by @tenphi on 2026-12-07
 * (`packages/core/src/components/toolbar/spec.md`): a `role="toolbar"` root
 * around controls of any kind, which it writes nothing on; one tab stop
 * from where Tab goes rather than from `tabindex`; the arrows of its
 * orientation (right to left too), Home and End over the controls Tab would
 * reach, wrapping by default; text fields that keep their caret's keys;
 * keys a control prevented, and overlays in its markup, left alone;
 * entering at the control focused last by keyboard only; focus that moves
 * on when the focused control leaves; the `focus()` action; a toolbar
 * inside another as a group; the agent bridge, public state, render counts
 * and spoken output.
 *
 * Phase 16, above every adapter's phase, so every scenario here is skipped
 * until the implementation raises the toolbar suite's phase to 16.
 *
 * Text fields stand before and after the toolbar, since WebKit's Tab skips
 * plain buttons; scenarios that Tab into the toolbar use UniAria's Buttons
 * and ToggleButtons, which write `tabindex="0"` on their roots themselves.
 */

import { defineConformance, h, nested } from '@uniaria/testing';
import type {
  KeyboardInput,
  Mounted,
  TemplateElement,
  TemplateNode,
} from '@uniaria/testing';
import { createAgent } from '@uniaria/core/agent';
import { expect } from 'vitest';

import type { ToolbarProps, ToolbarState } from './types';

type MountedToolbar = Mounted<ToolbarProps, ToolbarState>;

const PHASE = { phase: 16 } as const;

/** A ToggleButton, as the spec's formatting example has them. */
const toggle = (
  label: string,
  props: Readonly<Record<string, unknown>> = {},
): TemplateNode =>
  nested('toggle-button', props, h('button', { part: 'root' }, label));

/** A Button. */
const button = (
  label: string,
  props: Readonly<Record<string, unknown>> = {},
): TemplateNode =>
  nested('button', props, h('button', { part: 'root' }, label));

/** A Button disabled with `aria-disabled`, which stays focusable. */
const focusableDisabled = (label: string): TemplateNode =>
  button(label, { isDisabled: true, isFocusableWhenDisabled: true });

/** A plain `<button>`, which no UniAria component writes on. */
const plain = (
  label: string,
  attrs: Readonly<Record<string, string>> = {},
): TemplateElement => h('button', { type: 'button', ...attrs }, label);

/** Bold, Italic and Underline. */
const FORMATTING = (): TemplateNode[] => [
  toggle('Bold'),
  toggle('Italic'),
  toggle('Underline'),
];

/** The toolbar's root, named "Text formatting" unless `attrs` say otherwise. */
function toolbar(
  controls: readonly TemplateNode[] = FORMATTING(),
  attrs: Readonly<Record<string, string>> = {},
): TemplateElement {
  return h(
    'div',
    { part: 'root', 'aria-label': 'Text formatting', ...attrs },
    ...controls,
  );
}

/** Text fields before and after, for Tab. */
function between(nodes: readonly TemplateNode[]): TemplateNode[] {
  return [
    h('input', { 'aria-label': 'Before' }),
    ...nodes,
    h('input', { 'aria-label': 'After' }),
  ];
}

/** A toolbar inside another, as a consumer nests them. */
function alignment(
  props: Readonly<Record<string, unknown>> = {},
  controls: readonly TemplateNode[] = [
    toggle('Left'),
    toggle('Center'),
    toggle('Right'),
  ],
): TemplateNode {
  return nested(
    'toolbar',
    props,
    h('div', { part: 'root', 'aria-label': 'Alignment' }, ...controls),
  );
}

/** A control's name: its `aria-label`, else its text. */
const nameOf = (element: Element): string =>
  element.getAttribute('aria-label') ?? element.textContent?.trim() ?? '';

/** The one control named `name`. */
function control(mounted: MountedToolbar, name: string): HTMLElement {
  const found = [
    ...mounted.container.querySelectorAll<HTMLElement>(
      'button, a, input, textarea',
    ),
  ].filter((element) => nameOf(element) === name);
  if (found.length !== 1) {
    throw new Error(`${found.length} controls named "${name}".`);
  }
  return found[0]!;
}

function activeElement(mounted: MountedToolbar): Element | null {
  return mounted.container.ownerDocument.activeElement;
}

/** The name of the element with focus, or `null` while none in the page has it. */
function focused(mounted: MountedToolbar): string | null {
  const active = activeElement(mounted);
  return active && mounted.container.contains(active) ? nameOf(active) : null;
}

/** Every toolbar root in the page, outer first. */
function roots(mounted: MountedToolbar): HTMLElement[] {
  return [
    ...mounted.container.querySelectorAll<HTMLElement>('[data-uni="toolbar"]'),
  ];
}

/** Focuses the field before the toolbar, then Tabs into it. */
async function tabIn(
  mounted: MountedToolbar,
  keyboard: KeyboardInput,
): Promise<void> {
  control(mounted, 'Before').focus();
  await keyboard.tab();
}

/** Focuses the field after the toolbar, then Shift+Tabs into it. */
async function tabBackIn(
  mounted: MountedToolbar,
  keyboard: KeyboardInput,
): Promise<void> {
  control(mounted, 'After').focus();
  await keyboard.tab({ isBackward: true });
}

/** Presses each key and gives where focus went after each. */
async function visits(
  mounted: MountedToolbar,
  keyboard: KeyboardInput,
  keys: readonly string[],
): Promise<(string | null)[]> {
  const visited: (string | null)[] = [];
  for (const key of keys) {
    await keyboard.press(key);
    visited.push(focused(mounted));
  }
  return visited;
}

/** Presses `key` with modifiers held, released in reverse. */
async function chord(
  keyboard: KeyboardInput,
  modifiers: readonly string[],
  key: string,
): Promise<void> {
  for (const modifier of modifiers) await keyboard.down(modifier);
  await keyboard.press(key);
  for (const modifier of [...modifiers].reverse()) await keyboard.up(modifier);
}

/** Apple devices, where Option (Alt) is the modifier Ctrl is elsewhere. */
const isApple = () => /^(Mac|iPhone|iPad)/i.test(navigator.platform);

/**
 * Records whether each keydown was prevented once the page has seen it,
 * until `stop()`. A key pressed twice keeps its last.
 */
function watchKeys(mounted: MountedToolbar): {
  readonly prevented: Record<string, boolean>;
  stop(): void;
} {
  const prevented: Record<string, boolean> = {};
  const document = mounted.container.ownerDocument;
  const onKeyDown = (event: KeyboardEvent) => {
    prevented[event.key] = event.defaultPrevented;
  };
  document.addEventListener('keydown', onKeyDown);
  return {
    prevented,
    stop: () => document.removeEventListener('keydown', onKeyDown),
  };
}

/** A field's caret, or its selection as `start-end`. */
function caretOf(field: HTMLInputElement | HTMLTextAreaElement): string {
  const { selectionStart, selectionEnd } = field;
  return selectionStart === selectionEnd
    ? String(selectionStart)
    : `${selectionStart}-${selectionEnd}`;
}

/**
 * Eight plain buttons of 60px in a toolbar 170px wide that scrolls: the
 * third is cut short, the rest out of view.
 */
const SCROLLING = (): TemplateNode[] => [
  h(
    'style',
    null,
    '.sc-bar { display: flex; width: 170px; overflow: auto }' +
      ' .sc-item { flex: none; box-sizing: border-box; width: 60px; margin: 0; padding: 0 }',
  ),
  toolbar(
    Array.from({ length: 8 }, (_, index) =>
      plain(`Tool ${index + 1}`, { class: 'sc-item' }),
    ),
    { class: 'sc-bar' },
  ),
];

/** Whether `element` lies whole inside `box`'s visible area. */
function isInside(element: Element, box: Element): boolean {
  const inner = element.getBoundingClientRect();
  const outer = box.getBoundingClientRect();
  return (
    inner.left >= outer.left - 1 &&
    inner.right <= outer.right + 1 &&
    inner.top >= outer.top - 1 &&
    inner.bottom <= outer.bottom + 1
  );
}

export const toolbarConformance = defineConformance<ToolbarProps, ToolbarState>(
  'toolbar',
  ({ scenario, group }) => {
    group('anatomy', () => {
      scenario(
        'a toolbar root with its orientation, named by the consumer, never a tab stop itself',
        async ({ mount }) => {
          const mounted = await mount({ template: toolbar() });
          const root = mounted.part();
          expect(root.getAttribute('data-uni')).toBe('toolbar');
          expect(root.getAttribute('role')).toBe('toolbar');
          expect(root.getAttribute('aria-orientation')).toBe('horizontal');
          expect(root.getAttribute('data-orientation')).toBe('horizontal');
          expect(root.getAttribute('aria-label')).toBe('Text formatting');
          expect(root.hasAttribute('tabindex')).toBe(false);
          expect(root.hasAttribute('aria-labelledby')).toBe(false);
        },
        PHASE,
      );

      scenario(
        'keeps the name the consumer gives with aria-labelledby',
        async ({ mount }) => {
          const mounted = await mount({
            template: [
              h('h3', { id: 'format-title' }, 'Format'),
              toolbar(FORMATTING(), {
                'aria-label': '',
                'aria-labelledby': 'format-title',
              }),
            ],
          });
          expect(mounted.part().getAttribute('aria-labelledby')).toBe(
            'format-title',
          );
        },
        PHASE,
      );

      scenario(
        'vertical: aria-orientation and data-orientation say so',
        async ({ mount }) => {
          const mounted = await mount({
            template: toolbar(),
            props: { orientation: 'vertical' },
          });
          const root = mounted.part();
          expect(root.getAttribute('role')).toBe('toolbar');
          expect(root.getAttribute('aria-orientation')).toBe('vertical');
          expect(root.getAttribute('data-orientation')).toBe('vertical');
        },
        PHASE,
      );

      scenario(
        'an orientation it does not know is horizontal',
        async ({ mount }) => {
          const mounted = await mount({
            template: toolbar(),
            props: { orientation: 'diagonal' as never },
          });
          expect(mounted.part().getAttribute('aria-orientation')).toBe(
            'horizontal',
          );
          expect(mounted.part().getAttribute('data-orientation')).toBe(
            'horizontal',
          );
          expect(mounted.state().orientation).toBe('horizontal');
        },
        PHASE,
      );

      scenario(
        'a new orientation rewrites the root',
        async ({ mount }) => {
          const mounted = await mount({ template: toolbar() });
          await mounted.setProps({ orientation: 'vertical' });
          expect(mounted.part().getAttribute('aria-orientation')).toBe(
            'vertical',
          );
          expect(mounted.part().getAttribute('data-orientation')).toBe(
            'vertical',
          );
          await mounted.setProps({ orientation: 'horizontal' });
          expect(mounted.part().getAttribute('aria-orientation')).toBe(
            'horizontal',
          );
        },
        PHASE,
      );

      scenario(
        'writes nothing on the controls, before or after keys move focus',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: between([
              toolbar([
                toggle('Bold'),
                plain('Strike'),
                h('a', { href: '#top' }, 'Help'),
              ]),
            ]),
          });
          const strike = control(mounted, 'Strike');
          const help = control(mounted, 'Help');
          const bold = control(mounted, 'Bold');
          const before = {
            strike: strike.getAttributeNames().sort(),
            help: help.getAttributeNames().sort(),
            boldTabIndex: bold.getAttribute('tabindex'),
          };
          expect(before.strike).toEqual(['type']);
          expect(before.help).toEqual(['href']);
          // Button writes its own tab stop.
          expect(before.boldTabIndex).toBe('0');
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowRight');
          await keyboard.press('ArrowRight');
          expect(focused(mounted)).toBe('Help');
          expect(strike.getAttributeNames().sort()).toEqual(before.strike);
          expect(help.getAttributeNames().sort()).toEqual(before.help);
          expect(bold.getAttribute('tabindex')).toBe('0');
        },
        PHASE,
      );
    });

    group('keyboard', () => {
      scenario(
        'Tab enters at the first control, and Tab again leaves the toolbar',
        async ({ mount, keyboard }) => {
          const mounted = await mount({ template: between([toolbar()]) });
          await tabIn(mounted, keyboard);
          expect(focused(mounted)).toBe('Bold');
          await keyboard.tab();
          expect(focused(mounted)).toBe('After');
        },
        PHASE,
      );

      scenario(
        'Shift+Tab into a toolbar never visited lands on its first enabled control',
        async ({ mount, keyboard }) => {
          const mounted = await mount({ template: between([toolbar()]) });
          await tabBackIn(mounted, keyboard);
          expect(focused(mounted)).toBe('Bold');
          await keyboard.tab({ isBackward: true });
          expect(focused(mounted)).toBe('Before');
        },
        PHASE,
      );

      scenario(
        'ArrowRight and ArrowLeft move to the next and previous control, wrapping at the ends',
        async ({ mount, keyboard }) => {
          const mounted = await mount({ template: between([toolbar()]) });
          await tabIn(mounted, keyboard);
          const keys = watchKeys(mounted);
          expect(
            await visits(mounted, keyboard, [
              'ArrowRight',
              'ArrowRight',
              'ArrowRight',
              'ArrowLeft',
              'ArrowLeft',
            ]),
          ).toEqual(['Italic', 'Underline', 'Bold', 'Underline', 'Italic']);
          keys.stop();
          expect(keys.prevented).toEqual({ ArrowRight: true, ArrowLeft: true });
        },
        PHASE,
      );

      scenario(
        'shouldFocusWrap false: the arrows stop at the ends',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: between([toolbar()]),
            props: { shouldFocusWrap: false },
          });
          await tabIn(mounted, keyboard);
          expect(
            await visits(mounted, keyboard, [
              'ArrowLeft',
              'ArrowRight',
              'ArrowRight',
              'ArrowRight',
            ]),
          ).toEqual(['Bold', 'Italic', 'Underline', 'Underline']);
        },
        PHASE,
      );

      scenario(
        'Home and End move to the first and last control',
        async ({ mount, keyboard }) => {
          const mounted = await mount({ template: between([toolbar()]) });
          await tabIn(mounted, keyboard);
          const keys = watchKeys(mounted);
          expect(await visits(mounted, keyboard, ['End', 'Home'])).toEqual([
            'Underline',
            'Bold',
          ]);
          keys.stop();
          expect(keys.prevented).toEqual({ End: true, Home: true });
        },
        PHASE,
      );

      scenario(
        'horizontal: ArrowDown and ArrowUp are left to the control',
        async ({ mount, keyboard }) => {
          const mounted = await mount({ template: between([toolbar()]) });
          await tabIn(mounted, keyboard);
          const keys = watchKeys(mounted);
          expect(
            await visits(mounted, keyboard, ['ArrowDown', 'ArrowUp']),
          ).toEqual(['Bold', 'Bold']);
          keys.stop();
          expect(keys.prevented).toEqual({ ArrowDown: false, ArrowUp: false });
        },
        PHASE,
      );

      scenario(
        'vertical: ArrowDown and ArrowUp move, wrapping; ArrowLeft and ArrowRight are left to the control',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: between([toolbar()]),
            props: { orientation: 'vertical' },
          });
          await tabIn(mounted, keyboard);
          const keys = watchKeys(mounted);
          expect(
            await visits(mounted, keyboard, [
              'ArrowDown',
              'ArrowUp',
              'ArrowUp',
              'ArrowDown',
              'ArrowRight',
              'ArrowLeft',
            ]),
          ).toEqual(['Italic', 'Bold', 'Underline', 'Bold', 'Bold', 'Bold']);
          keys.stop();
          expect(keys.prevented).toEqual({
            ArrowDown: true,
            ArrowUp: true,
            ArrowRight: false,
            ArrowLeft: false,
          });
        },
        PHASE,
      );

      scenario(
        'right to left: ArrowLeft moves forward and ArrowRight back',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: between([h('div', { dir: 'rtl' }, toolbar())]),
          });
          await tabIn(mounted, keyboard);
          expect(
            await visits(mounted, keyboard, [
              'ArrowLeft',
              'ArrowLeft',
              'ArrowRight',
              'ArrowRight',
              'ArrowRight',
            ]),
          ).toEqual(['Italic', 'Underline', 'Italic', 'Bold', 'Underline']);
        },
        PHASE,
      );

      scenario(
        'Shift and Ctrl (Alt on Apple devices) with an arrow move as the plain arrow',
        async ({ mount, keyboard }) => {
          const mounted = await mount({ template: between([toolbar()]) });
          await tabIn(mounted, keyboard);
          await chord(keyboard, ['Shift'], 'ArrowRight');
          expect(focused(mounted)).toBe('Italic');
          await chord(keyboard, [isApple() ? 'Alt' : 'Control'], 'ArrowRight');
          expect(focused(mounted)).toBe('Underline');
          await chord(keyboard, ['Shift'], 'ArrowLeft');
          expect(focused(mounted)).toBe('Italic');
        },
        PHASE,
      );

      scenario(
        'an arrow with a modifier the page keeps moves nothing',
        async ({ mount, keyboard }) => {
          const mounted = await mount({ template: between([toolbar()]) });
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowRight');
          // Alt with Left goes back off Apple devices; Command with an arrow
          // moves to the line's end on a Mac.
          const modifier = isApple() ? 'Meta' : 'Alt';
          const keys = watchKeys(mounted);
          await chord(keyboard, [modifier], 'ArrowRight');
          keys.stop();
          expect(focused(mounted)).toBe('Italic');
          expect(keys.prevented.ArrowRight).toBe(false);
        },
        PHASE,
      );

      scenario(
        'Tab and Shift+Tab from a control inside leave from the toolbar’s ends, unprevented',
        async ({ mount, keyboard }) => {
          const mounted = await mount({ template: between([toolbar()]) });
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowRight');
          expect(focused(mounted)).toBe('Italic');
          const keys = watchKeys(mounted);
          await keyboard.tab();
          keys.stop();
          expect(focused(mounted)).toBe('After');
          expect(keys.prevented.Tab).toBe(false);

          await keyboard.tab({ isBackward: true });
          expect(focused(mounted)).toBe('Italic');
          await keyboard.tab({ isBackward: true });
          expect(focused(mounted)).toBe('Before');
        },
        PHASE,
      );

      scenario(
        'printable characters, Enter and Space are left to the control',
        async ({ mount, keyboard }) => {
          const mounted = await mount({ template: between([toolbar()]) });
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowRight');
          const keys = watchKeys(mounted);
          await keyboard.press('u');
          keys.stop();
          expect(keys.prevented).toEqual({ u: false });
          expect(focused(mounted)).toBe('Italic');
          await keyboard.press('Space');
          expect(control(mounted, 'Italic').getAttribute('aria-pressed')).toBe(
            'true',
          );
          await keyboard.press('Enter');
          expect(control(mounted, 'Italic').getAttribute('aria-pressed')).toBe(
            'false',
          );
          expect(focused(mounted)).toBe('Italic');
        },
        PHASE,
      );

      scenario(
        'a key the control prevented stays the control’s',
        async ({ mount, keyboard }) => {
          // A NumberField steps on Up and Down, which a vertical toolbar
          // would otherwise take.
          const mounted = await mount({
            template: between([
              toolbar([
                toggle('Bold'),
                nested(
                  'number-field',
                  { defaultValue: 4 },
                  h(
                    'div',
                    { part: 'root' },
                    h('label', { part: 'label' }, 'Size'),
                    h('input', { part: 'input', 'aria-label': 'Size' }),
                  ),
                ),
                toggle('Italic'),
              ]),
            ]),
            props: { orientation: 'vertical' },
          });
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowDown');
          const size = control(mounted, 'Size') as HTMLInputElement;
          expect(activeElement(mounted)).toBe(size);
          await keyboard.press('ArrowDown');
          expect(activeElement(mounted)).toBe(size);
          expect(size.value).toBe('3');
          await keyboard.press('ArrowUp');
          await keyboard.press('ArrowUp');
          expect(activeElement(mounted)).toBe(size);
          expect(size.value).toBe('5');
        },
        PHASE,
      );

      scenario(
        'keys bring the control into view in a toolbar that scrolls, without the browser’s own scroll',
        async ({ mount, keyboard }) => {
          const mounted = await mount({ template: SCROLLING() });
          const root = mounted.part();
          control(mounted, 'Tool 1').focus();
          const pageScroll = window.scrollY;
          await keyboard.press('End');
          const last = control(mounted, 'Tool 8');
          expect(activeElement(mounted)).toBe(last);
          expect(root.scrollLeft).toBeGreaterThan(0);
          expect(isInside(last, root)).toBe(true);
          await keyboard.press('Home');
          expect(root.scrollLeft).toBe(0);
          await keyboard.press('ArrowRight');
          await keyboard.press('ArrowRight');
          // The third is cut short by 10px: it scrolls just into view.
          const third = control(mounted, 'Tool 3');
          expect(activeElement(mounted)).toBe(third);
          expect(isInside(third, root)).toBe(true);
          expect(root.scrollLeft).toBeGreaterThan(0);
          expect(root.scrollLeft).toBeLessThanOrEqual(11);
          expect(window.scrollY).toBe(pageScroll);
        },
        PHASE,
      );
    });

    group('text fields', () => {
      /** A search field holding "abc" between Bold and Italic. */
      const searching = () =>
        between([
          toolbar([
            toggle('Bold'),
            h('input', { 'aria-label': 'Search', value: 'abc' }),
            toggle('Italic'),
          ]),
        ]);
      const searchOf = (mounted: MountedToolbar) =>
        control(mounted, 'Search') as HTMLInputElement;

      scenario(
        'ArrowRight and ArrowLeft leave a text field from the end they point at, and the same arrow again moves on',
        async ({ mount, keyboard }) => {
          const mounted = await mount({ template: searching() });
          const field = searchOf(mounted);
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowRight');
          expect(activeElement(mounted)).toBe(field);
          expect(caretOf(field)).toBe('3');
          await keyboard.press('ArrowRight');
          expect(focused(mounted)).toBe('Italic');
          await keyboard.press('ArrowLeft');
          expect(activeElement(mounted)).toBe(field);
          expect(caretOf(field)).toBe('0');
          await keyboard.press('ArrowLeft');
          expect(focused(mounted)).toBe('Bold');
        },
        PHASE,
      );

      scenario(
        'inside the text, the arrows, Home and End move the caret only',
        async ({ mount, keyboard }) => {
          const mounted = await mount({ template: searching() });
          const field = searchOf(mounted);
          field.focus();
          field.setSelectionRange(1, 1);
          const keys = watchKeys(mounted);
          await keyboard.press('ArrowRight');
          expect(activeElement(mounted)).toBe(field);
          expect(caretOf(field)).toBe('2');
          await keyboard.press('ArrowLeft');
          expect(caretOf(field)).toBe('1');
          await keyboard.press('Home');
          expect(activeElement(mounted)).toBe(field);
          expect(caretOf(field)).toBe('0');
          await keyboard.press('End');
          expect(activeElement(mounted)).toBe(field);
          expect(caretOf(field)).toBe('3');
          keys.stop();
          expect(keys.prevented).toEqual({
            ArrowRight: false,
            ArrowLeft: false,
            Home: false,
            End: false,
          });
          await keyboard.press('ArrowRight');
          expect(focused(mounted)).toBe('Italic');
        },
        PHASE,
      );

      scenario(
        'with text selected, the arrows stay in the field',
        async ({ mount, keyboard }) => {
          const mounted = await mount({ template: searching() });
          const field = searchOf(mounted);
          field.focus();
          field.select();
          await keyboard.press('ArrowLeft');
          expect(activeElement(mounted)).toBe(field);
          field.select();
          await keyboard.press('ArrowRight');
          expect(activeElement(mounted)).toBe(field);
        },
        PHASE,
      );

      scenario(
        'vertical: a textarea keeps ArrowDown and ArrowUp; a text input leaves them to the toolbar',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: between([
              toolbar([
                toggle('Bold'),
                h('textarea', { 'aria-label': 'Notes' }),
                h('input', { 'aria-label': 'Title' }),
                toggle('Italic'),
              ]),
            ]),
            props: { orientation: 'vertical' },
          });
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowDown');
          expect(focused(mounted)).toBe('Notes');
          const keys = watchKeys(mounted);
          await keyboard.press('ArrowDown');
          await keyboard.press('ArrowUp');
          keys.stop();
          expect(focused(mounted)).toBe('Notes');
          expect(keys.prevented).toEqual({ ArrowDown: false, ArrowUp: false });

          control(mounted, 'Title').focus();
          await keyboard.press('ArrowDown');
          expect(focused(mounted)).toBe('Italic');
          await keyboard.press('ArrowUp');
          expect(focused(mounted)).toBe('Title');
          await keyboard.press('ArrowUp');
          expect(focused(mounted)).toBe('Notes');
        },
        PHASE,
      );
    });

    group('which controls the arrows reach', () => {
      scenario(
        'a natively disabled control is skipped',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: between([
              toolbar([
                toggle('Bold'),
                plain('Strike', { disabled: '' }),
                toggle('Italic'),
              ]),
            ]),
          });
          await tabIn(mounted, keyboard);
          expect(
            await visits(mounted, keyboard, ['ArrowRight', 'ArrowLeft']),
          ).toEqual(['Italic', 'Bold']);
        },
        PHASE,
      );

      scenario(
        'a control disabled with aria-disabled stays in the arrow order',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: between([
              toolbar([
                toggle('Bold'),
                focusableDisabled('Cut'),
                toggle('Italic'),
              ]),
            ]),
          });
          expect(control(mounted, 'Cut').getAttribute('aria-disabled')).toBe(
            'true',
          );
          await tabIn(mounted, keyboard);
          expect(
            await visits(mounted, keyboard, [
              'ArrowRight',
              'ArrowRight',
              'ArrowLeft',
            ]),
          ).toEqual(['Cut', 'Italic', 'Cut']);
        },
        PHASE,
      );

      scenario(
        'the controls in groups, links and plain buttons are controls like the rest; separators are not',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: between([
              toolbar([
                toggle('Bold'),
                h('div', { role: 'separator', 'aria-orientation': 'vertical' }),
                h(
                  'div',
                  { role: 'group', 'aria-label': 'Alignment' },
                  plain('Left'),
                  plain('Center'),
                ),
                h('div', { role: 'separator', 'aria-orientation': 'vertical' }),
                h('a', { href: '#help' }, 'Help'),
              ]),
            ]),
          });
          await tabIn(mounted, keyboard);
          expect(
            await visits(mounted, keyboard, [
              'ArrowRight',
              'ArrowRight',
              'ArrowRight',
              'ArrowRight',
              'ArrowLeft',
            ]),
          ).toEqual(['Left', 'Center', 'Help', 'Bold', 'Help']);
        },
        PHASE,
      );

      scenario(
        'a composite inside counts once, at its own tab stop',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: between([
              toolbar([
                toggle('Bold'),
                h(
                  'div',
                  { role: 'radiogroup', 'aria-label': 'Size' },
                  plain('Small', {
                    role: 'radio',
                    'aria-checked': 'true',
                    tabindex: '0',
                  }),
                  plain('Large', {
                    role: 'radio',
                    'aria-checked': 'false',
                    tabindex: '-1',
                  }),
                ),
                toggle('Italic'),
              ]),
            ]),
          });
          await tabIn(mounted, keyboard);
          expect(
            await visits(mounted, keyboard, [
              'ArrowRight',
              'ArrowRight',
              'ArrowLeft',
              'ArrowLeft',
            ]),
          ).toEqual(['Small', 'Italic', 'Small', 'Bold']);
        },
        PHASE,
      );

      scenario(
        'an overlay in the toolbar’s markup: its controls are skipped, open or not, and its keys left alone',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: between([
              toolbar([
                toggle('Bold'),
                nested(
                  'popover',
                  { defaultOpen: true, isNonModal: true, isDismissable: false },
                  h('button', { part: 'trigger' }, 'More'),
                  h(
                    'div',
                    { part: 'root', 'aria-label': 'More formatting' },
                    plain('Strikethrough'),
                    plain('Code'),
                  ),
                ),
                toggle('Italic'),
              ]),
            ]),
          });
          const code = control(mounted, 'Code');
          await expect.poll(() => code.checkVisibility()).toBe(true);
          control(mounted, 'Bold').focus();
          expect(
            await visits(mounted, keyboard, [
              'ArrowRight',
              'ArrowRight',
              'ArrowLeft',
            ]),
          ).toEqual(['More', 'Italic', 'More']);
          expect(code.checkVisibility()).toBe(true);

          code.focus();
          const keys = watchKeys(mounted);
          await keyboard.press('ArrowLeft');
          await keyboard.press('Home');
          keys.stop();
          expect(focused(mounted)).toBe('Code');
          expect(keys.prevented).toEqual({ ArrowLeft: false, Home: false });
        },
        PHASE,
      );
    });

    group('focus', () => {
      scenario(
        'Tab back in returns to the control focused last, from either side',
        async ({ mount, keyboard }) => {
          const mounted = await mount({ template: between([toolbar()]) });
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowRight');
          await keyboard.tab();
          expect(focused(mounted)).toBe('After');
          await keyboard.tab({ isBackward: true });
          expect(focused(mounted)).toBe('Italic');
          await keyboard.tab({ isBackward: true });
          expect(focused(mounted)).toBe('Before');
          await keyboard.tab();
          expect(focused(mounted)).toBe('Italic');
        },
        PHASE,
      );

      scenario(
        'focus the keyboard brings in passes over a first control disabled with aria-disabled',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: between([
              toolbar([
                focusableDisabled('Cut'),
                button('Copy'),
                button('Paste'),
              ]),
            ]),
          });
          await tabIn(mounted, keyboard);
          expect(focused(mounted)).toBe('Copy');
          await keyboard.press('ArrowLeft');
          expect(focused(mounted)).toBe('Cut');
        },
        PHASE,
      );

      scenario(
        'Shift+Tab in also passes over a first control disabled with aria-disabled',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: between([
              toolbar([
                focusableDisabled('Cut'),
                button('Copy'),
                button('Paste'),
              ]),
            ]),
          });
          await tabBackIn(mounted, keyboard);
          expect(focused(mounted)).toBe('Copy');
        },
        PHASE,
      );

      scenario(
        'with every control disabled with aria-disabled, focus enters at the first',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: between([
              toolbar([focusableDisabled('Cut'), focusableDisabled('Copy')]),
            ]),
          });
          await tabIn(mounted, keyboard);
          expect(focused(mounted)).toBe('Cut');
          await keyboard.tab();
          await tabBackIn(mounted, keyboard);
          expect(focused(mounted)).toBe('Cut');
        },
        PHASE,
      );

      scenario(
        'a control focused last that can no longer take focus gives way to the first enabled control',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: between([
              toolbar([toggle('Bold'), plain('Strike'), toggle('Italic')]),
            ]),
          });
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowRight');
          expect(focused(mounted)).toBe('Strike');
          await keyboard.tab();
          expect(focused(mounted)).toBe('After');
          (control(mounted, 'Strike') as HTMLButtonElement).disabled = true;
          await keyboard.tab({ isBackward: true });
          expect(focused(mounted)).toBe('Bold');
        },
        PHASE,
      );

      scenario(
        'focus from a pointer stays where it landed, and becomes the control focused last',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({ template: between([toolbar()]) });
          await tabIn(mounted, keyboard);
          await keyboard.tab();
          expect(focused(mounted)).toBe('After');
          await pointer.click(control(mounted, 'Underline'));
          expect(focused(mounted)).toBe('Underline');
          await pointer.click(control(mounted, 'After'));
          expect(focused(mounted)).toBe('After');
          await tabIn(mounted, keyboard);
          expect(focused(mounted)).toBe('Underline');
        },
        PHASE,
      );

      scenario(
        'focus from a script stays where it landed, after keys too',
        async ({ mount, keyboard }) => {
          const mounted = await mount({ template: between([toolbar()]) });
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowRight');
          await keyboard.tab();
          expect(focused(mounted)).toBe('After');
          control(mounted, 'Underline').focus();
          expect(focused(mounted)).toBe('Underline');
          control(mounted, 'After').focus();
          await keyboard.tab({ isBackward: true });
          expect(focused(mounted)).toBe('Underline');
        },
        PHASE,
      );

      scenario(
        'when the focused control leaves the page, focus moves to the next control',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: between([
              toolbar([
                toggle('Bold'),
                plain('Strike'),
                plain('Code'),
                toggle('Italic'),
              ]),
            ]),
          });
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowRight');
          expect(focused(mounted)).toBe('Strike');
          control(mounted, 'Strike').remove();
          await expect.poll(() => focused(mounted)).toBe('Code');
          await keyboard.press('ArrowRight');
          expect(focused(mounted)).toBe('Italic');
        },
        PHASE,
      );

      scenario(
        'when the last control leaves the page with focus, focus moves to the one before',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: between([
              toolbar([toggle('Bold'), plain('Strike'), plain('Code')]),
            ]),
          });
          await tabIn(mounted, keyboard);
          await keyboard.press('End');
          expect(focused(mounted)).toBe('Code');
          control(mounted, 'Code').remove();
          await expect.poll(() => focused(mounted)).toBe('Strike');
        },
        PHASE,
      );

      scenario(
        'when the focused control stops taking focus, focus moves to the next control',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: between([
              toolbar([
                toggle('Bold'),
                plain('Strike'),
                plain('Code'),
                toggle('Italic'),
              ]),
            ]),
          });
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowRight');
          expect(focused(mounted)).toBe('Strike');
          (control(mounted, 'Strike') as HTMLButtonElement).disabled = true;
          await expect.poll(() => focused(mounted)).toBe('Code');
        },
        PHASE,
      );

      scenario(
        'focus() moves focus to the control focused last, else the first enabled control',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: between([
              toolbar([
                focusableDisabled('Cut'),
                button('Copy'),
                button('Paste'),
              ]),
            ]),
          });
          control(mounted, 'Before').focus();
          await mounted.call('focus');
          expect(focused(mounted)).toBe('Copy');
          await keyboard.press('ArrowRight');
          expect(focused(mounted)).toBe('Paste');
          control(mounted, 'After').focus();
          await mounted.call('focus');
          expect(focused(mounted)).toBe('Paste');
        },
        PHASE,
      );
    });

    group('a toolbar inside another', () => {
      /** Bold, Italic, the Alignment toolbar, then Link. */
      const editor = (inner: Readonly<Record<string, unknown>> = {}) =>
          between([
            toolbar([
              toggle('Bold'),
              toggle('Italic'),
              alignment(inner),
              toggle('Link'),
            ]),
          ]),
        expectRoles = (mounted: MountedToolbar) => {
          const [outer, inner] = roots(mounted);
          expect(outer!.getAttribute('role')).toBe('toolbar');
          expect(inner!.getAttribute('role')).toBe('group');
          expect(inner!.getAttribute('aria-label')).toBe('Alignment');
          expect(inner!.hasAttribute('tabindex')).toBe(false);
          return inner!;
        };

      scenario(
        'is a group, with its orientation, named by the consumer',
        async ({ mount }) => {
          const mounted = await mount({ template: editor() });
          const inner = expectRoles(mounted);
          expect(inner.getAttribute('aria-orientation')).toBe('horizontal');
          expect(inner.getAttribute('data-orientation')).toBe('horizontal');
          expect(mounted.state().isNested).toBe(false);
        },
        PHASE,
      );

      scenario(
        'leaves its keys to the outer toolbar, whose arrows, Home and End reach every control',
        async ({ mount, keyboard }) => {
          const mounted = await mount({ template: editor() });
          await tabIn(mounted, keyboard);
          expect(
            await visits(mounted, keyboard, [
              'ArrowRight',
              'ArrowRight',
              'ArrowRight',
              'ArrowRight',
              'ArrowRight',
              'ArrowRight',
              'ArrowLeft',
              'End',
              'Home',
            ]),
          ).toEqual([
            'Italic',
            'Left',
            'Center',
            'Right',
            'Link',
            'Bold',
            'Link',
            'Link',
            'Bold',
          ]);
        },
        PHASE,
      );

      scenario(
        'a vertical toolbar inside a horizontal one says so, and the outer orientation moves through it',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: editor({ orientation: 'vertical' }),
          });
          const inner = expectRoles(mounted);
          expect(inner.getAttribute('aria-orientation')).toBe('vertical');
          expect(inner.getAttribute('data-orientation')).toBe('vertical');
          await tabIn(mounted, keyboard);
          expect(
            await visits(mounted, keyboard, [
              'ArrowRight',
              'ArrowRight',
              'ArrowDown',
              'ArrowRight',
            ]),
          ).toEqual(['Italic', 'Left', 'Left', 'Center']);
        },
        PHASE,
      );

      scenario(
        'Tab from inside it leaves the outer toolbar, and comes back to it',
        async ({ mount, keyboard }) => {
          const mounted = await mount({ template: editor() });
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowRight');
          await keyboard.press('ArrowRight');
          await keyboard.press('ArrowRight');
          expect(focused(mounted)).toBe('Center');
          await keyboard.tab();
          expect(focused(mounted)).toBe('After');
          await keyboard.tab({ isBackward: true });
          expect(focused(mounted)).toBe('Center');
          await keyboard.tab({ isBackward: true });
          expect(focused(mounted)).toBe('Before');
        },
        PHASE,
      );
    });

    group('state', () => {
      scenario(
        'public state: the orientation in effect, and whether it is nested',
        async ({ mount }) => {
          const mounted = await mount({ template: toolbar() });
          expect(mounted.state()).toMatchObject({
            orientation: 'horizontal',
            isNested: false,
          });
          await mounted.setProps({ orientation: 'vertical' });
          expect(mounted.state().orientation).toBe('vertical');
        },
        PHASE,
      );

      scenario(
        'focus, keys, presses and focus() never re-render the owner',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({ template: between([toolbar()]) });
          const renders = mounted.renderCount();
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowRight');
          await keyboard.press('End');
          await keyboard.press('Home');
          await keyboard.tab();
          await keyboard.tab({ isBackward: true });
          await pointer.click(control(mounted, 'Italic'));
          control(mounted, 'After').focus();
          await mounted.call('focus');
          expect(focused(mounted)).toBe('Italic');
          expect(mounted.renderCount()).toBe(renders);
        },
        PHASE,
      );
    });

    group('agent bridge', () => {
      /** The page's toolbars an agent sees under `label`. */
      const listed = (label: string) =>
        createAgent()
          .snapshot()
          .filter(
            (entry) =>
              entry.component === 'toolbar' &&
              entry.label === label &&
              !entry.offPage,
          );

      scenario(
        'lists the toolbar with its buttons and press, and each button on its own',
        async ({ mount }) => {
          await mount({ template: toolbar() });
          const [entry, ...others] = listed('Text formatting');
          expect(others).toEqual([]);
          expect(entry).toMatchObject({
            component: 'toolbar',
            label: 'Text formatting',
            buttons: ['Bold', 'Italic', 'Underline'],
            actions: ['press'],
          });
          expect(entry!.ref).toMatch(/^c\d+$/);
          const italic = createAgent()
            .snapshot()
            .filter((each) => each.label === 'Italic' && !each.offPage);
          expect(italic).toHaveLength(1);
          expect(italic[0]!.component).toBe('toggle');
        },
        PHASE,
      );

      scenario(
        'press clicks a button by its text, rendering nothing',
        async ({ mount }) => {
          const mounted = await mount({ template: toolbar() });
          const renders = mounted.renderCount();
          const result = await createAgent().act({
            steps: [
              { ref: 'Text formatting', action: 'press', args: ['Italic'] },
            ],
          });
          expect(result.error).toBeUndefined();
          expect(result.ok).toBe(true);
          expect(control(mounted, 'Italic').getAttribute('aria-pressed')).toBe(
            'true',
          );
          expect(control(mounted, 'Bold').getAttribute('aria-pressed')).toBe(
            'false',
          );
          expect(mounted.renderCount()).toBe(renders);
        },
        PHASE,
      );

      scenario(
        'a toolbar inside another is listed as a toolbar too, with its buttons',
        async ({ mount }) => {
          await mount({
            template: toolbar([toggle('Bold'), alignment(), toggle('Link')]),
          });
          expect(listed('Text formatting')[0]).toMatchObject({
            buttons: ['Bold', 'Left', 'Center', 'Right', 'Link'],
          });
          expect(listed('Alignment')).toHaveLength(1);
          expect(listed('Alignment')[0]).toMatchObject({
            component: 'toolbar',
            buttons: ['Left', 'Center', 'Right'],
            actions: ['press'],
          });
        },
        PHASE,
      );
    });

    group('spoken output', () => {
      scenario(
        'reads the toolbar with its name and orientation',
        async ({ mount, spoken }) => {
          await mount({ template: toolbar() });
          expect(await spoken()).toContain(
            'toolbar, Text formatting, orientated horizontally',
          );
        },
        PHASE,
      );

      scenario(
        'reads a vertical toolbar',
        async ({ mount, spoken }) => {
          await mount({
            template: toolbar(),
            props: { orientation: 'vertical' },
          });
          expect(await spoken()).toContain(
            'toolbar, Text formatting, orientated vertically',
          );
        },
        PHASE,
      );

      scenario(
        'reads its toggle buttons with their state',
        async ({ mount, spoken }) => {
          await mount({
            template: toolbar([
              toggle('Bold', { defaultSelected: true }),
              toggle('Italic'),
            ]),
          });
          const phrases = await spoken();
          expect(phrases).toContain('button, Bold, pressed');
          expect(phrases).toContain('button, Italic, not pressed');
        },
        PHASE,
      );

      scenario(
        'reads a disabled Button that stays focusable as disabled',
        async ({ mount, spoken }) => {
          await mount({
            template: toolbar([focusableDisabled('Cut'), button('Copy')]),
          });
          expect(await spoken()).toContain('button, Cut, disabled');
        },
        PHASE,
      );

      scenario(
        'reads a toolbar inside another as a group with its name',
        async ({ mount, spoken }) => {
          await mount({
            template: toolbar([toggle('Bold'), alignment(), toggle('Link')]),
          });
          const phrases = await spoken();
          expect(
            phrases.some((phrase) => phrase.startsWith('group, Alignment')),
          ).toBe(true);
          expect(
            phrases.filter((phrase) => phrase.startsWith('toolbar, ')),
          ).toEqual(['toolbar, Text formatting, orientated horizontally']);
        },
        PHASE,
      );
    });

    group('real screen readers', () => {
      scenario(
        'Tab reads the toolbar and its first control, an arrow the next, and Space presses it',
        async ({ mount, screenReader }) => {
          const heard = {
            voiceover: {
              entered: /Bold toggle button/,
              next: /Italic toggle button/,
              pressed: /selected Italic toggle button/,
            },
            nvda: {
              entered:
                /Text formatting, tool bar\. Bold, toggle button, not pressed/,
              next: /Italic, toggle button, not pressed/,
              pressed: /^pressed$/,
            },
          }[screenReader.name];
          const mounted = await mount({ template: between([toolbar()]) });
          await screenReader.startFrom(
            mounted.container.querySelector<HTMLElement>(
              '[aria-label="Before"]',
            )!,
          );
          await screenReader.press('Tab');
          expect.soft(await screenReader.spoken()).toMatch(heard.entered);
          await screenReader.press('ArrowRight');
          expect.soft(await screenReader.spoken()).toMatch(heard.next);
          await screenReader.press('Space');
          expect.soft(await screenReader.spoken()).toMatch(heard.pressed);
        },
        { ...PHASE, needs: ['screenReader'] },
      );
    });
  },
);
