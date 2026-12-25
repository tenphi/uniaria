/** FileField's conformance suites against the custom-elements adapter. */

import { getFileKey } from '@uniaria/core/file-field';

import '../file-field';
import { runComponent } from '../conformance-run';

runComponent('file-field', { getFileKey });
