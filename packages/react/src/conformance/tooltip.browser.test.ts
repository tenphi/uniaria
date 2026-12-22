/** Tooltip's conformance suites against the React adapter. */

import { button } from '@uniaria/core/button';
import { checkbox } from '@uniaria/core/checkbox';
import { combobox } from '@uniaria/core/combobox';
import { dialog } from '@uniaria/core/dialog';
import { listbox } from '@uniaria/core/listbox';
import { popover } from '@uniaria/core/popover';
import { select } from '@uniaria/core/select';
import { toggleSwitch } from '@uniaria/core/switch';
import { textField } from '@uniaria/core/text-field';
import { toggleButton } from '@uniaria/core/toggle-button';
import { tooltip } from '@uniaria/core/tooltip';

import { runComponent } from '../conformance-run';

runComponent(tooltip, [
  button,
  checkbox,
  combobox,
  dialog,
  listbox,
  popover,
  select,
  toggleSwitch,
  textField,
  toggleButton,
]);
