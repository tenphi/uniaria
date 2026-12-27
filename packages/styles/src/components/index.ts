/**
 * Every component's styles, by the name UniAria writes in `data-uni`. A
 * part outside the root (`data-uni-part="<name>-<part>"`) has its own
 * object in `outside`, keyed by the part's marker name.
 */

import type { Styles } from '@tenphi/tasty';

import { autocompleteStyles } from './autocomplete';
import { buttonExtrasStyles, buttonFrameStyles, buttonStyles } from './button';
import { calendarStyles } from './calendar';
import { dateFieldStyles } from './date-field';
import { timeFieldStyles } from './time-field';
import { datePickerStyles } from './date-picker';
import { checkboxStyles } from './checkbox';
import { checkboxGroupStyles } from './checkbox-group';
import { comboboxStyles } from './combobox';
import {
  dialogStyles,
  dialogTriggerDescriptionStyles,
  dialogTriggerExtrasStyles,
  dialogTriggerFrameStyles,
  dialogTriggerLabelStyles,
  dialogTriggerStyles,
} from './dialog';
import {
  drawerStyles,
  drawerTriggerDescriptionStyles,
  drawerTriggerExtrasStyles,
  drawerTriggerFrameStyles,
  drawerTriggerLabelStyles,
  drawerTriggerStyles,
} from './drawer';
import { disclosureStyles } from './disclosure';
import { disclosureGroupStyles } from './disclosure-group';
import { fieldStyles } from './field';
import { fieldsetStyles } from './fieldset';
import { listboxStyles } from './listbox';
import {
  menuStyles,
  menuTriggerDescriptionStyles,
  menuTriggerExtrasStyles,
  menuTriggerFrameStyles,
  menuTriggerLabelStyles,
  menuTriggerStyles,
} from './menu';
import { commandListStyles } from './command-list';
import {
  commandPaletteStyles,
  commandPaletteTriggerStyles,
} from './command-palette';
import { menuListStyles } from './menu-list';
import { numberFieldStyles } from './number-field';
import { fileFieldStyles } from './file-field';
import { oneTimeCodeFieldStyles } from './one-time-code-field';
import {
  popoverStyles,
  popoverTriggerDescriptionStyles,
  popoverTriggerExtrasStyles,
  popoverTriggerFrameStyles,
  popoverTriggerLabelStyles,
  popoverTriggerStyles,
} from './popover';
import { radioStyles } from './radio';
import { radioGroupStyles } from './radio-group';
import { colorAreaStyles } from './color-area';
import { colorChannelFieldStyles } from './color-channel-field';
import { colorFieldStyles } from './color-field';
import { colorPickerStyles } from './color-picker';
import { colorSliderStyles } from './color-slider';
import { colorSwatchGroupStyles } from './color-swatch-group';
import { ratingStyles } from './rating';
import { selectStyles } from './select';
import { sliderStyles } from './slider';
import { progressStyles } from './progress';
import { meterStyles } from './meter';
import { splitterStyles } from './splitter';
import { switchStyles } from './switch';
import { tabsStyles } from './tabs';
import { tagFieldStyles } from './tag-field';
import { tagGroupStyles } from './tag-group';
import { textFieldStyles } from './text-field';
import {
  toggleButtonExtrasStyles,
  toggleButtonFrameStyles,
  toggleButtonStyles,
} from './toggle-button';
import { toastRegionStyles } from './toast-region';
import { toolbarStyles } from './toolbar';
import { treeStyles } from './tree';
import { tooltipStyles } from './tooltip';

export interface ComponentStyles {
  readonly styles: Styles;
  readonly outside?: Readonly<Record<string, Styles>>;
}

export const COMPONENTS = {
  button: {
    styles: buttonStyles,
    outside: { frame: buttonFrameStyles, extras: buttonExtrasStyles },
  },
  'toggle-button': {
    styles: toggleButtonStyles,
    outside: {
      frame: toggleButtonFrameStyles,
      extras: toggleButtonExtrasStyles,
    },
  },
  checkbox: { styles: checkboxStyles },
  switch: { styles: switchStyles },
  radio: { styles: radioStyles },
  'checkbox-group': { styles: checkboxGroupStyles },
  'radio-group': { styles: radioGroupStyles },
  'color-area': { styles: colorAreaStyles },
  'color-channel-field': { styles: colorChannelFieldStyles },
  'color-field': { styles: colorFieldStyles },
  'color-picker': { styles: colorPickerStyles },
  'color-slider': { styles: colorSliderStyles },
  'color-swatch-group': { styles: colorSwatchGroupStyles },
  rating: { styles: ratingStyles },
  field: { styles: fieldStyles },
  fieldset: { styles: fieldsetStyles },
  'text-field': { styles: textFieldStyles },
  'number-field': { styles: numberFieldStyles },
  'file-field': { styles: fileFieldStyles },
  'one-time-code-field': { styles: oneTimeCodeFieldStyles },
  listbox: { styles: listboxStyles },
  select: { styles: selectStyles },
  autocomplete: { styles: autocompleteStyles },
  combobox: { styles: comboboxStyles },
  dialog: {
    styles: dialogStyles,
    outside: {
      trigger: dialogTriggerStyles,
      'trigger-label': dialogTriggerLabelStyles,
      'trigger-description': dialogTriggerDescriptionStyles,
      'trigger-frame': dialogTriggerFrameStyles,
      'trigger-extras': dialogTriggerExtrasStyles,
    },
  },
  drawer: {
    styles: drawerStyles,
    outside: {
      trigger: drawerTriggerStyles,
      'trigger-label': drawerTriggerLabelStyles,
      'trigger-description': drawerTriggerDescriptionStyles,
      'trigger-frame': drawerTriggerFrameStyles,
      'trigger-extras': drawerTriggerExtrasStyles,
    },
  },
  popover: {
    styles: popoverStyles,
    outside: {
      trigger: popoverTriggerStyles,
      'trigger-label': popoverTriggerLabelStyles,
      'trigger-description': popoverTriggerDescriptionStyles,
      'trigger-frame': popoverTriggerFrameStyles,
      'trigger-extras': popoverTriggerExtrasStyles,
    },
  },
  tooltip: { styles: tooltipStyles },
  tabs: { styles: tabsStyles },
  slider: { styles: sliderStyles },
  progress: { styles: progressStyles },
  meter: { styles: meterStyles },
  splitter: { styles: splitterStyles },
  toolbar: { styles: toolbarStyles },
  disclosure: { styles: disclosureStyles },
  'disclosure-group': { styles: disclosureGroupStyles },
  'menu-list': { styles: menuListStyles },
  'command-list': { styles: commandListStyles },
  'command-palette': {
    styles: commandPaletteStyles,
    outside: { trigger: commandPaletteTriggerStyles },
  },
  menu: {
    styles: menuStyles,
    outside: {
      trigger: menuTriggerStyles,
      'trigger-label': menuTriggerLabelStyles,
      'trigger-description': menuTriggerDescriptionStyles,
      'trigger-frame': menuTriggerFrameStyles,
      'trigger-extras': menuTriggerExtrasStyles,
    },
  },
  'tag-group': { styles: tagGroupStyles },
  'tag-field': { styles: tagFieldStyles },
  tree: { styles: treeStyles },
  'toast-region': { styles: toastRegionStyles },
  calendar: { styles: calendarStyles },
  'date-field': { styles: dateFieldStyles },
  'time-field': { styles: timeFieldStyles },
  'date-picker': { styles: datePickerStyles },
} as const satisfies Record<string, ComponentStyles>;

export type ComponentName = keyof typeof COMPONENTS;

/** A part outside its root, by its marker: `'popover-trigger'`. */
export type OutsidePart = {
  [Name in ComponentName]: (typeof COMPONENTS)[Name] extends {
    readonly outside: infer Parts;
  }
    ? `${Name}-${Extract<keyof Parts, string>}`
    : never;
}[ComponentName];

/** What a style override applies to: a component, or a part outside it. */
export type StylesTarget = ComponentName | OutsidePart;

export const COMPONENT_NAMES = Object.keys(COMPONENTS) as ComponentName[];
