/** Dialog's conformance suites against the Vue adapter. */

import { calendar } from '@uniaria/core/calendar';
import { datePicker } from '@uniaria/core/date-picker';
import { dialog } from '@uniaria/core/dialog';

import { runComponent } from '../conformance-run';

runComponent(dialog, [calendar, datePicker]);
