/** Form's conformance suites against the custom-elements adapter. */

import '../calendar';
import '../checkbox';
import '../checkbox-group';
import '../color-channel-field';
import '../color-field';
import '../color-picker';
import '../color-slider';
import '../color-swatch-group';
import '../date-field';
import '../time-field';
import '../date-picker';
import '../dialog';
import '../field';
import '../file-field';
import '../form';
import '../number-field';
import '../one-time-code-field';
import '../radio';
import '../radio-group';
import '../select';
import '../switch';
import '../tag-field';
import '../text-field';
import { runComponent } from '../conformance-run';

runComponent('form');
