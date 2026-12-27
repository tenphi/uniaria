/**
 * The conformance scenarios that need a real screen reader, against the
 * React adapter: VoiceOver or NVDA, nightly (vitest.config.ts,
 * `screen-readers`).
 */

import { suites } from '@uniaria/conformance';
import { autocomplete } from '@uniaria/core/autocomplete';
import { button } from '@uniaria/core/button';
import { calendar } from '@uniaria/core/calendar';
import { checkbox } from '@uniaria/core/checkbox';
import { checkboxGroup } from '@uniaria/core/checkbox-group';
import { colorArea } from '@uniaria/core/color-area';
import { colorChannelField } from '@uniaria/core/color-channel-field';
import { colorField } from '@uniaria/core/color-field';
import { colorPicker } from '@uniaria/core/color-picker';
import { colorSlider } from '@uniaria/core/color-slider';
import { colorSwatchGroup } from '@uniaria/core/color-swatch-group';
import { combobox } from '@uniaria/core/combobox';
import { commandList } from '@uniaria/core/command-list';
import { commandPalette } from '@uniaria/core/command-palette';
import { dateField } from '@uniaria/core/date-field';
import { datePicker } from '@uniaria/core/date-picker';
import { dialog } from '@uniaria/core/dialog';
import { disclosure } from '@uniaria/core/disclosure';
import { disclosureGroup } from '@uniaria/core/disclosure-group';
import { drawer } from '@uniaria/core/drawer';
import { field } from '@uniaria/core/field';
import { fieldset } from '@uniaria/core/fieldset';
import { form } from '@uniaria/core/form';
import { listbox } from '@uniaria/core/listbox';
import { menu } from '@uniaria/core/menu';
import { menuList } from '@uniaria/core/menu-list';
import { numberField } from '@uniaria/core/number-field';
import { fileField } from '@uniaria/core/file-field';
import { oneTimeCodeField } from '@uniaria/core/one-time-code-field';
import { popover } from '@uniaria/core/popover';
import { radio } from '@uniaria/core/radio';
import { radioGroup } from '@uniaria/core/radio-group';
import { rating } from '@uniaria/core/rating';
import { select } from '@uniaria/core/select';
import { slider } from '@uniaria/core/slider';
import { progress } from '@uniaria/core/progress';
import { meter } from '@uniaria/core/meter';
import { splitter } from '@uniaria/core/splitter';
import { toggleSwitch } from '@uniaria/core/switch';
import { tabs } from '@uniaria/core/tabs';
import { tagField } from '@uniaria/core/tag-field';
import { tagGroup } from '@uniaria/core/tag-group';
import { textField } from '@uniaria/core/text-field';
import { timeField } from '@uniaria/core/time-field';
import { createToastQueue, toastRegion } from '@uniaria/core/toast-region';
import { toggleButton } from '@uniaria/core/toggle-button';
import { toolbar } from '@uniaria/core/toolbar';
import { tooltip } from '@uniaria/core/tooltip';
import { tree } from '@uniaria/core/tree';
import { runConformance } from '@uniaria/testing/browser';

import { reactAdapter, registerDefinitions } from './conformance-adapter';
import { phaseOf } from './conformance-run';

registerDefinitions([
  autocomplete,
  button,
  calendar,
  checkbox,
  checkboxGroup,
  colorArea,
  colorChannelField,
  colorField,
  colorPicker,
  colorSlider,
  colorSwatchGroup,
  combobox,
  commandList,
  commandPalette,
  dateField,
  timeField,
  datePicker,
  dialog,
  drawer,
  disclosure,
  disclosureGroup,
  field,
  fieldset,
  form,
  listbox,
  menu,
  menuList,
  numberField,
  fileField,
  oneTimeCodeField,
  popover,
  radio,
  radioGroup,
  rating,
  select,
  slider,
  progress,
  meter,
  splitter,
  tabs,
  tagField,
  tagGroup,
  textField,
  toastRegion,
  toggleButton,
  toggleSwitch,
  toolbar,
  tooltip,
  tree,
]);
for (const suite of suites) {
  runConformance(reactAdapter, [suite], {
    phase: phaseOf(suite),
    screenReader: true,
    exports: { createToastQueue },
  });
}
