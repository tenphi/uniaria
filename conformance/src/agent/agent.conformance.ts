/**
 * The agent bridge on every component, from the agent bridge spec approved
 * by @tenphi on 2026-12-03 (`packages/core/src/agent/spec.md`, Components
 * and Testing): `snapshot()` lists the component with UI SDK's kind, its
 * label, its state under UI SDK's names and its actions, and `act()` changes
 * it through its own change path, so its change event fires as for a
 * person, with no render of the owning component for an uncontrolled
 * value. Phase 7: the adapters reach it with the bridge.
 *
 * The bridge is the page's, not a definition, so suites import it as an
 * app does.
 */

import { createAgent } from '@uniaria/core/agent';
import type { AgentComponent, AgentStep } from '@uniaria/core/agent';
import { defineConformance, h, nested } from '@uniaria/testing';
import type { Mounted, TemplateNode } from '@uniaria/testing';
import { expect } from 'vitest';

import type { ButtonProps, ButtonState } from '../button/types';
import type {
  CheckboxGroupProps,
  CheckboxGroupState,
} from '../checkbox-group/types';
import type { CheckboxProps, CheckboxState } from '../checkbox/types';
import type { ComboboxProps, ComboboxState } from '../combobox/types';
import type { DialogProps, DialogState } from '../dialog/types';
import type { ListboxProps, ListboxState } from '../listbox/types';
import type { NumberFieldProps, NumberFieldState } from '../number-field/types';
import type { PopoverProps, PopoverState } from '../popover/types';
import type { RadioGroupProps, RadioGroupState } from '../radio-group/types';
import type { SelectProps, SelectState } from '../select/types';
import type { SwitchProps, SwitchState } from '../switch/types';
import type { TextFieldProps, TextFieldState } from '../text-field/types';
import type {
  ToggleButtonProps,
  ToggleButtonState,
} from '../toggle-button/types';
import type { TooltipProps, TooltipState } from '../tooltip/types';

const PHASE = { phase: 7 } as const;

const FRUIT = [
  { key: 'apple', textValue: 'Apple' },
  { key: 'banana', textValue: 'Banana' },
];

/** What one component's scenarios check. */
interface AgentCase<Props, State> {
  readonly component: string;
  readonly template: () => TemplateNode[];
  readonly props?: Partial<Props>;
  /** Its label, which a step names it by. */
  readonly label: string;
  /** What its snapshot entry holds. */
  readonly listed: Readonly<Record<string, unknown>>;
  /** A step on it, by its label. */
  readonly step: Omit<AgentStep, 'ref'>;
  /** The change event the step fires, and its detail. */
  readonly change: { readonly event: string; readonly detail: unknown };
  /** Its public state after the step. */
  readonly after: Readonly<Partial<State>>;
}

/**
 * The entries on the page a snapshot lists under `label`, not what earlier
 * scenarios left off the page.
 */
const named = (components: AgentComponent[], label: string) =>
  components.filter(
    (component) => component.label === label && !component.offPage,
  );

function agentSuite<Props, State>(entry: AgentCase<Props, State>) {
  return defineConformance<Props, State>(
    entry.component,
    ({ scenario, group }) => {
      group('agent bridge', () => {
        scenario(
          "lists it for an agent with UI SDK's kind, its label, state and actions",
          async ({ mount }) => {
            await mount({
              template: entry.template(),
              ...(entry.props ? { props: entry.props } : {}),
            });
            const listed = named(createAgent().snapshot(), entry.label);
            expect(listed).toHaveLength(1);
            expect(listed[0]).toMatchObject(entry.listed);
            expect(listed[0]!.ref).toMatch(/^c\d+$/);
          },
          PHASE,
        );

        scenario(
          "takes an agent's step through its own change path, rendering nothing",
          async ({ mount }) => {
            const mounted: Mounted<Props, State> = await mount({
              template: entry.template(),
              ...(entry.props ? { props: entry.props } : {}),
              events: [entry.change.event],
            });
            const renders = mounted.renderCount();
            const result = await createAgent().act({
              steps: [{ ref: entry.label, ...entry.step }],
            });
            expect(result.error).toBeUndefined();
            expect(result.ok).toBe(true);
            expect(
              mounted.events
                .filter((event) => event.name === entry.change.event)
                .map((event) => event.detail),
            ).toEqual([entry.change.detail]);
            expect(mounted.state()).toMatchObject(entry.after);
            expect(mounted.renderCount()).toBe(renders);
          },
          PHASE,
        );
      });
    },
  );
}

const toggle = (role: 'checkbox' | 'switch') => () => [
  h(
    'label',
    { part: 'root' },
    h('input', { part: 'input', type: 'checkbox' }),
    h('span', { part: 'label' }, role === 'switch' ? 'Wi-Fi' : 'Terms'),
  ),
];

const options = (tag = 'li') =>
  FRUIT.map((item) =>
    h(tag, { part: 'option', 'data-key': item.key }, item.textValue),
  );

export const agentConformance = [
  agentSuite<ButtonProps, ButtonState>({
    component: 'button',
    template: () => [h('button', { part: 'root' }, 'Save')],
    label: 'Save',
    listed: { component: 'button', actions: ['press'] },
    step: { action: 'press' },
    change: { event: 'press', detail: expect.anything() },
    after: {},
  }),
  agentSuite<ToggleButtonProps, ToggleButtonState>({
    component: 'toggle-button',
    template: () => [h('button', { part: 'root' }, 'Bold')],
    label: 'Bold',
    listed: { component: 'toggle', pressed: false, actions: ['setPressed'] },
    step: { action: 'setPressed', args: [true] },
    change: { event: 'selectedChange', detail: true },
    after: { isSelected: true },
  }),
  agentSuite<TextFieldProps, TextFieldState>({
    component: 'text-field',
    template: () => [
      h(
        'div',
        { part: 'root' },
        h('label', { part: 'label' }, 'Name'),
        h('input', { part: 'input' }),
      ),
    ],
    props: { defaultValue: 'Acme' },
    label: 'Name',
    listed: {
      component: 'input',
      value: 'Acme',
      actions: ['setValue', 'clear'],
    },
    step: { action: 'setValue', args: ['Initech'] },
    change: { event: 'valueChange', detail: 'Initech' },
    after: { value: 'Initech' },
  }),
  agentSuite<NumberFieldProps, NumberFieldState>({
    component: 'number-field',
    template: () => [
      h(
        'div',
        { part: 'root' },
        h('label', { part: 'label' }, 'Seats'),
        h('button', { part: 'decrement' }, '−'),
        h('input', { part: 'input' }),
        h('button', { part: 'increment' }, '+'),
      ),
    ],
    props: { defaultValue: 2, minValue: 1, maxValue: 10 },
    label: 'Seats',
    listed: {
      component: 'number-input',
      value: 2,
      min: 1,
      max: 10,
      actions: ['setValue', 'increment', 'decrement', 'clear'],
    },
    step: { action: 'setValue', args: [5] },
    change: { event: 'valueChange', detail: 5 },
    after: { value: 5 },
  }),
  agentSuite<CheckboxProps, CheckboxState>({
    component: 'checkbox',
    template: toggle('checkbox'),
    label: 'Terms',
    listed: { component: 'checkbox', checked: false, actions: ['setChecked'] },
    step: { action: 'setChecked', args: [true] },
    change: { event: 'selectedChange', detail: true },
    after: { isSelected: true },
  }),
  agentSuite<SwitchProps, SwitchState>({
    component: 'switch',
    template: toggle('switch'),
    label: 'Wi-Fi',
    listed: { component: 'switch', checked: false, actions: ['setChecked'] },
    step: { action: 'toggle' },
    change: { event: 'selectedChange', detail: true },
    after: { isSelected: true },
  }),
  agentSuite<CheckboxGroupProps, CheckboxGroupState>({
    component: 'checkbox-group',
    template: () => [
      h(
        'div',
        { part: 'root' },
        h('span', { part: 'label' }, 'Channels'),
        ...[
          ['email', 'Email'],
          ['push', 'Push'],
        ].map(([value, label]) =>
          nested(
            'checkbox',
            { value },
            h(
              'label',
              { part: 'root' },
              h('input', { part: 'input', type: 'checkbox' }),
              h('span', { part: 'label' }, label!),
            ),
          ),
        ),
      ),
    ],
    label: 'Channels',
    listed: {
      component: 'checkbox',
      value: [],
      items: [
        { value: 'email', label: 'Email' },
        { value: 'push', label: 'Push' },
      ],
      actions: ['setValue'],
    },
    step: { action: 'setValue', args: [['Email', 'Push']] },
    change: { event: 'valueChange', detail: ['email', 'push'] },
    after: { value: ['email', 'push'] },
  }),
  agentSuite<RadioGroupProps, RadioGroupState>({
    component: 'radio-group',
    template: () => [
      h(
        'div',
        { part: 'root' },
        h('span', { part: 'label' }, 'Plan'),
        ...[
          ['free', 'Free'],
          ['pro', 'Pro'],
        ].map(([value, label]) =>
          nested(
            'radio',
            { value, labelElementType: 'span' },
            h(
              'label',
              { part: 'root' },
              h('input', { part: 'input', type: 'radio' }),
              h('span', { part: 'label' }, label!),
            ),
          ),
        ),
      ),
    ],
    props: { name: 'plan' },
    label: 'Plan',
    listed: {
      component: 'radio',
      value: null,
      items: [
        { value: 'free', label: 'Free' },
        { value: 'pro', label: 'Pro' },
      ],
      actions: ['setValue'],
    },
    step: { action: 'setValue', args: ['Pro'] },
    change: { event: 'valueChange', detail: 'pro' },
    after: { value: 'pro' },
  }),
  agentSuite<ListboxProps, ListboxState>({
    component: 'listbox',
    template: () => [
      h(
        'div',
        { part: 'root' },
        h('span', { part: 'label' }, 'Fruit'),
        h('ul', { part: 'list' }, ...options()),
      ),
    ],
    props: { items: FRUIT },
    label: 'Fruit',
    listed: {
      component: 'listbox',
      value: null,
      items: [
        { value: 'apple', label: 'Apple' },
        { value: 'banana', label: 'Banana' },
      ],
      actions: ['setValue', 'clear'],
    },
    step: { action: 'setValue', args: ['Banana'] },
    change: { event: 'valueChange', detail: ['banana'] },
    after: { value: ['banana'] },
  }),
  agentSuite<SelectProps, SelectState>({
    component: 'select',
    template: () => [
      h(
        'div',
        { part: 'root' },
        h('span', { part: 'label' }, 'Fruit'),
        h('button', { part: 'trigger' }, h('span', { part: 'value' })),
        h('div', { part: 'popover' }, h('ul', { part: 'list' }, ...options())),
      ),
    ],
    props: { items: FRUIT },
    label: 'Fruit',
    listed: {
      component: 'select',
      open: false,
      value: null,
      items: [
        { value: 'apple', label: 'Apple' },
        { value: 'banana', label: 'Banana' },
      ],
      actions: ['setOpen', 'setValue', 'clear'],
    },
    step: { action: 'setValue', args: ['Banana'] },
    change: { event: 'valueChange', detail: ['banana'] },
    after: { value: ['banana'], isOpen: false },
  }),
  agentSuite<ComboboxProps, ComboboxState>({
    component: 'combobox',
    template: () => [
      h(
        'div',
        { part: 'root' },
        h('label', { part: 'label' }, 'Fruit'),
        h('input', { part: 'input' }),
        h('button', { part: 'button', 'aria-label': 'Show fruit' }, '▾'),
        h('div', { part: 'popover' }, h('ul', { part: 'list' }, ...options())),
      ),
    ],
    props: { items: FRUIT },
    label: 'Fruit',
    listed: {
      component: 'combobox',
      open: false,
      value: null,
      actions: ['setOpen', 'setValue', 'clear', 'setQuery'],
    },
    step: { action: 'setValue', args: ['Banana'] },
    change: { event: 'valueChange', detail: ['banana'] },
    after: { value: ['banana'], inputValue: 'Banana' },
  }),
  agentSuite<DialogProps, DialogState>({
    component: 'dialog',
    template: () => [
      h('button', { part: 'trigger' }, 'Delete file'),
      h(
        'dialog',
        { part: 'root' },
        h('h2', { part: 'title' }, 'Delete “report.pdf”?'),
        h('button', { part: 'close' }, 'Cancel'),
        h('button', { id: 'delete' }, 'Delete'),
      ),
    ],
    label: 'Delete file',
    listed: {
      component: 'dialog',
      open: false,
      actions: ['setOpen', 'press'],
    },
    // A closed dialog opens itself to press a button inside it.
    step: { action: 'press', args: ['Delete'] },
    change: { event: 'openChange', detail: true },
    after: { isOpen: true },
  }),
  agentSuite<PopoverProps, PopoverState>({
    component: 'popover',
    template: () => [
      h('button', { part: 'trigger' }, 'Size'),
      h(
        'div',
        { part: 'root' },
        h('h2', { part: 'title' }, 'Size'),
        h('button', { part: 'close' }, 'Done'),
      ),
    ],
    label: 'Size',
    listed: {
      component: 'popover',
      open: false,
      actions: ['setOpen', 'press'],
    },
    step: { action: 'open' },
    change: { event: 'openChange', detail: true },
    after: { isOpen: true },
  }),
  agentSuite<TooltipProps, TooltipState>({
    component: 'tooltip',
    template: () => [
      h('button', { part: 'trigger' }, 'Save'),
      h('div', { part: 'root' }, 'Saves the draft'),
    ],
    label: 'Save',
    listed: { component: 'tooltip', open: false, actions: ['setOpen'] },
    step: { action: 'setOpen', args: [true] },
    change: { event: 'openChange', detail: true },
    after: { isOpen: true },
  }),
];
