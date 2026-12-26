/** ColorPicker's conformance suites against the React adapter. */

import { colorArea } from '@uniaria/core/color-area';
import { colorField } from '@uniaria/core/color-field';
import { colorPicker } from '@uniaria/core/color-picker';
import { colorSlider } from '@uniaria/core/color-slider';
import { colorSwatchGroup } from '@uniaria/core/color-swatch-group';

import { runComponent } from '../conformance-run';

runComponent(colorPicker, [
  colorArea,
  colorField,
  colorSlider,
  colorSwatchGroup,
]);
