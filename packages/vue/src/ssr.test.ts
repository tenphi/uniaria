import { defineBehavior } from '@uniaria/core';
import { button } from '@uniaria/core/button';
import { checkbox } from '@uniaria/core/checkbox';
import { combobox } from '@uniaria/core/combobox';
import { dialog } from '@uniaria/core/dialog';
import { disclosure } from '@uniaria/core/disclosure';
import { disclosureGroup } from '@uniaria/core/disclosure-group';
import { field } from '@uniaria/core/field';
import { listbox } from '@uniaria/core/listbox';
import { popover } from '@uniaria/core/popover';
import { radio } from '@uniaria/core/radio';
import { radioGroup } from '@uniaria/core/radio-group';
import { select } from '@uniaria/core/select';
import { slider } from '@uniaria/core/slider';
import { toggleSwitch } from '@uniaria/core/switch';
import { tabs } from '@uniaria/core/tabs';
import { textField } from '@uniaria/core/text-field';
import type { Component } from 'vue';
import { createSSRApp, defineComponent, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { describe, expect, it } from 'vitest';

import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

const html = (component: Component, props?: Record<string, unknown>) =>
  renderToString(createSSRApp(component, props));

const Docs = defineComponent({
  props: { isDisabled: Boolean },
  setup(props) {
    const ui = useBehavior(button, () => ({
      href: '/docs',
      isDisabled: props.isDisabled,
    }));
    const isUnavailable = useBehaviorState(ui, (state) => state.isDisabled);
    return () =>
      h(
        'a',
        {
          ...ui.parts.root,
          title: isUnavailable.value ? 'Unavailable' : undefined,
        },
        'Docs',
      );
  },
});

describe('server rendering without a DOM', () => {
  it('renders the attributes UniAria owns and no handlers', async () => {
    expect(await html(Docs)).toBe(
      '<a href="/docs" tabindex="0" data-uni="button">Docs</a>',
    );
  });

  it('renders state read through a selector', async () => {
    const result = await html(Docs, { isDisabled: true });
    expect(result).toContain('role="link"');
    expect(result).toContain('aria-disabled="true"');
    expect(result).toContain('title="Unavailable"');
    expect(result).not.toContain('href');
  });
});

const Email = defineComponent(() => {
  const ui = useBehavior(field, { isInvalid: true, controlId: 'email' });
  return () =>
    h('div', ui.parts.root, [
      h('label', ui.parts.label, 'Email'),
      h('input', ui.parts.control),
      h('p', ui.parts.error, 'Enter a valid email'),
    ]);
});

describe('Field on the server', () => {
  it('renders ids and the label for, and links the rest on hydration', async () => {
    const result = await html(Email);
    expect(result).toContain('for="email"');
    expect(result).toContain('id="email"');
    expect(result).toContain('aria-invalid="true"');
    // Only rendered parts are referenced, which is known after mount.
    expect(result).not.toContain('aria-labelledby');
    expect(result).not.toContain('aria-describedby');
  });
});

const Name = defineComponent(() => {
  const ui = useBehavior(textField, { defaultValue: 'Jane', inputId: 'name' });
  return () =>
    h('div', ui.parts.root, [
      h('label', ui.parts.label, 'Name'),
      h('input', ui.parts.input),
    ]);
});

describe('TextField on the server', () => {
  it('renders the starting value and the label for', async () => {
    const result = await html(Name);
    expect(result).toContain('value="Jane"');
    expect(result).toContain('for="name"');
    expect(result).toContain('id="name"');
  });
});

const Terms = defineComponent(() => {
  const ui = useBehavior(checkbox, {
    defaultSelected: true,
    labelElementType: 'span',
  });
  return () =>
    h('label', ui.parts.root, [
      h('input', { ...ui.parts.input, name: 'terms' }),
      h('span', ui.parts.indicator),
      h('span', ui.parts.label, 'Accept terms'),
    ]);
});

describe('Checkbox on the server', () => {
  it('renders a checkbox in its starting state', async () => {
    const result = await html(Terms);
    expect(result).toContain('type="checkbox"');
    expect(result).toMatch(/<input[^>]*\schecked[\s>]/);
    expect(result).toContain('aria-hidden="true"');
    expect(result).toMatch(/\sdata-selected[\s>=]/);
    expect(result).not.toContain('aria-checked');
  });
});

const Wifi = defineComponent(() => {
  const ui = useBehavior(toggleSwitch, {
    defaultSelected: true,
    labelElementType: 'span',
  });
  return () =>
    h('label', ui.parts.root, [
      h('input', { ...ui.parts.input, name: 'wifi' }),
      h('span', ui.parts.indicator),
      h('span', ui.parts.label, 'Wi-Fi'),
    ]);
});

describe('Switch on the server', () => {
  it('renders a switch in its starting state', async () => {
    const result = await html(Wifi);
    expect(result).toMatch(/<input[^>]*role="switch"/);
    expect(result).toContain('type="checkbox"');
    expect(result).toMatch(/<input[^>]*\schecked[\s>]/);
    expect(result).toContain('data-uni="switch"');
    expect(result).not.toContain('aria-checked');
  });
});

const PlanOption = defineComponent({
  props: { value: { type: String, required: true } },
  setup(props, { slots }) {
    const ui = useBehavior(radio, () => ({
      value: props.value,
      labelElementType: 'span',
    }));
    return () =>
      h('label', ui.parts.root, [
        h('input', ui.parts.input),
        h('span', ui.parts.label, slots.default?.()),
      ]);
  },
});

const Plan = defineComponent(() => {
  const ui = useBehavior(radioGroup, { defaultValue: 'pro', name: 'plan' });
  return () =>
    h('div', ui.parts.root, [
      h('span', ui.parts.label, 'Plan'),
      h(PlanOption, { value: 'free' }, () => 'Free'),
      h(PlanOption, { value: 'pro' }, () => 'Pro'),
    ]);
});

describe('RadioGroup on the server', () => {
  it("renders its radios with the group's name and value", async () => {
    const result = await html(Plan);
    expect(result).toContain('role="radiogroup"');
    const radios = result.match(/<input[^>]*>/g)!;
    expect(radios).toHaveLength(2);
    for (const input of radios) {
      expect(input).toContain('type="radio"');
      expect(input).toContain('name="plan"');
    }
    expect(radios[0]).toContain('value="free"');
    expect(radios[0]).not.toContain('checked');
    expect(radios[1]).toMatch(/\schecked[\s>]/);
    expect(result).not.toContain('aria-checked');
  });
});

const Question = defineComponent({
  props: { value: { type: String, required: true } },
  setup(props) {
    const ui = useBehavior(disclosure, () => ({ value: props.value }));
    return () =>
      h('div', ui.parts.root, [
        h('h3', [h('button', ui.parts.trigger, props.value)]),
        h('div', ui.parts.panel, `${props.value} answered.`),
      ]);
  },
});

const Faq = defineComponent(() => {
  const ui = useBehavior(disclosureGroup, { defaultValue: ['shipping'] });
  return () =>
    h('div', ui.parts.root, [
      h(Question, { value: 'shipping' }),
      h(Question, { value: 'returns' }),
    ]);
});

describe('DisclosureGroup on the server', () => {
  it('renders the panel of the expanded disclosure shown, and the others hidden', async () => {
    const result = await html(Faq);
    const [shipping, returns] = result.match(/<button[^>]*>/g)!;
    expect(shipping).toContain('aria-expanded="true"');
    expect(returns).toContain('aria-expanded="false"');
    const [open, closed] = result.match(/<div[^>]*role="group"[^>]*>/g)!;
    expect(open).not.toMatch(/\shidden[\s=>]/);
    expect(open).toContain('--panel-height:auto');
    expect(closed).toMatch(/\shidden[\s=>]/);
    expect(closed).toContain('aria-hidden="true"');
    expect(closed).toContain('--panel-height:0px');
  });
});

const Confirm = defineComponent(() => {
  const ui = useBehavior(dialog, { defaultOpen: true });
  return () => [
    h('button', ui.parts.trigger, 'Delete file'),
    h('dialog', ui.parts.root, [
      h('h2', ui.parts.title, 'Delete file'),
      h('button', ui.parts.close, 'Cancel'),
    ]),
  ];
});

describe('Dialog on the server', () => {
  it('renders a closed dialog, even one open by default', async () => {
    const result = await html(Confirm);
    const tag = result.match(/<dialog[^>]*>/)![0];
    // `open` would open it non-modally; it opens after hydration.
    expect(tag).not.toMatch(/\sopen[\s=>]/);
    expect(tag).toContain('tabindex="-1"');
    // Only rendered parts are referenced, which is known after mount.
    expect(tag).not.toContain('aria-labelledby');
    expect(result).toContain('type="button"');
  });
});

const SizePicker = defineComponent(() => {
  const ui = useBehavior(popover, {});
  return () => [
    h('button', ui.parts.trigger, 'Size'),
    h('div', ui.parts.root, [h('input', { 'aria-label': 'Width' })]),
  ];
});

describe('Popover on the server', () => {
  it('renders a closed popover that assumes the Popover API', async () => {
    const result = await html(SizePicker);
    const root = result.match(/<div[^>]*>/)![0];
    expect(root).toContain('popover="manual"');
    expect(root).toContain('role="dialog"');
    expect(root).toContain('tabindex="-1"');
    expect(root).not.toMatch(/\shidden[\s=>]/);
    // Only rendered parts are referenced, which is known after mount.
    expect(root).not.toContain('aria-labelledby');
    const trigger = result.match(/<button[^>]*>/)![0];
    expect(trigger).toContain('aria-expanded="false"');
    expect(trigger).toContain('type="button"');
  });
});

const FRUIT = [
  { key: 'apple', textValue: 'Apple' },
  { key: 'banana', textValue: 'Banana' },
];

interface Handle {
  getItemProps(part: 'option', key: string): Record<string, unknown>;
}

const options = (ui: Handle) =>
  FRUIT.map((item) =>
    h(
      'li',
      {
        key: item.key,
        'data-key': item.key,
        ...ui.getItemProps('option', item.key),
      },
      item.textValue,
    ),
  );

const FruitList = defineComponent(() => {
  const ui = useBehavior(listbox, {
    items: FRUIT,
    defaultValue: ['banana'],
    listId: 'fruit',
  });
  return () =>
    h('div', ui.parts.root, [
      h('span', ui.parts.label, 'Fruit'),
      h('ul', ui.parts.list, options(ui)),
      h('p', ui.parts.empty, 'No fruit'),
    ]);
});

describe('Listbox on the server', () => {
  it('renders its options, the selection and the tab stop', async () => {
    const result = await html(FruitList);
    const [apple, banana] = result.match(/<li[^>]*>/g)!;
    expect(apple).toContain('id="fruit-option-apple"');
    expect(apple).toContain('role="option"');
    expect(apple).toContain('aria-selected="false"');
    expect(apple).toContain('tabindex="-1"');
    expect(apple).toContain('data-element="Option"');
    expect(banana).toContain('aria-selected="true"');
    expect(banana).toContain('tabindex="0"');
    const list = result.match(/<ul[^>]*>/)![0];
    expect(list).toContain('role="listbox"');
    expect(list).toContain('id="fruit"');
    expect(list).toContain('tabindex="-1"');
    expect(list).toContain('data-element="List"');
    const root = result.match(/<div[^>]*>/)![0];
    expect(root).toContain('data-uni="listbox"');
    expect(root).not.toContain('data-element');
    expect(result.match(/<p[^>]*>/)![0]).toMatch(/\shidden[\s=>]/);
  });
});

const MANAGERS = [{ key: 'npm' }, { key: 'pnpm' }];

const Install = defineComponent(() => {
  const ui = useBehavior(tabs, {
    items: MANAGERS,
    defaultValue: 'pnpm',
    listId: 'install',
  });
  const selectedKey = useBehaviorState(ui, (state) => state.selectedKey);
  return () =>
    h('div', ui.parts.root, [
      h(
        'div',
        { ...ui.parts.list, 'aria-label': 'Installation' },
        MANAGERS.map((item) =>
          h(
            'button',
            { key: item.key, ...ui.getItemProps('tab', item.key) },
            item.key,
          ),
        ),
      ),
      ...MANAGERS.map((item) =>
        h(
          'section',
          { key: item.key, ...ui.getItemProps('panel', item.key) },
          selectedKey.value === item.key ? `Run ${item.key}.` : undefined,
        ),
      ),
    ]);
});

const Price = defineComponent(() => {
  const ui = useBehavior(slider, {
    defaultValue: [20, 80],
    formatOptions: { style: 'currency', currency: 'USD' },
  });
  return () =>
    h('div', ui.parts.root, [
      h('span', ui.parts.label, 'Price'),
      h('div', ui.parts.track, [
        h('div', ui.parts.thumb, [h('input', ui.parts.input)]),
        h('div', ui.parts.endThumb, [h('input', ui.parts.endInput)]),
      ]),
    ]);
});

const Levels = defineComponent(() => {
  const ui = useBehavior(slider, {
    defaultValue: [20, 50, 80],
    thumbLabels: ['Low', 'Medium', 'High'],
  });
  return () =>
    h('div', ui.parts.root, [
      h('span', ui.parts.label, 'Levels'),
      h(
        'div',
        ui.parts.track,
        ['0', '1', '2'].map((key) =>
          h('div', { key, ...ui.getItemProps('indexedThumb', key) }, [
            h('input', ui.getItemProps('indexedInput', key)),
          ]),
        ),
      ),
    ]);
});

describe('Slider on the server', () => {
  it('renders three indexed thumbs in place, each with its bounds and name', async () => {
    const result = await html(Levels);
    const root = result.match(/<div[^>]*>/)![0];
    expect(root).toContain('--slider-start:20%');
    expect(root).toContain('--slider-end:80%');
    expect(root).toContain('--slider-position-1:50%');
    const middle = result.match(/<input[^>]*>/g)![1]!;
    expect(middle).toContain('min="20"');
    expect(middle).toContain('max="80"');
    expect(middle).toContain('value="50"');
    expect(middle).toContain('aria-valuetext="50"');
    expect(middle).toContain('aria-label="Medium"');
    expect(result).toContain('--slider-position:50%');
  });

  it('renders each thumb in place, with its bounds, value and name', async () => {
    const result = await html(Price);
    const root = result.match(/<div[^>]*>/)![0];
    expect(root).toContain('role="group"');
    expect(root).toContain('--slider-start:20%');
    expect(root).toContain('--slider-end:80%');
    expect(root).toContain('--slider-position-0:20%');
    const [start, end] = result.match(/<input[^>]*>/g)!;
    expect(start).toContain('type="range"');
    expect(start).toContain('min="0"');
    expect(start).toContain('max="80"');
    expect(start).toContain('value="20"');
    expect(start).toContain('aria-label="Minimum"');
    expect(start).toContain('aria-valuetext="$20.00"');
    expect(end).toContain('min="20"');
    expect(end).toContain('value="80"');
    expect(result).toContain('--slider-position:80%');
  });
});

describe('Tabs on the server', () => {
  it('renders the tab shown, its tab stop, and every other panel hidden', async () => {
    const result = await html(Install);
    const [npm, pnpm] = result.match(/<button[^>]*>/g)!;
    expect(npm).toContain('id="install-tab-npm"');
    expect(npm).toContain('role="tab"');
    expect(npm).toContain('aria-selected="false"');
    expect(npm).toContain('tabindex="-1"');
    expect(pnpm).toContain('aria-selected="true"');
    expect(pnpm).toContain('tabindex="0"');
    const [first, second] = result.match(/<section[^>]*>/g)!;
    expect(first).toContain('role="tabpanel"');
    expect(first).toMatch(/\shidden[\s=>]/);
    expect(second).not.toMatch(/\shidden[\s=>]/);
    expect(second).toContain('tabindex="0"');
    expect(result).toContain('Run pnpm.');
    expect(result).not.toContain('Run npm.');
    expect(result.match(/<div[^>]*>/g)![1]).toContain('role="tablist"');
  });
});

const FruitSelect = defineComponent(() => {
  const ui = useBehavior(select, {
    items: FRUIT,
    defaultValue: ['banana'],
    triggerId: 'pick',
    listId: 'fruit',
  });
  return () =>
    h('div', ui.parts.root, [
      h('span', ui.parts.label, 'Fruit'),
      h('button', ui.parts.trigger, [h('span', ui.parts.value)]),
      h('div', ui.parts.popover, [h('ul', ui.parts.list, options(ui))]),
      h('select', { ...ui.parts.hiddenSelect, name: 'fruit' }),
    ]);
});

describe('Select on the server', () => {
  it('renders the trigger, the hidden popover with its options and the hidden select', async () => {
    const result = await html(FruitSelect);
    const trigger = result.match(/<button[^>]*>/)![0];
    expect(trigger).toContain('id="pick"');
    expect(trigger).toContain('role="combobox"');
    expect(trigger).toContain('aria-haspopup="listbox"');
    expect(trigger).toContain('aria-expanded="false"');
    expect(trigger).toContain('aria-controls="fruit"');
    const panel = result.match(/<div[^>]*popover[^>]*>/)![0];
    expect(panel).toContain('popover="manual"');
    expect(panel).toContain('role="presentation"');
    expect(panel).not.toContain('tabindex=');
    const [, banana] = result.match(/<li[^>]*>/g)!;
    expect(banana).toContain('aria-selected="true"');
    const hidden = result.match(/<select[^>]*>/)![0];
    expect(hidden).toContain('aria-hidden="true"');
    expect(hidden).toContain('tabindex="-1"');
  });
});

const FruitCombobox = defineComponent(() => {
  const ui = useBehavior(combobox, {
    items: FRUIT,
    defaultValue: ['banana'],
    inputId: 'pick',
    listId: 'fruit',
  });
  return () =>
    h('div', ui.parts.root, [
      h('label', ui.parts.label, 'Fruit'),
      h('input', ui.parts.input),
      h('button', ui.parts.button, '▾'),
      h('div', ui.parts.popover, [h('ul', ui.parts.list, options(ui))]),
      h('input', { ...ui.parts.hiddenInput, name: 'fruit' }),
    ]);
});

describe('Combobox on the server', () => {
  it("renders the input with the value's text, the hidden popover and the hidden input", async () => {
    const result = await html(FruitCombobox);
    const [input, hidden] = result.match(/<input[^>]*>/g)!;
    expect(input).toContain('id="pick"');
    expect(input).toContain('role="combobox"');
    expect(input).toContain('aria-autocomplete="list"');
    expect(input).toContain('aria-expanded="false"');
    expect(input).toContain('aria-controls="fruit"');
    expect(input).toContain('value="Banana"');
    expect(input).not.toContain('aria-activedescendant');
    expect(result).toContain('for="pick"');
    const toggle = result.match(/<button[^>]*>/)![0];
    expect(toggle).toContain('tabindex="-1"');
    expect(toggle).toContain('aria-label="Show suggestions"');
    const panel = result.match(/<div[^>]*popover[^>]*>/)![0];
    expect(panel).toContain('popover="manual"');
    expect(panel).toContain('role="presentation"');
    const [, banana] = result.match(/<li[^>]*>/g)!;
    expect(banana).toContain('aria-selected="true"');
    expect(banana).not.toContain('tabindex');
    expect(hidden).toContain('type="hidden"');
    expect(hidden).toContain('value="banana"');
  });
});

/** Item parts with live values: an input per key, checked for "b". */
const choices = defineBehavior({
  name: 'choices',
  parts: ['root'],
  itemParts: ['choice'],
  props: {},
  setup: () => ({}),
  connect: () => ({ root: { attrs: {} } }),
  connectItem: (_view, _part, key) => ({
    attrs: { type: 'checkbox' },
    properties: { value: `value-${key}`, checked: key === 'b' },
  }),
});

const Choices = defineComponent(() => {
  const ui = useBehavior(choices, {});
  return () =>
    h(
      'div',
      ui.parts.root,
      ['a', 'b'].map((key) =>
        h('input', { key, ...ui.getItemProps('choice', key) }),
      ),
    );
});

describe('item parts on the server', () => {
  it("render each item's live values as defaults, as parts do", async () => {
    const [first, second] = (await html(Choices)).match(/<input[^>]*>/g)!;
    expect(first).toContain('value="value-a"');
    expect(first).not.toContain('checked');
    expect(second).toContain('value="value-b"');
    expect(second).toContain('checked');
  });
});
