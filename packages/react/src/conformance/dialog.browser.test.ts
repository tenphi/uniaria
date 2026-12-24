/** Dialog's conformance suites against the React adapter. */

import { calendar } from '@uniaria/core/calendar';
import { datePicker } from '@uniaria/core/date-picker';
import { dialog } from '@uniaria/core/dialog';
import { menu } from '@uniaria/core/menu';

import { runComponent } from '../conformance-run';

runComponent(dialog, [calendar, datePicker, menu]);
