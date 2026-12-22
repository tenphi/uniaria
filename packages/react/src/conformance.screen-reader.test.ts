/**
 * The conformance scenarios that need a real screen reader, against the
 * React adapter: VoiceOver or NVDA, nightly (vitest.config.ts,
 * `screen-readers`).
 */

import { suites } from '@uniaria/conformance';
import { autocomplete } from '@uniaria/core/autocomplete';
import { button } from '@uniaria/core/button';
import { checkbox } from '@uniaria/core/checkbox';
import { checkboxGroup } from '@uniaria/core/checkbox-group';
import { combobox } from '@uniaria/core/combobox';
import { dialog } from '@uniaria/core/dialog';
import { listbox } from '@uniaria/core/listbox';
import { menu } from '@uniaria/core/menu';
import { numberField } from '@uniaria/core/number-field';
import { popover } from '@uniaria/core/popover';
import { radio } from '@uniaria/core/radio';
import { radioGroup } from '@uniaria/core/radio-group';
import { select } from '@uniaria/core/select';
import { slider } from '@uniaria/core/slider';
import { toggleSwitch } from '@uniaria/core/switch';
import { textField } from '@uniaria/core/text-field';
import { createToastQueue, toastRegion } from '@uniaria/core/toast-region';
import { toggleButton } from '@uniaria/core/toggle-button';
import { tooltip } from '@uniaria/core/tooltip';
import { tree } from '@uniaria/core/tree';
import { runConformance } from '@uniaria/testing/browser';

import { reactAdapter, registerDefinitions } from './conformance-adapter';
import { REACHED } from './conformance-run';

registerDefinitions([
  autocomplete,
  button,
  checkbox,
  checkboxGroup,
  combobox,
  dialog,
  listbox,
  menu,
  numberField,
  popover,
  radio,
  radioGroup,
  select,
  slider,
  toggleSwitch,
  textField,
  toastRegion,
  toggleButton,
  tooltip,
  tree,
]);
runConformance(reactAdapter, suites, {
  phase: REACHED,
  screenReader: true,
  exports: { createToastQueue },
});
