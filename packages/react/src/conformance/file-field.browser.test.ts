/** FileField's conformance suites against the React adapter. */

import { fileField, getFileKey } from '@uniaria/core/file-field';

import { runComponent } from '../conformance-run';

runComponent(fileField, [], { getFileKey });
