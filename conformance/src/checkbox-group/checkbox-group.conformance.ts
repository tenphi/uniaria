/**
 * CheckboxGroup conformance, from the spec approved by @tenphi on 2026-10-15
 * (`packages/core/src/components/checkbox-group/spec.md`): Field composed on
 * a `role="group"` root, the `string[]` value its checkboxes read and change
 * through their owner link, the group's modes, required and invalid states
 * on every checkbox, form reset, focus within, public state, render counts
 * and spoken output, and the `name` and focus-visible the gate 3 API review
 * added (@tenphi, 2026-10-16). The checkboxes are nested Checkbox
 * components; their own behavior is Checkbox's suite. Everything here is
 * phase 3, except the parent checkbox (phase 24; owner, 2026-12-08, #362),
 * whose state and press come from the group's other checkboxes.
 */

import { defineConformance, h, nested, partSelector } from '@uniaria/testing';
import type {
  Mounted,
  TemplateComponent,
  TemplateElement,
} from '@uniaria/testing';
import { expect } from 'vitest';

import type { CheckboxGroupProps, CheckboxGroupState } from './types';

type MountedGroup = Mounted<CheckboxGroupProps, CheckboxGroupState>;

const PHASE = { phase: 3 } as const;
const PARENT = { phase: 24 } as const;

const PARTS = ['root', 'label', 'description', 'error'];

const STATE_ATTRIBUTES = [
  'data-disabled',
  'data-readonly',
  'data-invalid',
  'data-required',
  'data-focus-within',
  'data-focus-visible',
];

const EVENTS = ['valueChange', 'focusChange'];

/** A checkbox in the group: a `label` root around its input and label. */
function option(
  value: string,
  label: string,
  props: Readonly<Record<string, unknown>> = {},
  input: Readonly<Record<string, string>> = {},
): TemplateComponent {
  return nested(
    'checkbox',
    { value, labelElementType: 'span', ...props },
    h(
      'label',
      { part: 'root' },
      h('input', { part: 'input', type: 'checkbox', name: 'notify', ...input }),
      h('span', { part: 'label' }, label),
    ),
  );
}

/** The group's parent checkbox "Select all", with no name of its own. */
function parent(
  props: Readonly<Record<string, unknown>> = {},
): TemplateComponent {
  return nested(
    'checkbox',
    { isParent: true, labelElementType: 'span', ...props },
    h(
      'label',
      { part: 'root' },
      h('input', { part: 'input', type: 'checkbox' }),
      h('span', { part: 'label' }, 'Select all'),
    ),
  );
}

/** Email and SMS after a parent checkbox, or the options given. */
function withParent(
  options: readonly TemplateComponent[] = [
    option('email', 'Email'),
    option('sms', 'SMS'),
  ],
): TemplateElement[] {
  return notify({ options: [parent(), ...options], hasDescription: false });
}

/** The parent's input and root, the first checkbox in each template. */
function parentParts(mounted: MountedGroup): {
  input: HTMLInputElement;
  root: HTMLElement;
} {
  return {
    input: inputs(mounted)[0]!,
    root: boxParts(mounted, 'root')[0]!,
  };
}

/** The parent's shown state, from its input and its root's attributes. */
function parentState(mounted: MountedGroup): string {
  const { input, root } = parentParts(mounted);
  const shown = input.indeterminate
    ? 'mixed'
    : input.checked
      ? 'checked'
      : 'unchecked';
  const marked = root.hasAttribute('data-indeterminate')
    ? 'mixed'
    : root.hasAttribute('data-selected')
      ? 'checked'
      : 'unchecked';
  return shown === marked ? shown : `${shown}, marked ${marked}`;
}

interface NotifyOptions {
  readonly options?: readonly TemplateComponent[];
  readonly hasDescription?: boolean;
}

/**
 * A group "Notifications" with Email and SMS, then the description and
 * the error, all inside the group's root (its outermost element).
 */
function notify({
  options = [option('email', 'Email'), option('sms', 'SMS')],
  hasDescription = true,
}: NotifyOptions = {}): TemplateElement[] {
  return [
    h(
      'div',
      { part: 'root' },
      h('span', { part: 'label' }, 'Notifications'),
      ...options,
      ...(hasDescription
        ? [h('p', { part: 'description' }, 'Pick at least one')]
        : []),
      h('p', { part: 'error' }, 'Select one'),
    ),
  ];
}

/** A nested checkbox part, in document order. */
function boxParts(mounted: MountedGroup, part: string): HTMLElement[] {
  return Array.from(
    mounted.container.querySelectorAll<HTMLElement>(
      partSelector('checkbox', part),
    ),
  );
}

/** The checkboxes' inputs, in document order. */
function inputs(mounted: MountedGroup): HTMLInputElement[] {
  return boxParts(mounted, 'input') as HTMLInputElement[];
}

/** Each checkbox's `checked`, in document order. */
function checked(mounted: MountedGroup): boolean[] {
  return inputs(mounted).map((input) => input.checked);
}

/** The `valueChange` details so far, in order. */
function changes(mounted: MountedGroup): unknown[] {
  return mounted.events
    .filter((event) => event.name === 'valueChange')
    .map((event) => event.detail);
}

/** The `focusChange` details so far, in order. */
function focusChanges(mounted: MountedGroup): unknown[] {
  return mounted.events
    .filter((event) => event.name === 'focusChange')
    .map((event) => event.detail);
}

/** A state attribute is on every part of the group, or on none. */
function expectOnEveryPart(
  mounted: MountedGroup,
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

/** A form with the group and a reset button. */
function inForm(nodes: TemplateElement[]): TemplateElement {
  return h('form', null, ...nodes, h('button', { type: 'reset' }, 'Reset'));
}

async function reset(
  mounted: MountedGroup,
  pointer: { click(target: Element): Promise<void> },
): Promise<void> {
  await pointer.click(
    mounted.container.querySelector<HTMLElement>('button[type="reset"]')!,
  );
}

export const checkboxGroupConformance = defineConformance<
  CheckboxGroupProps,
  CheckboxGroupState
>('checkbox-group', ({ scenario, group }) => {
  group('anatomy', () => {
    scenario(
      'composes Field on a group, with nothing set while idle',
      async ({ mount }) => {
        const mounted = await mount({ template: notify() });
        const root = mounted.part('root');
        const label = mounted.part('label');
        expect(root.getAttribute('role')).toBe('group');
        expect(root.getAttribute('aria-labelledby')).toBe(label.id);
        expect(root.getAttribute('aria-describedby')).toBe(
          mounted.part('description').id,
        );
        // A group can't be labelled natively.
        expect(label.hasAttribute('for')).toBe(false);
        expect(mounted.part('error').hidden).toBe(true);
        for (const name of ['aria-disabled', 'aria-invalid', 'aria-required']) {
          expect(root.hasAttribute(name), name).toBe(false);
        }
        for (const attribute of STATE_ATTRIBUTES) {
          expectOnEveryPart(mounted, attribute, false);
        }
        expect(checked(mounted)).toEqual([false, false]);
        expect(inputs(mounted).map((input) => input.value)).toEqual([
          'email',
          'sms',
        ]);
      },
      PHASE,
    );

    scenario(
      "the name prop is every checkbox's name; without it, each keeps its own",
      async ({ mount }) => {
        const named = await mount({
          template: notify(),
          props: { name: 'channels' },
        });
        expect(inputs(named).map((input) => input.name)).toEqual([
          'channels',
          'channels',
        ]);

        const unnamed = await mount({ template: notify() });
        expect(inputs(unnamed).map((input) => input.name)).toEqual([
          'notify',
          'notify',
        ]);
      },
      PHASE,
    );

    scenario(
      'a fieldset root with a legend label works the same way',
      async ({ mount }) => {
        const mounted = await mount({
          template: h(
            'fieldset',
            { part: 'root' },
            h('legend', { part: 'label' }, 'Notifications'),
            option('email', 'Email'),
          ),
          props: { labelElementType: 'legend' },
        });
        const root = mounted.part('root');
        expect(root.getAttribute('role')).toBe('group');
        expect(root.getAttribute('aria-labelledby')).toBe(
          mounted.part('label').id,
        );
        expect(mounted.part('label').hasAttribute('for')).toBe(false);
      },
      PHASE,
    );
  });

  group('value', () => {
    scenario(
      'a click on a checkbox adds its value last, and another removes it',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: notify(), events: EVENTS });
        const [email, sms] = inputs(mounted);

        await pointer.click(sms!);
        await pointer.click(email!);
        expect(mounted.state().value).toEqual(['sms', 'email']);
        expect(checked(mounted)).toEqual([true, true]);

        await pointer.click(sms!);
        expect(mounted.state().value).toEqual(['email']);
        expect(checked(mounted)).toEqual([true, false]);
        expect(changes(mounted)).toEqual([
          ['sms'],
          ['sms', 'email'],
          ['email'],
        ]);
      },
      PHASE,
    );

    scenario(
      'defaultValue checks its checkboxes without reporting a change',
      async ({ mount }) => {
        const mounted = await mount({
          template: notify(),
          props: { defaultValue: ['sms'] },
          events: EVENTS,
        });
        expect(checked(mounted)).toEqual([false, true]);
        expect(mounted.state().value).toEqual(['sms']);
        expect(
          boxParts(mounted, 'root')[1]!.hasAttribute('data-selected'),
        ).toBe(true);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a controlled value follows props without reporting a change',
      async ({ mount }) => {
        const mounted = await mount({
          template: notify(),
          props: { value: ['email'] },
          events: EVENTS,
        });
        expect(checked(mounted)).toEqual([true, false]);

        await mounted.setProps({ value: ['sms', 'email'] });
        expect(checked(mounted)).toEqual([true, true]);
        expect(mounted.state().value).toEqual(['sms', 'email']);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'controlled: a click reports the request, and the checkbox shows the value until the consumer accepts',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: notify(),
          props: { value: [] },
          events: EVENTS,
        });
        const [email] = inputs(mounted);

        await pointer.click(email!);
        expect(changes(mounted)).toEqual([['email']]);
        expect(email!.checked).toBe(false);
        expect(mounted.state().value).toEqual([]);

        await mounted.setProps({ value: ['email'] });
        expect(email!.checked).toBe(true);
      },
      PHASE,
    );

    scenario(
      'a value with no checkbox stays in the value',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: notify(),
          props: { defaultValue: ['fax'] },
          events: EVENTS,
        });
        expect(checked(mounted)).toEqual([false, false]);
        await pointer.click(inputs(mounted)[0]!);
        expect(changes(mounted)).toEqual([['fax', 'email']]);
      },
      PHASE,
    );
  });

  group('checkboxes in the group', () => {
    scenario(
      'isDisabled disables every checkbox natively and marks the group',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: notify(),
          props: { isDisabled: true, isInvalid: true },
          events: EVENTS,
        });
        expect(mounted.part('root').getAttribute('aria-disabled')).toBe('true');
        expectOnEveryPart(mounted, 'data-disabled', true);
        expect(mounted.part('error').hidden).toBe(true);
        expect(inputs(mounted).map((input) => input.disabled)).toEqual([
          true,
          true,
        ]);

        await pointer.click(boxParts(mounted, 'label')[0]!);
        expect(checked(mounted)).toEqual([false, false]);
        expect(changes(mounted)).toEqual([]);

        await mounted.setProps({ isDisabled: false });
        expect(mounted.part('root').hasAttribute('aria-disabled')).toBe(false);
        expect(inputs(mounted).map((input) => input.disabled)).toEqual([
          false,
          false,
        ]);
      },
      PHASE,
    );

    scenario(
      "a checkbox's own isDisabled still applies in the group",
      async ({ mount }) => {
        const mounted = await mount({
          template: notify({
            options: [
              option('email', 'Email', { isDisabled: true }),
              option('sms', 'SMS'),
            ],
          }),
        });
        expect(inputs(mounted).map((input) => input.disabled)).toEqual([
          true,
          false,
        ]);
      },
      PHASE,
    );

    scenario(
      'isReadOnly makes every checkbox read-only',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: notify(),
          props: { isReadOnly: true, defaultValue: ['sms'] },
          events: EVENTS,
        });
        expectOnEveryPart(mounted, 'data-readonly', true);
        expect(
          inputs(mounted).map((input) => input.getAttribute('aria-readonly')),
        ).toEqual(['true', 'true']);

        for (const input of inputs(mounted)) await pointer.click(input);
        expect(checked(mounted)).toEqual([false, true]);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'isRequired marks every checkbox required while nothing is selected',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: notify(),
          props: { isRequired: true },
        });
        const required = () =>
          inputs(mounted).map((input) => input.getAttribute('aria-required'));
        expect(required()).toEqual(['true', 'true']);
        expect(mounted.part('root').hasAttribute('aria-required')).toBe(false);
        expectOnEveryPart(mounted, 'data-required', true);

        await pointer.click(inputs(mounted)[1]!);
        expect(required()).toEqual([null, null]);

        await pointer.click(inputs(mounted)[1]!);
        expect(required()).toEqual(['true', 'true']);
      },
      PHASE,
    );

    scenario(
      "isInvalid marks every checkbox and links the group's error to each",
      async ({ mount }) => {
        const mounted = await mount({
          template: notify(),
          props: { isInvalid: true },
        });
        const error = mounted.part('error');
        const description = mounted.part('description');
        expect(error.hidden).toBe(false);
        expectOnEveryPart(mounted, 'data-invalid', true);
        expect(mounted.part('root').hasAttribute('aria-invalid')).toBe(false);
        for (const input of inputs(mounted)) {
          expect(input.getAttribute('aria-invalid')).toBe('true');
          const ids = input.getAttribute('aria-describedby')?.split(' ');
          expect(ids).toContain(error.id);
          // The description is the group's: read on entering it.
          expect(ids).not.toContain(description.id);
        }

        await mounted.setProps({ isInvalid: false });
        for (const input of inputs(mounted)) {
          expect(input.hasAttribute('aria-invalid')).toBe(false);
          expect(input.hasAttribute('aria-describedby')).toBe(false);
        }
      },
      PHASE,
    );

    scenario(
      'announces a new group error once',
      async ({ mount, listen }) => {
        const mounted = await mount({ template: notify() });
        const heard = await listen();
        await mounted.setProps({ isInvalid: true });
        expect(await heard()).toEqual(['assertive: Select one']);
      },
      PHASE,
    );
  });

  group('form reset', () => {
    scenario(
      'returns an uncontrolled group to its default',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: inForm(notify()),
          props: { defaultValue: ['sms'] },
          events: EVENTS,
        });
        const [email, sms] = inputs(mounted);
        await pointer.click(email!);
        await pointer.click(sms!);
        expect(checked(mounted)).toEqual([true, false]);

        await reset(mounted, pointer);
        await expect.poll(() => checked(mounted)).toEqual([false, true]);
        expect(mounted.state().value).toEqual(['sms']);
        expect(changes(mounted).at(-1)).toEqual(['sms']);
      },
      PHASE,
    );

    scenario(
      'follows a default set after mount, with or without a change',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: inForm(notify()),
          events: EVENTS,
        });
        await mounted.setProps({ defaultValue: ['sms'] });
        expect(checked(mounted)).toEqual([false, true]);

        // Unchanged: the default stays, and nothing is reported.
        await reset(mounted, pointer);
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(checked(mounted)).toEqual([false, true]);
        expect(mounted.state().value).toEqual(['sms']);
        expect(changes(mounted)).toEqual([]);

        // Changed, then a new default: the reset goes back to it.
        await pointer.click(inputs(mounted)[0]!);
        await mounted.setProps({ defaultValue: ['email'] });
        expect(checked(mounted)).toEqual([true, true]);
        await reset(mounted, pointer);
        await expect.poll(() => checked(mounted)).toEqual([true, false]);
        expect(mounted.state().value).toEqual(['email']);
        expect(changes(mounted)).toEqual([['sms', 'email'], ['email']]);
      },
      PHASE,
    );

    scenario(
      'asks a controlled group for the value it mounted with',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: inForm(notify()),
          props: { value: ['sms'] },
          events: EVENTS,
        });
        await mounted.setProps({ value: ['email'] });
        mounted.clearEvents();

        await reset(mounted, pointer);
        expect(changes(mounted)).toEqual([['sms']]);
        // Still the controlled value until the consumer accepts.
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(checked(mounted)).toEqual([true, false]);

        await mounted.setProps({ value: ['sms'] });
        expect(checked(mounted)).toEqual([false, true]);
      },
      PHASE,
    );

    scenario(
      'a reset the page cancels changes nothing',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: inForm(notify()),
          events: EVENTS,
        });
        mounted.container.addEventListener(
          'reset',
          (event) => event.preventDefault(),
          { capture: true },
        );
        await pointer.click(inputs(mounted)[0]!);
        mounted.clearEvents();

        await reset(mounted, pointer);
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(checked(mounted)).toEqual([true, false]);
        expect(mounted.state().value).toEqual(['email']);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('focus', () => {
    scenario(
      'focus within marks every part, visible after keyboard, and focusChange reports entering and leaving',
      async ({ mount, keyboard, pointer }) => {
        // tabindex: WebKit tabs to a checkbox only with one, as macOS.
        const tabbable = { tabindex: '0' };
        const mounted = await mount({
          template: [
            h('button', { type: 'button' }, 'Before'),
            ...notify({
              options: [
                option('email', 'Email', {}, tabbable),
                option('sms', 'SMS', {}, tabbable),
              ],
            }),
          ],
          events: EVENTS,
        });
        mounted.container.querySelector('button')!.focus();

        await keyboard.tab();
        expect(document.activeElement).toBe(inputs(mounted)[0]);
        expectOnEveryPart(mounted, 'data-focus-within', true);
        expectOnEveryPart(mounted, 'data-focus-visible', true);
        expect(mounted.state()).toMatchObject({
          isFocusWithin: true,
          isFocusVisible: true,
        });

        await keyboard.tab();
        expect(document.activeElement).toBe(inputs(mounted)[1]);
        expect(focusChanges(mounted)).toEqual([true]);

        inputs(mounted)[1]!.blur();
        expectOnEveryPart(mounted, 'data-focus-within', false);
        expectOnEveryPart(mounted, 'data-focus-visible', false);
        expect(focusChanges(mounted)).toEqual([true, false]);

        // After a pointer press, focus within isn't visible.
        await pointer.click(inputs(mounted)[0]!);
        inputs(mounted)[0]!.focus();
        expectOnEveryPart(mounted, 'data-focus-within', true);
        expectOnEveryPart(mounted, 'data-focus-visible', false);
        expect(mounted.state().isFocusVisible).toBe(false);
      },
      PHASE,
    );
  });

  group('state and renders', () => {
    scenario(
      'public state reports the value and the props',
      async ({ mount }) => {
        const mounted = await mount({
          template: notify(),
          props: { defaultValue: ['sms'] },
        });
        expect(mounted.state()).toEqual({
          value: ['sms'],
          isDisabled: false,
          isReadOnly: false,
          isRequired: false,
          isInvalid: false,
          isErrorShown: false,
          isFocusWithin: false,
          isFocusVisible: false,
        });
      },
      PHASE,
    );

    scenario(
      'toggling checkboxes and moving focus never re-render the owner',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: notify(), events: EVENTS });
        const renders = mounted.renderCount();
        const [email, sms] = inputs(mounted);

        await pointer.click(email!);
        await pointer.click(sms!);
        email!.focus();
        email!.blur();

        expect(changes(mounted)).toEqual([['email'], ['email', 'sms']]);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads the group with its name and description',
      async ({ mount, spoken }) => {
        await mount({ template: notify() });
        const phrases = await spoken();
        expect(phrases).toContain('group, Notifications, Pick at least one');
        expect(phrases).toContain('checkbox, Email, not checked');
        expect(phrases).toContain(
          'end of group, Notifications, Pick at least one',
        );
      },
      PHASE,
    );

    scenario(
      'reads a disabled group',
      async ({ mount, spoken }) => {
        await mount({
          template: notify({ hasDescription: false }),
          props: { isDisabled: true },
        });
        expect(await spoken()).toContain('group, Notifications, disabled');
      },
      PHASE,
    );

    scenario(
      'reads required on each checkbox of an empty required group',
      async ({ mount, spoken }) => {
        await mount({
          template: notify({ hasDescription: false }),
          props: { isRequired: true },
        });
        expect(await spoken()).toContain(
          'checkbox, Email, not checked, required',
        );
      },
      PHASE,
    );

    scenario(
      "reads the group's error on an invalid checkbox",
      async ({ mount, spoken }) => {
        await mount({
          template: notify({ hasDescription: false }),
          props: { isInvalid: true },
        });
        expect(await spoken()).toContain(
          'checkbox, Email, Select one, not checked, invalid',
        );
      },
      PHASE,
    );
  });

  group('a parent checkbox', () => {
    scenario(
      'shows unchecked, mixed or checked from the other checkboxes',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: withParent(), events: EVENTS });
        const [, email, sms] = inputs(mounted);
        expect(parentState(mounted)).toBe('unchecked');

        await pointer.click(email!);
        expect(parentState(mounted)).toBe('mixed');
        await pointer.click(sms!);
        expect(parentState(mounted)).toBe('checked');
        await pointer.click(email!);
        expect(parentState(mounted)).toBe('mixed');
        expect(mounted.state().value).toEqual(['sms']);
      },
      PARENT,
    );

    scenario(
      'a press on an unchecked or mixed parent selects every checkbox, and one on a checked parent clears them',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: withParent(), events: EVENTS });
        const { input } = parentParts(mounted);

        await pointer.click(input);
        expect(mounted.state().value).toEqual(['email', 'sms']);
        expect(checked(mounted)).toEqual([true, true, true]);
        await pointer.click(input);
        expect(mounted.state().value).toEqual([]);
        expect(checked(mounted)).toEqual([false, false, false]);

        await pointer.click(inputs(mounted)[2]!);
        await pointer.click(input);
        // Newly selected values go last; the others stay where they are.
        expect(changes(mounted)).toEqual([
          ['email', 'sms'],
          [],
          ['sms'],
          ['sms', 'email'],
        ]);
        expect(parentState(mounted)).toBe('checked');
      },
      PARENT,
    );

    scenario(
      'Space on the parent does what a press does',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: withParent(),
          props: { defaultValue: ['sms'] },
          events: EVENTS,
        });
        parentParts(mounted).input.focus();
        await keyboard.press('Space');
        expect(changes(mounted)).toEqual([['sms', 'email']]);
        await keyboard.press('Space');
        expect(changes(mounted)).toEqual([['sms', 'email'], []]);
        expect(parentState(mounted)).toBe('unchecked');
      },
      PARENT,
    );

    scenario(
      'a disabled or read-only checkbox keeps its state, and the parent counts only the others',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: withParent([
            option('email', 'Email'),
            option('sms', 'SMS', { isDisabled: true }),
            option('push', 'Push', { isReadOnly: true }),
          ]),
          props: { defaultValue: ['sms'] },
          events: EVENTS,
        });
        const { input } = parentParts(mounted);
        expect(parentState(mounted)).toBe('mixed');

        await pointer.click(input);
        expect(mounted.state().value).toEqual(['sms', 'email']);
        // Push, read-only, stays as it was, and a press can change no other.
        expect(checked(mounted)).toEqual([true, true, true, false]);
        expect(parentState(mounted)).toBe('checked');

        await pointer.click(input);
        expect(mounted.state().value).toEqual(['sms']);
        expect(parentState(mounted)).toBe('mixed');
      },
      PARENT,
    );

    scenario(
      'a parent whose checkboxes are all disabled changes nothing',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: withParent([
            option('email', 'Email', { isDisabled: true }),
            option('sms', 'SMS', { isDisabled: true }),
          ]),
          events: EVENTS,
        });
        await pointer.click(parentParts(mounted).input);
        expect(changes(mounted)).toEqual([]);
        expect(parentState(mounted)).toBe('unchecked');
      },
      PARENT,
    );

    scenario(
      'controlled: a press on the parent only asks, and it shows the value until the consumer accepts',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: withParent(),
          props: { value: ['email'] },
          events: EVENTS,
        });
        await pointer.click(parentParts(mounted).input);
        expect(changes(mounted)).toEqual([['email', 'sms']]);
        expect(parentState(mounted)).toBe('mixed');

        await mounted.setProps({ value: ['email', 'sms'] });
        expect(parentState(mounted)).toBe('checked');
      },
      PARENT,
    );

    scenario(
      "aria-controls lists the other checkboxes' inputs, by the ids they carry",
      async ({ mount }) => {
        const mounted = await mount({
          template: withParent([
            option('email', 'Email'),
            option('sms', 'SMS', {}, { id: 'sms-box' }),
          ]),
        });
        const [, email, sms] = inputs(mounted);
        expect(sms!.id).toBe('sms-box');
        expect(parentParts(mounted).input.getAttribute('aria-controls')).toBe(
          `${email!.id} sms-box`,
        );
      },
      PARENT,
    );

    scenario(
      'the parent adds no value and submits nothing',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: h('form', null, ...withParent()),
          props: { name: 'channels' },
          events: EVENTS,
        });
        const { input } = parentParts(mounted);
        await pointer.click(input);
        expect(mounted.state().value).toEqual(['email', 'sms']);
        expect(input.hasAttribute('name')).toBe(false);
        const form = mounted.container.querySelector('form')!;
        expect([...new FormData(form).entries()]).toEqual([
          ['channels', 'email'],
          ['channels', 'sms'],
        ]);
      },
      PARENT,
    );

    scenario(
      'allValues gives the parent its state without its checkboxes, and a press selects every value',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: notify({ options: [parent()], hasDescription: false }),
          props: { allValues: ['email', 'sms', 'push'], defaultValue: ['sms'] },
          events: EVENTS,
        });
        const { input } = parentParts(mounted);
        expect(parentState(mounted)).toBe('mixed');

        await pointer.click(input);
        expect(changes(mounted)).toEqual([['sms', 'email', 'push']]);
        expect(parentState(mounted)).toBe('checked');
        await pointer.click(input);
        expect(changes(mounted).at(-1)).toEqual([]);
        expect(parentState(mounted)).toBe('unchecked');
      },
      PARENT,
    );

    scenario(
      'a disabled group disables the parent too',
      async ({ mount }) => {
        const mounted = await mount({
          template: withParent(),
          props: { isDisabled: true },
        });
        expect(parentParts(mounted).input.disabled).toBe(true);
      },
      PARENT,
    );

    scenario(
      'pressing the parent never re-renders the owner',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: withParent(), events: EVENTS });
        const renders = mounted.renderCount();

        await pointer.click(parentParts(mounted).input);
        await pointer.click(inputs(mounted)[1]!);
        expect(changes(mounted)).toEqual([['email', 'sms'], ['sms']]);
        expect(mounted.renderCount()).toBe(renders);
      },
      PARENT,
    );

    scenario(
      'reads the parent with the checkboxes it controls',
      async ({ mount, spoken }) => {
        await mount({ template: withParent() });
        expect(await spoken()).toContain(
          'checkbox, Select all, not checked, 2 controls',
        );
      },
      PARENT,
    );
  });

  group('real screen readers', () => {
    scenario(
      'Tab reads the group and its first checkbox, and Space reads it checked',
      async ({ mount, screenReader }) => {
        const heard = {
          voiceover: {
            group:
              /Email unchecked checkbox Notifications Pick at least one group/,
            focus: /Email unchecked checkbox/,
            checked: /^checked Email checkbox/,
          },
          nvda: {
            group: /Notifications, grouping/,
            focus: /Email, check box, focused, not checked/,
            checked: /^checked$/,
          },
        }[screenReader.name];
        const mounted = await mount({
          template: [
            h('input', { id: 'before', 'aria-label': 'Before' }),
            ...notify(),
          ],
        });
        await screenReader.startFrom(
          mounted.container.querySelector<HTMLElement>('#before')!,
        );
        await screenReader.press('Tab');
        expect.soft(await screenReader.spoken()).toMatch(heard.group);
        // NVDA reads the description or the checkbox on entering the group,
        // which one varies from run to run; its focus report names the checkbox.
        expect.soft(await screenReader.readFocus()).toMatch(heard.focus);
        await screenReader.press('Space');
        expect.soft(await screenReader.spoken()).toMatch(heard.checked);
      },
      { ...PHASE, needs: ['screenReader'] },
    );
  });
});
