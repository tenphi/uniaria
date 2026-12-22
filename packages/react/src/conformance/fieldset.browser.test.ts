/** Fieldset's conformance suites against the React adapter. */

import { button } from '@uniaria/core/button';
import { checkbox } from '@uniaria/core/checkbox';
import { dialog } from '@uniaria/core/dialog';
import { disclosure } from '@uniaria/core/disclosure';
import { disclosureGroup } from '@uniaria/core/disclosure-group';
import { fieldset } from '@uniaria/core/fieldset';
import { listbox } from '@uniaria/core/listbox';
import { menu } from '@uniaria/core/menu';
import { menuList } from '@uniaria/core/menu-list';
import { popover } from '@uniaria/core/popover';
import { splitter } from '@uniaria/core/splitter';
import { tabs } from '@uniaria/core/tabs';
import { tagGroup } from '@uniaria/core/tag-group';
import { textField } from '@uniaria/core/text-field';
import { toggleButton } from '@uniaria/core/toggle-button';
import { toolbar } from '@uniaria/core/toolbar';
import { tooltip } from '@uniaria/core/tooltip';
import { tree } from '@uniaria/core/tree';

import { runComponent } from '../conformance-run';

runComponent(fieldset, [
  button,
  checkbox,
  dialog,
  disclosure,
  disclosureGroup,
  listbox,
  menu,
  menuList,
  popover,
  splitter,
  tabs,
  tagGroup,
  textField,
  toggleButton,
  toolbar,
  tooltip,
  tree,
]);
