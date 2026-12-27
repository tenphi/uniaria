/** Form's conformance suites against the React adapter. */

import { calendar } from '@uniaria/core/calendar';
import { checkbox } from '@uniaria/core/checkbox';
import { checkboxGroup } from '@uniaria/core/checkbox-group';
import { colorChannelField } from '@uniaria/core/color-channel-field';
import { colorField } from '@uniaria/core/color-field';
import { colorPicker } from '@uniaria/core/color-picker';
import { colorSlider } from '@uniaria/core/color-slider';
import { colorSwatchGroup } from '@uniaria/core/color-swatch-group';
import { dateField } from '@uniaria/core/date-field';
import { timeField } from '@uniaria/core/time-field';
import { datePicker } from '@uniaria/core/date-picker';
import { dialog } from '@uniaria/core/dialog';
import { field } from '@uniaria/core/field';
import { fileField } from '@uniaria/core/file-field';
import { form } from '@uniaria/core/form';
import { numberField } from '@uniaria/core/number-field';
import { oneTimeCodeField } from '@uniaria/core/one-time-code-field';
import { radio } from '@uniaria/core/radio';
import { radioGroup } from '@uniaria/core/radio-group';
import { select } from '@uniaria/core/select';
import { toggleSwitch } from '@uniaria/core/switch';
import { tagField } from '@uniaria/core/tag-field';
import { textField } from '@uniaria/core/text-field';

import { runComponent } from '../conformance-run';

runComponent(form, [
  fileField,
  calendar,
  checkbox,
  checkboxGroup,
  colorChannelField,
  colorField,
  colorPicker,
  colorSlider,
  colorSwatchGroup,
  dateField,
  timeField,
  datePicker,
  dialog,
  field,
  numberField,
  oneTimeCodeField,
  radio,
  radioGroup,
  select,
  toggleSwitch,
  tagField,
  textField,
]);
