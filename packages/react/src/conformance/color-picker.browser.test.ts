/** ColorPicker's conformance suites against the React adapter. */

import { colorPicker } from '@uniaria/core/color-picker';
import { colorSlider } from '@uniaria/core/color-slider';

import { runComponent } from '../conformance-run';

runComponent(colorPicker, [colorSlider]);
