import { describe, expect, it } from 'vitest';

import { checkbox } from '../components/checkbox/checkbox';
import { checkboxGroup } from '../components/checkbox-group/checkbox-group';
import { combobox } from '../components/combobox/combobox';
import { dialog } from '../components/dialog/dialog';
import { drawer } from '../components/drawer/drawer';
import { disclosure } from '../components/disclosure/disclosure';
import { disclosureGroup } from '../components/disclosure-group/disclosure-group';
import { field } from '../components/field/field';
import { form } from '../components/form/form';
import { listbox } from '../components/listbox/listbox';
import { menu } from '../components/menu/menu';
import { commandPalette } from '../components/command-palette/command-palette';
import { commandList } from '../components/command-list/command-list';
import { menuList } from '../components/menu-list/menu-list';
import { numberField } from '../components/number-field/number-field';
import { fileField } from '../components/file-field/file-field';
import { oneTimeCodeField } from '../components/one-time-code-field/one-time-code-field';
import { numberInput } from '../components/number-input/number-input';
import { popover } from '../components/popover/popover';
import { radio } from '../components/radio/radio';
import { radioGroup } from '../components/radio-group/radio-group';
import { colorArea } from '../components/color-area/color-area';
import { colorChannelField } from '../components/color-channel-field/color-channel-field';
import { colorField } from '../components/color-field/color-field';
import { colorPicker } from '../components/color-picker/color-picker';
import { colorSlider } from '../components/color-slider/color-slider';
import { colorSwatchGroup } from '../components/color-swatch-group/color-swatch-group';
import { rating } from '../components/rating/rating';
import { select } from '../components/select/select';
import { slider } from '../components/slider/slider';
import { progress } from '../components/progress/progress';
import { meter } from '../components/meter/meter';
import { splitter } from '../components/splitter/splitter';
import { toggleSwitch } from '../components/switch/switch';
import { tabs } from '../components/tabs/tabs';
import { tagField } from '../components/tag-field/tag-field';
import { tagGroup } from '../components/tag-group/tag-group';
import { textField } from '../components/text-field/text-field';
import { toggleButton } from '../components/toggle-button/toggle-button';
import { toolbar } from '../components/toolbar/toolbar';
import { tooltip } from '../components/tooltip/tooltip';
import { tree } from '../components/tree/tree';
import type { AgentSurface, AnyDefinition } from '../runtime';
import { createInstance } from '../runtime';

const FRUIT = [
  { key: 'apple', textValue: 'Apple' },
  { key: 'banana', textValue: 'Banana' },
];

/** What the bridge reads of a definition's surface on an instance now. */
function surface(
  definition: AnyDefinition,
  props: Record<string, unknown> = {},
) {
  const instance = createInstance(definition, { props: props as never });
  const agent = (definition as { agent?: AgentSurface<unknown, unknown> })
    .agent!;
  const kind = () =>
    typeof agent.kind === 'function'
      ? agent.kind(instance.getState(), instance.api)
      : agent.kind;
  // A reader that returns `undefined` leaves its key out, as the bridge does.
  const reported = () =>
    Object.fromEntries(
      Object.entries(agent.state ?? {})
        .map(([key, read]) => [key, read(instance.getState(), instance.api)])
        .filter(([, value]) => value !== undefined),
    );
  const run = (action: string, ...args: unknown[]) =>
    instance.batch(() => agent.actions![action]!.run(instance.api, args));
  const items = () => agent.items?.(instance.api, []);
  return { instance, agent, kind, reported, run, items };
}

// The kinds and actions the spec's Components table lists, UI SDK's names.
describe('each surface declares the protocol the spec lists', () => {
  it.each([
    [toggleButton, 'toggle', ['pressed'], ['setPressed']],
    [textField, 'input', ['value'], ['setValue', 'clear']],
    [
      numberField,
      'number-input',
      ['value', 'min', 'max', 'step'],
      ['setValue', 'increment', 'decrement', 'clear'],
    ],
    [
      numberInput,
      'number-input',
      ['value', 'min', 'max', 'step'],
      ['setValue', 'increment', 'decrement', 'clear'],
    ],
    [checkbox, 'checkbox', ['checked'], ['setChecked']],
    [toggleSwitch, 'switch', ['checked'], ['setChecked']],
    [checkboxGroup, 'checkbox', ['value'], ['setValue']],
    [radioGroup, 'radio', ['value'], ['setValue']],
    [listbox, 'listbox', ['value', 'multiple'], ['setValue', 'clear']],
    [
      select,
      'select',
      ['open', 'value', 'multiple'],
      ['setOpen', 'setValue', 'clear'],
    ],
    [
      combobox,
      'combobox',
      ['open', 'value', 'query'],
      ['setOpen', 'setValue', 'clear', 'setQuery'],
    ],
    [dialog, 'dialog', ['open'], ['setOpen']],
    [drawer, 'drawer', ['open', 'snapPoint'], ['setOpen', 'setSnapPoint']],
    [popover, 'popover', ['open'], ['setOpen']],
    [tooltip, 'tooltip', ['open'], ['setOpen']],
    [tabs, 'tabs', ['value'], ['setValue']],
    [slider, 'slider', ['value', 'min', 'max', 'step'], ['setValue']],
    [
      fileField,
      'file-input',
      ['value', 'multiple', 'accept'],
      ['remove', 'clear'],
    ],
    [oneTimeCodeField, 'otp-input', ['value'], ['setValue', 'clear']],
    [
      colorChannelField,
      'color-channel-field',
      ['value'],
      ['setValue', 'clear'],
    ],
    [colorField, 'color-field', ['value'], ['setValue', 'clear']],
    [colorArea, 'color-area', ['value'], ['setValue']],
    [
      colorPicker,
      'color-picker',
      ['value', 'open'],
      ['setValue', 'clear', 'setOpen'],
    ],
    [colorSwatchGroup, 'color-swatch-group', ['value'], ['setValue']],
    [colorSlider, 'color-slider', ['value'], ['setValue']],
    [rating, 'rating', ['value', 'max'], ['setValue', 'clear']],
    [progress, 'progress', ['value', 'min', 'max', 'text'], []],
    [meter, 'meter', ['value', 'min', 'max', 'text'], []],
    [
      splitter,
      'resizable',
      ['layout', 'collapsed'],
      ['setLayout', 'collapse', 'expand'],
    ],
    // `press` and its buttons come from the page, as a dialog's do.
    [toolbar, 'toolbar', [], []],
    [disclosure, 'collapsible', ['open'], ['setOpen']],
    // `value` only while a group is selectable.
    [menuList, 'menu', [], ['activate']],
    [menu, 'menu', ['open'], ['setOpen', 'activate']],
    [commandList, 'command-list', ['page'], ['activate']],
    [commandPalette, 'command-list', ['open', 'page'], ['setOpen', 'activate']],
    // `value` and `multiple` only while tags are selectable, and each
    // action only while it applies (`isShown`).
    [tagGroup, 'tag-group', [], ['setValue', 'clear', 'remove']],
    // `open` and `setOpen` with suggestions only.
    [
      tagField,
      'tag-field',
      ['value', 'query'],
      ['setOpen', 'add', 'remove', 'setValue', 'clear', 'setQuery'],
    ],
    // `value` and `multiple` while it selects, `checked` while it checks.
    [
      tree,
      'tree',
      ['expanded'],
      [
        'setExpanded',
        'expand',
        'collapse',
        'expandAll',
        'collapseAll',
        'setValue',
        'setChecked',
      ],
    ],
  ] as const)('%s', (definition, kind, state, actions) => {
    const {
      reported,
      agent,
      kind: kindNow,
    } = surface(definition as AnyDefinition);
    expect(kindNow()).toBe(kind);
    expect(Object.keys(reported())).toEqual(state);
    expect(Object.keys(agent.actions ?? {})).toEqual(actions);
  });

  it('lists a radio as its group item, a field only with errors, never a form or a disclosure group', () => {
    const isShown = (definition: AnyDefinition, state: object) =>
      surface(definition).agent.isShown?.(state);
    expect(isShown(radio, {})).toBe(false);
    expect(isShown(form, {})).toBe(false);
    expect(isShown(disclosureGroup, {})).toBe(false);
    expect(isShown(field, { isErrorShown: true })).toBe(true);
    expect(isShown(field, { isErrorShown: false })).toBe(false);
  });

  it('says an alert dialog is an alert-dialog', () => {
    expect(surface(dialog, { role: 'alertdialog' }).kind()).toBe(
      'alert-dialog',
    );
  });
});

describe('actions run through the definition, as a person changes it', () => {
  it('sets a switch and a toggle button', () => {
    const wifi = surface(toggleSwitch);
    expect(wifi.run('setChecked', true)).toBe(true);
    expect(wifi.reported()).toEqual({ checked: true });
    const bold = surface(toggleButton);
    bold.run('setPressed', true);
    expect(bold.reported()).toEqual({ pressed: true });
  });

  it('refuses a change to a read-only checkbox', () => {
    const terms = surface(checkbox, { isReadOnly: true });
    expect(terms.run('setChecked', true)).toBe(false);
    expect(terms.reported()).toEqual({ checked: false });
  });

  it('sets and clears a text field', () => {
    const name = surface(textField, { defaultValue: 'Acme' });
    expect(name.run('setValue', 'Initech')).toBe(true);
    expect(name.reported()).toEqual({ value: 'Initech' });
    name.run('clear');
    expect(name.reported()).toEqual({ value: '' });
  });

  it.each([numberField, numberInput])(
    'sets, steps and snaps a number',
    (definition) => {
      const seats = surface(definition, {
        defaultValue: 2,
        minValue: 1,
        maxValue: 10,
        step: 2,
      });
      expect(seats.reported()).toEqual({ value: 2, min: 1, max: 10, step: 2 });
      seats.run('setValue', 5);
      expect(seats.reported().value).toBe(5);
      seats.run('increment');
      expect(seats.reported().value).toBe(7);
      // Off its steps from the minimum, as a person's commit snaps it.
      seats.run('setValue', 4.4);
      expect(seats.reported().value).toBe(5);
    },
  );

  it('sets a color from its text, and refuses what is none', () => {
    for (const definition of [
      colorArea,
      colorField,
      colorPicker,
      colorSlider,
    ]) {
      const color = surface(definition, { format: 'rgb' });
      expect(color.run('setValue', '#7a4dbf')).toBe(true);
      expect(color.reported().value).toBe('rgb(122 77 191)');
      expect(color.run('setValue', 'purple')).toBe(false);
      expect(color.reported().value).toBe('rgb(122 77 191)');
    }
  });

  it("sets a slider's number, or one number per thumb, onto the step", () => {
    const volume = surface(slider, { defaultValue: 50, step: 5 });
    expect(volume.reported()).toEqual({ value: 50, min: 0, max: 100, step: 5 });
    expect(volume.run('setValue', 72)).toBe(true);
    expect(volume.reported().value).toBe(70);
    const price = surface(slider, { defaultValue: [20, 80] });
    expect(price.run('setValue', [30, 60])).toBe(true);
    expect(price.reported().value).toEqual([30, 60]);
    // A pair, in either order, for a range; a number for one thumb.
    expect(price.run('setValue', [90, 10])).toBe(true);
    expect(price.reported().value).toEqual([10, 90]);
    expect(price.run('setValue', 40)).toBe(false);
    expect(price.reported().value).toEqual([10, 90]);
    // One number per thumb, for any number of them.
    const levels = surface(slider, {
      defaultValue: [20, 50, 80],
      thumbLabels: ['Low', 'Medium', 'High'],
    });
    expect(levels.reported().value).toEqual([20, 50, 80]);
    expect(levels.run('setValue', [70, 10, 40])).toBe(true);
    expect(levels.reported().value).toEqual([10, 40, 70]);
    expect(levels.run('setValue', [10, 40])).toBe(false);
    expect(levels.reported().value).toEqual([10, 40, 70]);
  });

  it("chooses a list's items by key and reports one value or a list", () => {
    const fruit = surface(listbox, { items: FRUIT });
    expect(fruit.items()).toEqual([
      { value: 'apple', label: 'Apple', isDisabled: false },
      { value: 'banana', label: 'Banana', isDisabled: false },
    ]);
    fruit.run('setValue', 'banana');
    expect(fruit.reported()).toEqual({ value: 'banana', multiple: false });
    const many = surface(listbox, {
      items: FRUIT,
      selectionMode: 'multiple',
    });
    many.run('setValue', ['apple', 'banana']);
    expect(many.reported()).toEqual({
      value: ['apple', 'banana'],
      multiple: true,
    });
    many.run('clear');
    expect(many.reported().value).toEqual([]);
  });

  it('sets a select without opening it', () => {
    const fruit = surface(select, { items: FRUIT });
    fruit.run('setValue', 'apple');
    expect(fruit.reported()).toMatchObject({ open: false, value: 'apple' });
  });

  it("sets a combobox's value and shows its text", () => {
    const fruit = surface(combobox, { items: FRUIT });
    fruit.run('setValue', 'banana');
    expect(fruit.reported()).toMatchObject({
      value: 'banana',
      query: 'Banana',
    });
  });

  it('chooses a tab by key and reports the tab shown', () => {
    const install = surface(tabs, {
      items: [
        { key: 'npm', textValue: 'npm' },
        { key: 'pnpm' },
        { key: 'yarn', isDisabled: true },
      ],
    });
    expect(install.agent.reveals).toBe(true);
    expect(install.agent.isClosed).toBe(true);
    // Without a value, the first tab is shown; its text, else its key.
    expect(install.reported()).toEqual({ value: 'npm' });
    expect(install.items()).toEqual([
      { value: 'npm', label: 'npm', isDisabled: false },
      { value: 'pnpm', label: 'pnpm', isDisabled: false },
      { value: 'yarn', label: 'yarn', isDisabled: true },
    ]);
    expect(install.run('setValue', 'pnpm')).toBe(true);
    expect(install.reported()).toEqual({ value: 'pnpm' });
    expect(install.run('setValue', 'yarn')).toBe(false);
    expect(install.reported()).toEqual({ value: 'pnpm' });
  });

  it("activates a menu's items as a press does", () => {
    const view = [
      {
        key: 'sort',
        selectionMode: 'single',
        items: [
          { key: 'name', textValue: 'Name' },
          { key: 'date', textValue: 'Date' },
        ],
      },
      { key: 'refresh', textValue: 'Refresh' },
      { key: 'delete', textValue: 'Delete', isDisabled: true },
    ];
    const actions: string[] = [];
    const options = surface(menu, {
      items: view,
      defaultOpen: true,
      onAction: (key: string) => actions.push(key),
    });
    expect(options.reported()).toEqual({ open: true, value: [] });
    expect(options.items()).toEqual([
      { value: 'name', label: 'Name', isDisabled: false },
      { value: 'date', label: 'Date', isDisabled: false },
      { value: 'refresh', label: 'Refresh', isDisabled: false },
      { value: 'delete', label: 'Delete', isDisabled: true },
    ]);
    // A radio checks and closes the menu, as a press on it does.
    expect(options.run('activate', 'date')).toBe(true);
    expect(options.reported()).toEqual({ open: false, value: ['date'] });
    expect(options.run('activate', 'refresh')).toBe(true);
    expect(actions).toEqual(['date', 'refresh']);
    expect(options.run('activate', 'delete')).toBe(false);
    expect(options.run('setOpen', true)).not.toBe(false);
    expect(options.reported().open).toBe(true);
    // A list of actions reports no value.
    const list = surface(menuList, { items: FRUIT });
    expect(list.reported()).toEqual({});
    expect(list.run('activate', ['banana'])).toBe(true);
  });

  it('sets the value of a radio group and a checkbox group', () => {
    const plan = surface(radioGroup);
    plan.run('setValue', 'pro');
    expect(plan.reported()).toEqual({ value: 'pro' });
    const channels = surface(checkboxGroup);
    channels.run('setValue', ['email', 'push']);
    expect(channels.reported()).toEqual({ value: ['email', 'push'] });
  });

  it("reads a group's items from its members", () => {
    const plan = surface(radioGroup);
    expect(
      plan.agent.items?.(plan.instance.api, [
        {
          props: { value: 'free' },
          state: {},
          label: 'Free',
          isDisabled: false,
        },
        {
          props: { value: 'pro' },
          state: {},
          label: undefined,
          isDisabled: true,
        },
        { props: {}, state: {}, label: 'No value', isDisabled: false },
      ]),
    ).toEqual([
      { value: 'free', label: 'Free', isDisabled: false },
      { value: 'pro', label: 'pro', isDisabled: true },
    ]);
  });
});
