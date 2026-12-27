/** ColorPicker's conformance suites against the custom-elements adapter. */

import '../color-area';
import '../color-channel-field';
import '../color-field';
import '../color-picker';
import '../color-slider';
import '../color-swatch-group';
import { runComponent } from '../conformance-run';

runComponent('color-picker');
