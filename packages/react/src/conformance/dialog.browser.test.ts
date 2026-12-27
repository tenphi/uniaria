/** Dialog's conformance suites against the React adapter. */

import { calendar } from '@uniaria/core/calendar';
import { commandList } from '@uniaria/core/command-list';
import { datePicker } from '@uniaria/core/date-picker';
import { dialog } from '@uniaria/core/dialog';
import { menu } from '@uniaria/core/menu';
import { popover } from '@uniaria/core/popover';

import { runComponent } from '../conformance-run';

runComponent(dialog, [calendar, commandList, datePicker, menu, popover]);
