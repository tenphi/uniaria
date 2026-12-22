/** ToastRegion's conformance suites against the React adapter. */

import { dialog } from '@uniaria/core/dialog';
import { popover } from '@uniaria/core/popover';
import { createToastQueue, toastRegion } from '@uniaria/core/toast-region';

import { runComponent } from '../conformance-run';

runComponent(toastRegion, [dialog, popover], { createToastQueue });
