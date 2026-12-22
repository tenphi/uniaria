/** Toolbar's conformance suites against the React adapter. */

import { button } from '@uniaria/core/button';
import { numberField } from '@uniaria/core/number-field';
import { popover } from '@uniaria/core/popover';
import { toggleButton } from '@uniaria/core/toggle-button';
import { toolbar } from '@uniaria/core/toolbar';

import { runComponent } from '../conformance-run';

runComponent(toolbar, [button, numberField, popover, toggleButton]);
