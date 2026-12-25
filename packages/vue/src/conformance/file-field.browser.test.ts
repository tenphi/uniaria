/** FileField's conformance suites against the Vue adapter. */

import { fileField, getFileKey } from '@uniaria/core/file-field';

import { runComponent } from '../conformance-run';

runComponent(fileField, [], { getFileKey });
