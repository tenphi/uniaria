/**
 * Conformance scenarios: one module per component, written from its approved
 * spec before the implementation exists. Each scenario is adapter-agnostic —
 * it mounts through the contract in `@uniaria/testing` and asserts on the
 * DOM, keyboard behavior, focus, events, state and spoken output. Every
 * adapter runs every suite:
 * `runConformance(adapter, suites, { phase })`.
 *
 * See conformance/AGENTS.md before changing anything here.
 */

import { agentConformance } from './agent/agent.conformance';
import { autocompleteConformance } from './autocomplete/autocomplete.conformance';
import { buttonConformance } from './button/button.conformance';
import { buttonItemsConformance } from './button/items.conformance';
import { buttonPendingConformance } from './button/pending.conformance';
import {
  calendarConformance,
  calendarFormConformance,
} from './calendar/calendar.conformance';
import {
  calendarRangeConformance,
  calendarRangeDialogConformance,
  calendarRangeFormConformance,
} from './calendar/calendar-range.conformance';
import { checkboxConformance } from './checkbox/checkbox.conformance';
import { checkboxGroupConformance } from './checkbox-group/checkbox-group.conformance';
import {
  dateFieldConformance,
  dateFieldFormConformance,
} from './date-field/date-field.conformance';
import {
  dateTimeFieldConformance,
  dateTimeFieldFormConformance,
} from './date-field/date-time.conformance';
import {
  datePickerConformance,
  datePickerDialogConformance,
  datePickerFormConformance,
} from './date-picker/date-picker.conformance';
import {
  datePickerFullConformance,
  datePickerFullFormConformance,
} from './date-picker/date-picker-full.conformance';
import { commandListConformance } from './command-list/command-list.conformance';
import { commandListHighlightConformance } from './command-list/highlight.conformance';
import {
  commandListDialogConformance,
  commandListPopoverConformance,
} from './command-list/overlay.conformance';
import { commandListPagesConformance } from './command-list/pages.conformance';
import { commandPaletteConformance } from './command-palette/command-palette.conformance';
import { commandPalettePagesConformance } from './command-palette/pages.conformance';
import { dialogConformance } from './dialog/dialog.conformance';
import { dialogItemsConformance } from './dialog/items.conformance';
import { disclosureConformance } from './disclosure/disclosure.conformance';
import { disclosureGroupConformance } from './disclosure-group/disclosure-group.conformance';
import { meterConformance } from './meter/meter.conformance';
import { progressConformance } from './progress/progress.conformance';
import { drawerConformance } from './drawer/drawer.conformance';
import { drawerKeyboardConformance } from './drawer/keyboard.conformance';
import { drawerSnapPointsConformance } from './drawer/snap-points.conformance';
import { fieldConformance } from './field/field.conformance';
import { fieldsetControlsConformance } from './fieldset/controls.conformance';
import { fieldsetConformance } from './fieldset/fieldset.conformance';
import { formConformance } from './form/form.conformance';
import { listboxConformance } from './listbox/listbox.conformance';
import { listboxItemsConformance } from './listbox/items.conformance';
import { listboxVirtualizationConformance } from './listbox/virtualization.conformance';
import { menuConformance } from './menu/menu.conformance';
import { menuContextConformance } from './menu/context.conformance';
import { menuPendingConformance } from './menu/pending.conformance';
import { menuSubmenuConformance } from './menu/submenu.conformance';
import { menuListConformance } from './menu-list/menu-list.conformance';
import { menuListPendingConformance } from './menu-list/pending.conformance';
import { numberFieldConformance } from './number-field/number-field.conformance';
import {
  oneTimeCodeFieldConformance,
  oneTimeCodeFieldFormConformance,
} from './one-time-code-field/one-time-code-field.conformance';
import {
  fileFieldConformance,
  fileFieldFormConformance,
} from './file-field/file-field.conformance';
import { fileFieldDroppingConformance } from './file-field/dropping.conformance';
import { popoverConformance } from './popover/popover.conformance';
import { popoverInlineConformance } from './popover/inline.conformance';
import { popoverNativeConformance } from './popover/native.conformance';
import { popoverItemsConformance } from './popover/items.conformance';
import { radioGroupConformance } from './radio-group/radio-group.conformance';
import { colorAreaConformance } from './color-area/color-area.conformance';
import { colorChannelFieldConformance } from './color-channel-field/color-channel-field.conformance';
import { colorFieldConformance } from './color-field/color-field.conformance';
import { colorPickerConformance } from './color-picker/color-picker.conformance';
import { colorPickerFormConformance } from './color-picker/form.conformance';
import { colorSliderConformance } from './color-slider/color-slider.conformance';
import { colorSwatchGroupConformance } from './color-swatch-group/color-swatch-group.conformance';
import { ratingConformance } from './rating/rating.conformance';
import { selectConformance } from './select/select.conformance';
import { selectItemsConformance } from './select/items.conformance';
import { sliderConformance } from './slider/slider.conformance';
import { splitterConformance } from './splitter/splitter.conformance';
import { comboboxConformance } from './combobox/combobox.conformance';
import { comboboxItemsConformance } from './combobox/items.conformance';
import { switchConformance } from './switch/switch.conformance';
import { tabsConformance } from './tabs/tabs.conformance';
import {
  tagFieldConformance,
  tagFieldFormConformance,
} from './tag-field/tag-field.conformance';
import { tagFieldClearingConformance } from './tag-field/clearing.conformance';
import { tagFieldSuggestionsConformance } from './tag-field/suggestions.conformance';
import { tagGroupConformance } from './tag-group/tag-group.conformance';
import { textFieldConformance } from './text-field/text-field.conformance';
import {
  timeFieldConformance,
  timeFieldFormConformance,
} from './time-field/time-field.conformance';
import { toastRegionConformance } from './toast-region/toast-region.conformance';
import { toastRegionStackConformance } from './toast-region/stack.conformance';
import { toastRegionSwipeConformance } from './toast-region/swipe.conformance';
import { toggleButtonConformance } from './toggle-button/toggle-button.conformance';
import { toggleButtonItemsConformance } from './toggle-button/items.conformance';
import { tooltipConformance } from './tooltip/tooltip.conformance';
import { tooltipItemsConformance } from './tooltip/items.conformance';
import { toolbarConformance } from './toolbar/toolbar.conformance';
import { treeConformance } from './tree/tree.conformance';
import { treeReorderingConformance } from './tree/reordering.conformance';
import { treeVirtualizationConformance } from './tree/virtualization.conformance';

export {
  agentConformance,
  autocompleteConformance,
  buttonConformance,
  buttonItemsConformance,
  buttonPendingConformance,
  calendarConformance,
  calendarFormConformance,
  calendarRangeConformance,
  calendarRangeDialogConformance,
  calendarRangeFormConformance,
  checkboxConformance,
  checkboxGroupConformance,
  commandListConformance,
  commandListDialogConformance,
  commandListHighlightConformance,
  commandListPopoverConformance,
  commandPaletteConformance,
  dialogConformance,
  dialogItemsConformance,
  disclosureConformance,
  disclosureGroupConformance,
  fieldConformance,
  fieldsetConformance,
  fieldsetControlsConformance,
  formConformance,
  listboxConformance,
  listboxItemsConformance,
  listboxVirtualizationConformance,
  menuConformance,
  menuContextConformance,
  menuListConformance,
  menuListPendingConformance,
  menuPendingConformance,
  menuSubmenuConformance,
  numberFieldConformance,
  popoverConformance,
  popoverInlineConformance,
  popoverItemsConformance,
  popoverNativeConformance,
  radioGroupConformance,
  selectConformance,
  selectItemsConformance,
  sliderConformance,
  comboboxConformance,
  comboboxItemsConformance,
  splitterConformance,
  switchConformance,
  tabsConformance,
  tagFieldConformance,
  tagFieldFormConformance,
  tagFieldClearingConformance,
  tagFieldSuggestionsConformance,
  tagGroupConformance,
  textFieldConformance,
  toggleButtonConformance,
  toggleButtonItemsConformance,
  toolbarConformance,
  tooltipConformance,
  tooltipItemsConformance,
  treeConformance,
  treeReorderingConformance,
};
export type {
  AutocompleteItem,
  AutocompleteProps,
  AutocompleteState,
} from './autocomplete/types';
export type {
  ActionDetails,
  ButtonProps,
  ButtonState,
  PressEvent,
} from './button/types';
export type {
  CalendarDateMatcher,
  CalendarProps,
  CalendarState,
  CalendarValue,
} from './calendar/types';
export type { CheckboxProps, CheckboxState } from './checkbox/types';
export type {
  CheckboxGroupProps,
  CheckboxGroupState,
} from './checkbox-group/types';
export type {
  CommandItem,
  CommandListProps,
  CommandListState,
} from './command-list/types';
export type {
  CommandPaletteProps,
  CommandPaletteState,
} from './command-palette/types';
export type {
  DialogDismissEvent,
  DialogProps,
  DialogState,
} from './dialog/types';
export type { DisclosureProps, DisclosureState } from './disclosure/types';
export type {
  DisclosureGroupProps,
  DisclosureGroupState,
} from './disclosure-group/types';
export type { FieldProps, FieldState } from './field/types';
export type { FieldsetProps, FieldsetState } from './fieldset/types';
export type {
  FormErrors,
  FormFieldState,
  FormFieldStatus,
  FormMessage,
  FormMessageContext,
  FormMessageKey,
  FormMessages,
  FormName,
  FormProps,
  FormState,
  FormSubmitContext,
  FormSubmitFailedDetail,
  FormSubmitResult,
  FormSubmittedDetail,
  FormValidateResult,
  FormValidationTrigger,
  FormValues,
  FormValuesChangeDetail,
} from './form/types';
export type {
  ListboxItem,
  ListboxProps,
  ListboxState,
  VirtualizationProps,
  VirtualizationState,
} from './listbox/types';
export type {
  MenuItem,
  MenuListProps,
  MenuListState,
  MenuProps,
  MenuSelectionMode,
  MenuState,
} from './menu/types';
export type { NumberFieldProps, NumberFieldState } from './number-field/types';
export type {
  PopoverDismissEvent,
  PopoverPositionArea,
  PopoverProps,
  PopoverState,
} from './popover/types';
export type { RadioGroupProps, RadioGroupState } from './radio-group/types';
export type { SelectItem, SelectProps, SelectState } from './select/types';
export type { SliderProps, SliderState, SliderValue } from './slider/types';
export type {
  SplitterLayout,
  SplitterPanel,
  SplitterProps,
  SplitterSize,
  SplitterState,
} from './splitter/types';
export type {
  ComboboxItem,
  ComboboxProps,
  ComboboxState,
} from './combobox/types';
export type { SwitchProps, SwitchState } from './switch/types';
export type { TabsItem, TabsProps, TabsState } from './tabs/types';
export type {
  TagFieldItem,
  TagFieldProps,
  TagFieldRejection,
  TagFieldRejectionReason,
  TagFieldShownRejection,
  TagFieldState,
  TagFieldTag,
} from './tag-field/types';
export type {
  TagGroupItem,
  TagGroupProps,
  TagGroupSelectionMode,
  TagGroupState,
} from './tag-group/types';
export type { TextFieldProps, TextFieldState } from './text-field/types';
export type { TimeFieldProps, TimeFieldState } from './time-field/types';
export type {
  ToggleButtonProps,
  ToggleButtonState,
} from './toggle-button/types';
export type {
  ToolbarOrientation,
  ToolbarProps,
  ToolbarState,
} from './toolbar/types';
export type { TooltipProps, TooltipState } from './tooltip/types';
export type {
  TreeCheckStrategy,
  TreeItem,
  TreeProps,
  TreeReorderDetail,
  TreeReorderMessage,
  TreeReorderRow,
  TreeReorderingProps,
  TreeSelectionMode,
  TreeState,
  TreeVirtualizationProps,
} from './tree/types';

/** Every suite, in roadmap order. */
export const suites = [
  buttonConformance,
  toggleButtonConformance,
  fieldConformance,
  textFieldConformance,
  checkboxConformance,
  checkboxGroupConformance,
  switchConformance,
  radioGroupConformance,
  dialogConformance,
  popoverConformance,
  tooltipConformance,
  numberFieldConformance,
  listboxConformance,
  listboxVirtualizationConformance,
  selectConformance,
  comboboxConformance,
  // The items spec (phase 5), across the components it touches.
  buttonItemsConformance,
  toggleButtonItemsConformance,
  dialogItemsConformance,
  popoverItemsConformance,
  tooltipItemsConformance,
  listboxItemsConformance,
  selectItemsConformance,
  comboboxItemsConformance,
  // The composition spec (phase 6).
  autocompleteConformance,
  // The Form spec (phase 7).
  formConformance,
  // The agent bridge spec (phase 7), across every component.
  ...agentConformance,
  // The inline popover spec (phase 8).
  popoverInlineConformance,
  // The Tabs spec (phase 9).
  tabsConformance,
  // The Slider spec (phase 11).
  sliderConformance,
  // The Splitter spec (phase 11).
  splitterConformance,
  // The Disclosure spec (phase 15).
  disclosureConformance,
  disclosureGroupConformance,
  // The Toolbar spec (phase 16).
  toolbarConformance,
  // The Menu spec (phase 17), its context menus (phase 18) and submenus
  // (phase 19).
  menuListConformance,
  menuConformance,
  menuContextConformance,
  menuSubmenuConformance,
  // The Tree spec (phase 20), its virtualization (phase 22) and reordering
  // (phase 23).
  treeConformance,
  treeVirtualizationConformance,
  treeReorderingConformance,
  // The TagGroup spec (phase 21).
  tagGroupConformance,
  // Pending actions (phase 25, #362): Button, MenuList and Menu.
  buttonPendingConformance,
  menuListPendingConformance,
  menuPendingConformance,
  // The TagField spec, step 1: free-form tags (phase 26), and in a Form.
  tagFieldConformance,
  tagFieldFormConformance,
  // Fieldset, and the fields in a disabled fieldset (phase 27, #362).
  fieldsetConformance,
  // The other controls in a disabled fieldset (phase 28, #362).
  fieldsetControlsConformance,
  // The TagField spec, step 2: suggestions (phase 34).
  tagFieldSuggestionsConformance,
  // Native popover markup (phase 35, #448).
  popoverNativeConformance,
  // The ToastRegion spec, step 1: toasts (phase 36).
  toastRegionConformance,
  // Step 2: swiping (phase 37). Step 3: stacks (phase 38).
  toastRegionSwipeConformance,
  toastRegionStackConformance,
  // The Calendar spec, step 1: dates (phase 42), and in a Form.
  calendarConformance,
  calendarFormConformance,
  // Step 2: ranges, several months and the selects (phase 43).
  calendarRangeConformance,
  calendarRangeFormConformance,
  calendarRangeDialogConformance,
  // The DateField spec, dates (phase 44), and in a Form.
  dateFieldConformance,
  dateFieldFormConformance,
  // The same spec, a date with a time and TimeField (phase 45), and in a Form.
  dateTimeFieldConformance,
  dateTimeFieldFormConformance,
  timeFieldConformance,
  timeFieldFormConformance,
  // The DatePicker spec, one date (phase 46), in a Form and in a Dialog.
  datePickerConformance,
  datePickerFormConformance,
  datePickerDialogConformance,
  // Ranges, times, the clear button and presets (phase 47), and in a Form.
  datePickerFullConformance,
  datePickerFullFormConformance,
  // The CommandPalette spec, step 1: CommandList (phase 48), and in a
  // Dialog and a Popover.
  commandListConformance,
  commandListHighlightConformance,
  commandListDialogConformance,
  commandListPopoverConformance,
  // Step 2: CommandPalette (phase 49).
  commandPaletteConformance,
  // Step 3: pages, in both (phase 50).
  commandListPagesConformance,
  commandPalettePagesConformance,
  // The Drawer spec, step 1: a drawer that drags (phase 51).
  drawerConformance,
  // Step 2: snap points and the handle (phase 53).
  drawerSnapPointsConformance,
  // Step 3: the keyboard on a phone (phase 54).
  drawerKeyboardConformance,
  // The Progress and Meter spec (phase 57).
  progressConformance,
  meterConformance,
  // The TagField spec, step 3: clearing and creating (phase 57).
  tagFieldClearingConformance,
  // The OneTimeCodeField spec (phase 58).
  oneTimeCodeFieldConformance,
  oneTimeCodeFieldFormConformance,
  // The Rating spec (phase 60).
  ratingConformance,
  // The ColorPicker spec, step 1 (phase 71).
  colorAreaConformance,
  colorPickerConformance,
  colorSliderConformance,
  // Step 2: ColorField (phase 73).
  colorFieldConformance,
  // ColorSwatchGroup (phase 74).
  colorSwatchGroupConformance,
  // ColorChannelField (phase 76).
  colorChannelFieldConformance,
  colorPickerFormConformance,
  // The FileField spec, step 1: choosing files (phase 61), and in a Form.
  fileFieldConformance,
  fileFieldFormConformance,
  // Step 2: dropping and pasting (phase 62).
  fileFieldDroppingConformance,
];
