/** RadioGroup's conformance suites against the React adapter. */

import { radio } from '@uniaria/core/radio';
import { radioGroup } from '@uniaria/core/radio-group';

import { runComponent } from '../conformance-run';

runComponent(radioGroup, [radio]);
