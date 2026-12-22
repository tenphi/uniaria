/** ToastRegion's conformance suites against the custom-elements adapter. */

import { createToastQueue } from '@uniaria/core/toast-region';

import '../dialog';
import '../popover';
import '../toast-region';
import { runComponent } from '../conformance-run';

runComponent('toast-region', { createToastQueue });
