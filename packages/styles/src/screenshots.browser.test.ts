/**
 * Screenshots of every component in every scheme, and in forced colors
 * (spec: Testing → Screenshots): each gallery holds a component's resting
 * states, keyboard focus on the first, or an overlay open. The references
 * are Chromium's on Linux, since every engine and OS renders text its own
 * way (spec: Resolved questions 12), so elsewhere the tests skip.
 * `pnpm -C packages/styles screenshots` makes them in Playwright's Docker
 * image, the Linux CI runs on.
 */

import '@uniaria/elements/autocomplete';
import '@uniaria/elements/button';
import '@uniaria/elements/calendar';
import '@uniaria/elements/checkbox';
import '@uniaria/elements/checkbox-group';
import '@uniaria/elements/combobox';
import '@uniaria/elements/date-field';
import '@uniaria/elements/time-field';
import '@uniaria/elements/date-picker';
import '@uniaria/elements/dialog';
import '@uniaria/elements/drawer';
import '@uniaria/elements/disclosure';
import '@uniaria/elements/disclosure-group';
import '@uniaria/elements/field';
import '@uniaria/elements/fieldset';
import '@uniaria/elements/listbox';
import '@uniaria/elements/menu';
import '@uniaria/elements/command-list';
import '@uniaria/elements/command-palette';
import '@uniaria/elements/menu-list';
import '@uniaria/elements/number-field';
import '@uniaria/elements/popover';
import '@uniaria/elements/radio';
import '@uniaria/elements/radio-group';
import '@uniaria/elements/select';
import '@uniaria/elements/meter';
import '@uniaria/elements/file-field';
import '@uniaria/elements/one-time-code-field';
import '@uniaria/elements/progress';
import '@uniaria/elements/color-area';
import '@uniaria/elements/color-channel-field';
import '@uniaria/elements/color-field';
import '@uniaria/elements/color-picker';
import '@uniaria/elements/color-slider';
import '@uniaria/elements/color-swatch-group';
import '@uniaria/elements/rating';
import '@uniaria/elements/slider';
import '@uniaria/elements/splitter';
import '@uniaria/elements/switch';
import '@uniaria/elements/tabs';
import '@uniaria/elements/tag-field';
import '@uniaria/elements/tag-group';
import '@uniaria/elements/text-field';
import '@uniaria/elements/toast-region';
import '@uniaria/elements/toggle-button';
import '@uniaria/elements/toolbar';
import '@uniaria/elements/tooltip';
import '@uniaria/elements/tree';

import { createToastQueue } from '@uniaria/core/toast-region';
import type { Toast, ToastOptions } from '@uniaria/core/toast-region';
import { emulateMedia, pointer } from '@uniaria/testing/browser';
import type { MediaFeatures } from '@uniaria/testing/browser';
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { page as browserPage, server } from 'vitest/browser';

import { addStyle } from './testing/browser';
import {
  flags,
  page,
  settle,
  setUpPage,
  tabInto,
  unmount,
} from './testing/harness';

const isReference =
  server.browser === 'chromium' && server.platform === 'linux';

interface Gallery {
  readonly name: string;
  /** The cases, each a cell of the grid. */
  readonly html: string;
  /** The grid's columns. */
  readonly columns?: number;
  /** Keyboard focus on the first case, for its focus ring. */
  readonly isFocused?: boolean;
  /**
   * `grid` by default; `popup`, a box with room below the first case for
   * its popup; `centered`, a box with the case in its middle, for an
   * overlay above or below it; `page`, the viewport, for a modal dialog.
   */
  readonly layout?: 'grid' | 'popup' | 'centered' | 'page';
  /**
   * The id of an overlay to open once the page has settled, as a submenu
   * opens from its menu once that one shows.
   */
  readonly opens?: string;
  /** The toasts a region in the page shows, the newest last. */
  readonly toasts?: readonly ToastOptions[];
  /**
   * The page's direction, which the logical sides an overlay opens on
   * follow (an `inline-end` submenu), as the top layer's do in CSS.
   */
  readonly dir?: 'rtl';
}

const BUTTON_VARIANTS = ['secondary', 'primary', 'quiet', 'danger'] as const;

const button = (variant: string, isDisabled: boolean) =>
  `<uni-button${flags({ disabled: isDisabled })}><button data-uni="button"${
    variant === 'secondary' ? '' : ` data-variant="${variant}"`
  }>${variant[0]?.toUpperCase()}${variant.slice(1)}</button></uni-button>`;

const toggleButton = (
  label: string,
  props: { variant?: string; isSelected?: boolean; isDisabled?: boolean },
) =>
  `<uni-toggle-button${flags({
    'default-selected': props.isSelected,
    disabled: props.isDisabled,
  })}><button data-uni="toggle-button"${
    props.variant ? ` data-variant="${props.variant}"` : ''
  }>${label}</button></uni-toggle-button>`;

interface CheckProps {
  readonly isSelected?: boolean;
  readonly isIndeterminate?: boolean;
  readonly isDisabled?: boolean;
  readonly isInvalid?: boolean;
  readonly isReadOnly?: boolean;
  readonly description?: string;
}

const checkFlags = (props: CheckProps) =>
  flags({
    'default-selected': props.isSelected,
    indeterminate: props.isIndeterminate,
    disabled: props.isDisabled,
    invalid: props.isInvalid,
    readonly: props.isReadOnly,
  });

const description = (text?: string) =>
  text ? `<p data-element="Description">${text}</p>` : '';

const checkbox = (label: string, props: CheckProps = {}) => `
  <uni-checkbox${checkFlags(props)}>
    <div data-uni="checkbox">
      <label data-element="Wrapper">
        <input data-element="Input" type="checkbox" />
        <span data-element="Indicator"></span>
        <span data-element="Label">${label}</span>
      </label>
      ${description(props.description)}
      <p data-element="Error">You must accept the terms.</p>
    </div>
  </uni-checkbox>`;

const toggleSwitch = (label: string, props: CheckProps = {}) => `
  <uni-switch${checkFlags(props)}>
    <div data-uni="switch">
      <label data-element="Wrapper">
        <input data-element="Input" type="checkbox" />
        <span data-element="Indicator"><span data-element="Thumb"></span></span>
        <span data-element="Label">${label}</span>
      </label>
      ${description(props.description)}
      <p data-element="Error">Turn it on to continue.</p>
    </div>
  </uni-switch>`;

interface GroupProps {
  /** The group's name: native radios with one name are one group. */
  readonly name: string;
  readonly selected?: string;
  readonly isDisabled?: boolean;
  readonly isInvalid?: boolean;
  readonly isHorizontal?: boolean;
}

const PLANS = [
  ['free', 'Free'],
  ['pro', 'Pro'],
  ['team', 'Team'],
] as const;

/** A group's own parts around its items. */
const group = (kind: string, items: string, orientation: string) => `
  <div data-uni="${kind}"${orientation}>
    <span data-element="Label">Plan</span>
    ${items}
    <p data-element="Description">Billed monthly.</p>
    <p data-element="Error">Pick a plan.</p>
  </div>`;

const radioGroup = (props: GroupProps) => {
  const items = PLANS.map(
    ([value, label]) => `
      <uni-radio value="${value}">
        <label data-uni="radio">
          <input data-element="Input" type="radio"${flags({ checked: props.selected === value })} />
          <span data-element="Indicator"></span>
          <span data-element="Label">${label}</span>
        </label>
      </uni-radio>`,
  ).join('');
  const orientation = props.isHorizontal ? ' orientation="horizontal"' : '';
  return `
    <uni-radio-group name="${props.name}"${orientation}${flags({
      disabled: props.isDisabled,
      invalid: props.isInvalid,
      'data-wide': props.isHorizontal,
    })}>${group('radio-group', items, '')}</uni-radio-group>`;
};

const checkboxGroup = (props: GroupProps) => {
  const items = PLANS.map(
    ([value, label]) => `
      <uni-checkbox value="${value}">
        <label data-uni="checkbox">
          <input data-element="Input" type="checkbox"${flags({ checked: props.selected === value })} />
          <span data-element="Indicator"></span>
          <span data-element="Label">${label}</span>
        </label>
      </uni-checkbox>`,
  ).join('');
  // UniAria writes no orientation on a checkbox group: the consumer does.
  const orientation = props.isHorizontal
    ? ' data-orientation="horizontal"'
    : '';
  return `
    <uni-checkbox-group name="${props.name}"${flags({
      disabled: props.isDisabled,
      invalid: props.isInvalid,
      'data-wide': props.isHorizontal,
    })}>${group('checkbox-group', items, orientation)}</uni-checkbox-group>`;
};

interface FieldProps {
  readonly value?: string;
  readonly placeholder?: string;
  readonly isDisabled?: boolean;
  readonly isInvalid?: boolean;
  readonly isReadOnly?: boolean;
  /** A clear button in the box, shown while there is text. */
  readonly hasClear?: boolean;
}

const fieldFlags = (props: FieldProps) =>
  flags({
    disabled: props.isDisabled,
    invalid: props.isInvalid,
    readonly: props.isReadOnly,
  });

const value = (text?: string) =>
  text === undefined ? '' : ` default-value="${text}"`;

const field = (props: FieldProps = {}) => `
  <uni-field${fieldFlags(props)}>
    <div data-uni="field">
      <label data-element="Label">Email</label>
      <input data-element="Control" type="email" value="${props.value ?? ''}"${flags({ disabled: props.isDisabled })} />
      <p data-element="Description">We send the receipt here.</p>
      <p data-element="Error">Enter your email.</p>
    </div>
  </uni-field>`;

// The `@` is the consumer's own prefix, beside the input in the box.
const textField = (props: FieldProps = {}) => `
  <uni-text-field${value(props.value)}${fieldFlags(props)}>
    <div data-uni="text-field">
      <label data-element="Label">Username</label>
      <div data-element="Wrapper">
        <span aria-hidden="true">@</span>
        <input data-element="Input" placeholder="${props.placeholder ?? ''}" />${
          props.hasClear
            ? '<button data-element="Clear" aria-label="Clear">×</button>'
            : ''
        }
      </div>
      <p data-element="Description">Letters, digits and underscores.</p>
      <p data-element="Error">Use only letters, digits and underscores.</p>
    </div>
  </uni-text-field>`;

// A set of two text fields under a legend, with a description.
const fieldset = (props: { readonly isDisabled?: boolean } = {}) => `
  <uni-fieldset${flags({ disabled: props.isDisabled })}>
    <fieldset data-uni="fieldset" style="inline-size: 288px">
      <legend data-element="Legend">Shipping address</legend>
      <p data-element="Description">Where we send your order.</p>${[
        'Street',
        'City',
      ]
        .map(
          (label) => `
      <uni-text-field>
        <div data-uni="text-field">
          <label data-element="Label">${label}</label>
          <div data-element="Wrapper"><input data-element="Input" /></div>
        </div>
      </uni-text-field>`,
        )
        .join('')}
    </fieldset>
  </uni-fieldset>`;

const numberField = (props: FieldProps & { minValue?: number } = {}) => `
  <uni-number-field${value(props.value)}${
    props.minValue === undefined ? '' : ` min-value="${props.minValue}"`
  }${fieldFlags(props)}>
    <div data-uni="number-field">
      <label data-element="Label">Quantity</label>
      <div data-element="Wrapper">
        <button data-element="Decrement">−</button>
        <input data-element="Input" />
        <button data-element="Increment">+</button>
      </div>
      <p data-element="Description">Up to 10 per order.</p>
      <p data-element="Error">Order at least one.</p>
    </div>
  </uni-number-field>`;

const OPTIONS = `
  <div data-element="Option" data-key="apple">Apple</div>
  <div data-element="Option" data-key="banana">Banana</div>
  <div data-element="Option" data-key="cherry">Cherry</div>
  <div data-element="Group" data-key="citrus">
    <span data-element="GroupLabel" data-key="citrus">Citrus</span>
    <div data-element="Option" data-key="lemon">Lemon</div>
    <div data-element="Option" data-key="lime">Lime</div>
  </div>
  <div data-element="Option" data-key="mango">Mango</div>`;

interface PickerProps {
  readonly value?: readonly string[];
  readonly isOpen?: boolean;
  readonly isDisabled?: boolean;
  readonly isInvalid?: boolean;
  readonly isMultiple?: boolean;
  readonly isEmpty?: boolean;
}

// A value is an array, which no attribute holds: `data-value` stands in
// for the property, which the test sets before the element connects.
const pickerAttributes = (props: PickerProps) =>
  `${props.value ? ` data-value='${JSON.stringify(props.value)}'` : ''}${
    props.isMultiple ? ' selection-mode="multiple"' : ''
  } disabled-keys='["cherry"]'${flags({
    'default-open': props.isOpen,
    disabled: props.isDisabled,
    invalid: props.isInvalid,
  })}`;

const listbox = (props: PickerProps = {}) => `
  <uni-listbox${pickerAttributes(props)}>
    <div data-uni="listbox">
      <span data-element="Label">Fruit</span>
      <div data-element="List">${props.isEmpty ? '' : OPTIONS}</div>
      <p data-element="Empty">No fruit</p>
    </div>
  </uni-listbox>`;

interface TagGroupProps {
  readonly value?: readonly string[];
  readonly isRemovable?: boolean;
  readonly isDisabled?: boolean;
  readonly isInvalid?: boolean;
  readonly isEmpty?: boolean;
}

const TAGS = [
  ['apple', 'Apple'],
  ['banana', 'Banana'],
  ['cherry', 'Cherry'],
  ['lemon', 'Lemon'],
] as const;

// Tags, selectable with a value, removable with a label and a remove
// button each; Cherry is disabled.
const tagGroup = (props: TagGroupProps = {}) => `
  <uni-tag-group${
    props.value
      ? ` selection-mode="multiple" data-value='${JSON.stringify(props.value)}'`
      : ''
  } disabled-keys='["cherry"]'${flags({
    'allows-removing': props.isRemovable,
    disabled: props.isDisabled,
    invalid: props.isInvalid,
  })}>
    <div data-uni="tag-group" style="inline-size: 320px">
      <span data-element="Label">Fruit</span>
      <div data-element="List">${
        props.isEmpty
          ? ''
          : TAGS.map(
              ([key, text]) => `
        <div data-element="Tag" data-key="${key}">
          <div data-element="TagCell" data-key="${key}">${
            props.isRemovable
              ? `
            <span data-element="TagLabel" data-key="${key}">${text}</span>
            <button data-element="TagRemove" data-key="${key}">×</button>`
              : text
          }
          </div>
        </div>`,
            ).join('')
      }
      </div>
      <p data-element="Empty">No fruit</p>
      <p data-element="Error">Pick at most two.</p>
    </div>
  </uni-tag-group>`;

interface TagFieldProps {
  /** The values, as the tags in the markup the element adopts them from. */
  readonly value?: readonly string[];
  /** The tag list inside the wrapper, before the input. */
  readonly isInside?: boolean;
  /** Values `validateTag` refuses, which takes a function: `data-refused`. */
  readonly refused?: readonly string[];
  /** Values the user can't remove (`disabledKeys`). */
  readonly locked?: readonly string[];
  readonly isDisabled?: boolean;
  readonly isInvalid?: boolean;
  /** Suggestions, open on mount. */
  readonly isOpen?: boolean;
  /** Typed text, with the clear button and the create option. */
  readonly text?: string;
}

const json = (name: string, keys?: readonly string[]) =>
  keys ? ` ${name}='${JSON.stringify(keys)}'` : '';

const tags = (keys: readonly string[]) =>
  keys
    .map(
      (key) => `
        <div data-element="Tag" data-key="${key}">
          <div data-element="TagCell" data-key="${key}">
            <span data-element="TagLabel" data-key="${key}">${key[0]?.toUpperCase()}${key.slice(1)}</span>
            <button data-element="TagRemove" data-key="${key}">×</button>
          </div>
        </div>`,
    )
    .join('');

const tagField = (props: TagFieldProps = {}) => {
  const tagList = `
      <div data-element="TagList">${tags(props.value ?? [])}
      </div>`;
  return `
  <uni-tag-field${json('disabled-keys', props.locked)}${json(
    'data-refused',
    props.refused,
  )}${flags({
    'has-suggestions': props.isOpen,
    'allows-custom-value': props.text !== undefined,
    'default-open': props.isOpen,
    disabled: props.isDisabled,
    invalid: props.isInvalid,
  })}>
    <div data-uni="tag-field" style="inline-size: 288px">
      <label data-element="Label">Fruit</label>
      <div data-element="Wrapper">${props.isInside ? tagList : ''}
        <input data-element="Input" placeholder="Add a fruit"${
          props.text ? ` value="${props.text}"` : ''
        } />${props.text ? `<button data-element="Clear">×</button>` : ''}${
          props.isOpen ? '<button data-element="Button"></button>' : ''
        }
      </div>${props.isInside ? '' : tagList}${
        props.isOpen
          ? `
      <div data-element="Popover">
        <div data-element="List">${
          // Two options, so the create option is in view.
          props.text
            ? `
          <div data-element="Option" data-key="apple">Apple</div>
          <div data-element="Option" data-key="banana">Banana</div>
          <div data-element="Create"></div>`
            : OPTIONS
        }</div>
        <p data-element="Empty">No fruit matches.</p>
      </div>`
          : ''
      }
      <p data-element="Description">Press Enter after each fruit.</p>
      <p data-element="Error">Use fruit names only.</p>
    </div>
  </uni-tag-field>`;
};

// Menu items: an action with its shortcut, one with a description, a
// link, a separator (the consumer's `<hr>`) and a disabled item.
const MENU_ITEMS = `
  <div data-element="Item" data-key="rename" data-shortcut="F2">
    <span data-element="ItemLabel" data-key="rename">Rename</span>
    <kbd data-element="ItemShortcut" data-key="rename">F2</kbd>
  </div>
  <div data-element="Item" data-key="duplicate">
    <span data-element="ItemLabel" data-key="duplicate">Duplicate</span>
    <span data-element="ItemDescription" data-key="duplicate">Makes a copy</span>
  </div>
  <a data-element="Item" data-key="docs" data-href="#docs">Docs</a>
  <hr />
  <div data-element="Item" data-key="delete">Delete</div>`;

const menuList = (props: { isRadio?: boolean; isDisabled?: boolean } = {}) => `
  <uni-menu-list${flags({ disabled: props.isDisabled })}${
    props.isRadio
      ? ` selection-mode="single" data-value='["date"]'`
      : ` disabled-keys='["delete"]'`
  }>
    <div data-uni="menu-list" aria-label="Actions" style="inline-size: 200px">${
      props.isRadio
        ? `
      <div data-element="Item" data-key="name">Name</div>
      <div data-element="Item" data-key="date">Date</div>
      <div data-element="Item" data-key="size">Size</div>`
        : MENU_ITEMS
    }
    </div>
  </uni-menu-list>`;

// Commands under a search field: the highlighted one, a match marked, links,
// a disabled one, and nothing that matches.
const commandList = (
  props: { text?: string; isDisabled?: boolean; isGrouped?: boolean } = {},
) => `
  <uni-command-list disabled-keys='["delete"]'${flags({
    disabled: props.isDisabled,
  })}>
    <div data-uni="command-list" style="inline-size: 144px">
      <label data-element="Label">Commands</label>
      <input data-element="Input" type="search" placeholder="Search" value="${props.text ?? ''}" />
      <div data-element="List">${
        props.isGrouped
          ? `
        <div data-element="Group" data-key="file">
          <span data-element="GroupLabel" data-key="file">File</span>
          <div data-element="Item" data-key="open"><span data-element="ItemText" data-key="open">Open</span></div>
          <div data-element="Item" data-key="close"><span data-element="ItemText" data-key="close">Cl<mark>o</mark>se</span></div>
        </div>`
          : MENU_ITEMS
      }
      </div>
      <p data-element="Empty">No commands match.</p>
    </div>
  </uni-command-list>`;

// Its field in the box with the back button, on a page and before one.
const pagedCommandList = (page = '') => `
  <uni-command-list${page && ` default-page="${page}"`} disabled-keys='["move"]'>
    <div data-uni="command-list" style="inline-size: 200px">
      <label data-element="Label">Commands</label>
      <div data-element="Wrapper">
        <button data-element="Back" aria-label="Back">←</button>
        <input data-element="Input" type="search" placeholder="Search" />
      </div>
      <div data-element="List">
        <div data-element="Item" data-key="new">New file</div>
        <div data-element="Item" data-key="theme">Change theme</div>
        <div data-element="Item" data-key="move">Move to</div>
        <div data-element="Page" data-key="theme">
          <div data-element="Item" data-key="light">Light</div>
          <div data-element="Item" data-key="dark">Dark</div>
        </div>
        <div data-element="Page" data-key="move">
          <div data-element="Item" data-key="inbox">Inbox</div>
        </div>
      </div>
    </div>
  </uni-command-list>`;

const submenu = (id: string, labels: readonly string[]) => `
  <uni-menu id="${id}">
    <div data-uni="menu">
      <div data-element="List">${labels
        .map(
          (label) => `
        <div data-element="Item" data-key="${label.toLowerCase().replace(' ', '-')}">${label}</div>`,
        )
        .join('')}
      </div>
    </div>
  </uni-menu>`;

// A menu open on Share's submenu: Share keeps its fill and its chevron
// points at the submenu; Move's submenu is closed, and disabled Archive
// shows no chevron, since a disabled item doesn't say it has one.
const menuWithSubmenus = (id: string) => `
  <uni-menu default-open disabled-keys='["archive"]'>
    <button data-uni-part="menu-trigger">File</button>
    <div data-uni="menu">
      <div data-element="List">
        <div data-element="Item" data-key="rename">Rename</div>
        <div data-element="Item" data-key="share">
          <span data-element="ItemLabel" data-key="share">Share</span>
          ${submenu(id, ['Email', 'Copy link'])}
        </div>
        <div data-element="Item" data-key="move">
          <span data-element="ItemLabel" data-key="move">Move to</span>
          ${submenu(`${id}-move`, ['Inbox', 'Archive'])}
        </div>
        <div data-element="Item" data-key="archive">
          <span data-element="ItemLabel" data-key="archive">Archive in</span>
          ${submenu(`${id}-archive`, ['2025', '2026'])}
        </div>
        <hr />
        <div data-element="Item" data-key="delete">Delete</div>
      </div>
    </div>
  </uni-menu>`;

const select = (props: PickerProps = {}) => `
  <uni-select placeholder="Pick a fruit"${pickerAttributes(props)}>
    <div data-uni="select">
      <span data-element="Label">Fruit</span>
      <button data-element="Trigger"><span data-element="Value"></span></button>
      <div data-element="Popover">
        <div data-element="List">${OPTIONS}</div>
      </div>
      <p data-element="Error">Pick a fruit.</p>
    </div>
  </uni-select>`;

/**
 * The options, each text an `optionText` part with the letters that match
 * `text` marked, as `matchSegments()` cuts them.
 */
const markedOptions = (text: string) =>
  OPTIONS.replaceAll(
    /(<div data-element="Option" data-key="(\w+)">)(\w+)</g,
    (_, open: string, key: string, label: string) =>
      `${open}<span data-element="OptionText" data-key="${key}">${label.replaceAll(
        new RegExp(`(${text})`, 'gi'),
        '<mark>$1</mark>',
      )}</span><`,
  );

// The input's `value` seeds the text, which filters the list from the start.
const autocomplete = (props: PickerProps & { readonly text?: string } = {}) => `
  <uni-autocomplete${pickerAttributes(props)}>
    <div data-uni="autocomplete" style="inline-size: 140px">
      <label data-element="Label">Fruit</label>
      <input data-element="Input" type="search" placeholder="Search" value="${props.text ?? ''}" />
      <div data-element="List">${props.text ? markedOptions(props.text) : OPTIONS}</div>
      <p data-element="Empty">No fruit matches.</p>
    </div>
  </uni-autocomplete>`;

const combobox = (props: PickerProps = {}) => `
  <uni-combobox${pickerAttributes(props)}>
    <div data-uni="combobox">
      <label data-element="Label">Fruit</label>
      <div data-element="Wrapper">
        <input data-element="Input" placeholder="Type to search" />
        <button data-element="Button"></button>
      </div>
      <div data-element="Popover">
        <div data-element="List">${OPTIONS}</div>
        <p data-element="Empty">No fruit matches.</p>
      </div>
      <p data-element="Error">Pick a fruit.</p>
    </div>
  </uni-combobox>`;

/** A ring, drawn in the text color: the icon before a label. */
const ICON =
  '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.5" /></svg>';

interface ItemProps {
  readonly variant?: string;
  readonly description?: string;
  readonly hint?: string;
  readonly hasIcon?: boolean;
  readonly isDisabled?: boolean;
  readonly isSelected?: boolean;
  readonly width?: number;
}

const variantAttribute = (variant?: string) =>
  variant ? ` data-variant="${variant}"` : '';

const widthStyle = (width?: number) =>
  width ? ` style="inline-size: ${width}px"` : '';

/** A label, and what goes around it. */
const itemContent = (
  label: string,
  props: ItemProps,
  parts = ['Label', 'Description'],
) =>
  `${props.hasIcon ? ICON : ''}<span data-element="${parts[0]}">${label}</span>${
    props.description
      ? `<span data-element="${parts[1]}">${props.description}</span>`
      : ''
  }${props.hint ? `<span>${props.hint}</span>` : ''}`;

const itemButton = (label: string, props: ItemProps = {}) =>
  `<uni-button${flags({ disabled: props.isDisabled })}><button data-uni="button"${variantAttribute(
    props.variant,
  )}${widthStyle(props.width)}>${itemContent(label, props)}</button></uni-button>`;

/** A quiet "×" that clears the item, and a count before it. */
const EXTRAS = (label: string, isDisabled?: boolean) =>
  `<span>3</span><uni-button${flags({ disabled: isDisabled })}><button data-uni="button" data-variant="quiet" aria-label="Clear ${label}">×</button></uni-button>`;

const framedButton = (label: string, props: ItemProps = {}) => `
  <uni-button${flags({ disabled: props.isDisabled })}>
    <div data-uni-part="button-frame" style="inline-size: 200px">
      <button data-uni="button"${variantAttribute(props.variant)}>${itemContent(label, props)}</button>
      <span data-uni-part="button-extras">${EXTRAS(label, props.isDisabled)}</span>
    </div>
  </uni-button>`;

const framedToggleButton = (label: string, props: ItemProps = {}) => `
  <uni-toggle-button${flags({ 'default-selected': props.isSelected })}>
    <div data-uni-part="toggle-button-frame" style="inline-size: 200px">
      <button data-uni="toggle-button"${variantAttribute(props.variant)}>${itemContent(label, props)}</button>
      <span data-uni-part="toggle-button-extras">${EXTRAS(label)}</span>
    </div>
  </uni-toggle-button>`;

const framedPopoverTrigger = (label: string, props: ItemProps = {}) => `
  <uni-popover>
    <div data-uni-part="popover-trigger-frame" style="inline-size: 200px">
      <button data-uni-part="popover-trigger">${itemContent(label, props, [
        'popover-trigger-label',
        'popover-trigger-description',
      ]).replaceAll('data-element=', 'data-uni-part=')}</button>
      <span data-uni-part="popover-trigger-extras">${EXTRAS(label)}</span>
    </div>
    <div data-uni="popover"><p data-element="Description">Pick a fruit.</p></div>
  </uni-popover>`;

const framedSelect = (props: PickerProps = {}) => `
  <uni-select placeholder="Pick a fruit"${pickerAttributes(props)}>
    <div data-uni="select" style="inline-size: 200px">
      <span data-element="Label">Fruit</span>
      <div data-element="TriggerFrame">
        <button data-element="Trigger"><span data-element="Value"></span></button>
        <span data-element="TriggerExtras">${EXTRAS('Fruit')}</span>
      </div>
      <div data-element="Popover">
        <div data-element="List">${OPTIONS}</div>
      </div>
    </div>
  </uni-select>`;

/** Options with labels, descriptions, extras and an icon. */
const ITEM_OPTIONS = `
  <div data-element="Option" data-key="apple">
    <span data-element="OptionLabel" data-key="apple">Apple</span>
    <span data-element="OptionDescription" data-key="apple">Red and sweet</span>
    <span data-element="OptionExtras" data-key="apple" aria-hidden="true">New</span>
  </div>
  <div data-element="Option" data-key="banana">
    <span data-element="OptionLabel" data-key="banana">Banana</span>
    <span data-element="OptionExtras" data-key="banana">12</span>
  </div>
  <div data-element="Option" data-key="cherry">Cherry, with a name too long to fit</div>
  <div data-element="Option" data-key="lemon">
    ${ICON}
    <span data-element="OptionLabel" data-key="lemon">Lemon, with a name too long to fit</span>
    <span data-element="OptionExtras" data-key="lemon">4</span>
  </div>`;

const itemListbox = (props: PickerProps = {}) => `
  <uni-listbox${pickerAttributes(props)}>
    <div data-uni="listbox" style="inline-size: 220px">
      <span data-element="Label">Fruit</span>
      <div data-element="List">${ITEM_OPTIONS}</div>
    </div>
  </uni-listbox>`;

/**
 * A tree's row: a branch has a toggle, a checkable tree a checkbox on
 * every row.
 */
const treeRow = (
  key: string,
  label: string,
  level: number,
  props: {
    isBranch?: boolean;
    isCheckable?: boolean;
    description?: string;
  } = {},
) => `
      <div data-element="Item" data-key="${key}" data-level="${level}">${
        props.isBranch
          ? `<span data-element="ItemToggle" data-key="${key}"></span>`
          : ''
      }${
        props.isCheckable
          ? `<span data-element="ItemCheckbox" data-key="${key}"></span>`
          : ''
      }<span data-element="ItemLabel" data-key="${key}">${label}</span>${
        props.description
          ? `<span data-element="ItemDescription" data-key="${key}">${props.description}</span>`
          : ''
      }</div>`;

const tree = (
  props: {
    isCheckable?: boolean;
    isDisabled?: boolean;
    isRtl?: boolean;
    value?: readonly string[];
  } = {},
) => {
  const { isCheckable } = props;
  return `
  <uni-tree default-expanded-keys='["docs", "src"]' disabled-keys='["notes"]'${
    isCheckable ? ' checkable' : ' selection-mode="single"'
  }${flags({ disabled: props.isDisabled })}${
    props.value ? ` data-value='${JSON.stringify(props.value)}'` : ''
  }>
    <div data-uni="tree" aria-label="Files" style="inline-size: 200px"${
      props.isRtl ? ' dir="rtl"' : ''
    }>${[
      treeRow('docs', 'Docs', 1, { isBranch: true, isCheckable }),
      treeRow('guide', 'Guide', 2, { isCheckable, description: 'Start here' }),
      treeRow('src', 'Source', 2, { isBranch: true, isCheckable }),
      treeRow('index', 'index.ts', 3, { isCheckable }),
      treeRow('tree', 'A file with a name too long to fit.ts', 3, {
        isCheckable,
      }),
      treeRow('notes', 'Notes', 2, { isCheckable }),
      treeRow('tests', 'Tests', 1, { isBranch: true, isCheckable }),
      treeRow('unit', 'unit.test.ts', 2, { isCheckable }),
      treeRow('readme', 'Readme', 1, { isCheckable }),
    ].join('')}
    </div>
  </uni-tree>`;
};

// A navigation tree: links, the current page's among them.
const navigationTree = `
  <uni-tree default-expanded-keys='["guides"]' current-key="install">
    <div data-uni="tree" aria-label="Pages" style="inline-size: 200px">${(
      [
        ['home', 'Home', 1],
        ['guides', 'Guides', 1],
        ['install', 'Installing', 2],
        ['styling', 'Styling', 2],
        ['api', 'API', 1],
        ['core', 'Core', 2],
      ] as const
    )
      .map(
        ([key, label, level], index, rows) => `
      <a data-element="Item" data-key="${key}" data-level="${level}" data-href="#${key}">${
        (rows[index + 1]?.[2] ?? 0) > level
          ? `<span data-element="ItemToggle" data-key="${key}"></span>`
          : ''
      }<span data-element="ItemLabel" data-key="${key}">${label}</span></a>`,
      )
      .join('')}
    </div>
  </uni-tree>`;

interface SliderProps {
  readonly value: string;
  readonly isRange?: boolean;
  readonly isVertical?: boolean;
  readonly isDisabled?: boolean;
  readonly isInvalid?: boolean;
  readonly isReadOnly?: boolean;
}

// A horizontal track stretches to its root, so the root takes a width.
const slider = (label: string, props: SliderProps) => `
  <uni-slider default-value="${props.value}"${
    props.isRange ? ' max-value="1000" step="10"' : ''
  }${props.isVertical ? ' orientation="vertical"' : ''}${flags({
    disabled: props.isDisabled,
    invalid: props.isInvalid,
    readonly: props.isReadOnly,
  })}>
    <div data-uni="slider"${props.isVertical ? '' : ' style="inline-size: 240px"'}>
      <span data-element="Label">${label}</span>
      <output data-element="Output"></output>
      <div data-element="Track">
        <div data-element="Fill"></div>
        <div data-element="Thumb"><input data-element="Input" type="range" /></div>${
          props.isRange
            ? `
        <div data-element="EndThumb"><input data-element="EndInput" type="range" /></div>`
            : ''
        }
      </div>
      <p data-element="Description">${props.isRange ? 'Per night.' : 'Of the speakers.'}</p>
      <p data-element="Error">Turn it down a little.</p>
    </div>
  </uni-slider>`;

const chosenText = (files: readonly string[] = []) =>
  files.length > 1 ? `${files.length} files` : (files[0] ?? 'No file chosen');
interface FileFieldProps extends FieldProps {
  readonly files?: readonly string[];
  readonly hasDropZone?: boolean;
  /** The state while files are dragged over it. */
  readonly drag?: 'drop-target' | 'drop-rejecting';
}
const fileField = (props: FileFieldProps = {}) => `
  <uni-file-field data-text="${chosenText(props.files)}"${
    props.drag ? ` data-drag="${props.drag}"` : ''
  }${fieldFlags(props)}>
    <div data-uni="file-field">
      <label data-element="Label">Attachments</label>
      ${props.hasDropZone ? '<div data-element="DropZone">' : ''}
      <label data-element="Trigger">
        Choose files
        <input data-element="Input" type="file" multiple />
      </label>
      <span data-element="Value">No file chosen</span>
      ${props.hasDropZone ? '</div>' : ''}
      ${
        props.files
          ? `<ul data-element="List">${props.files
              .map(
                (name, index) => `
          <li data-element="Item" data-key="${index}">${name}
            <button data-element="Remove" data-key="${index}">×</button>
          </li>`,
              )
              .join('')}</ul>`
          : ''
      }
      <p data-element="Description">Up to 5 MB each.</p>
      <p data-element="Error">Add a file.</p>
    </div>
  </uni-file-field>`;

const codeField = (label: string, value: string, attributes = '') => `
  <uni-one-time-code-field default-value="${value}"${attributes}>
    <div data-uni="one-time-code-field">
      <label data-element="Label">${label}</label>
      <div data-element="Wrapper">
        ${[0, 1, 2, 3, 4, 5]
          .map(
            (index) => `<span data-element="Slot" data-key="${index}"></span>`,
          )
          .join('')}
        <input data-element="Input" />
      </div>
      <p data-element="Description">6 digits from the message.</p>
      <p data-element="Error">That code is wrong.</p>
    </div>
  </uni-one-time-code-field>`;

const gauge = (name: 'progress' | 'meter', label: string, value?: number) => `
  <uni-${name}${value === undefined ? '' : ` default-value="${value}"`}>
    <div data-uni="${name}" style="inline-size: 240px">
      <span data-element="Label">${label}</span>
      <span data-element="ValueText"></span>
      <div data-element="Track"><div data-element="Fill"></div></div>
    </div>
  </uni-${name}>`;

const colorArea = (attributes = '') => `
  <uni-color-area${attributes}>
    <div data-uni="color-area" style="min-inline-size: 200px">
      <div data-element="Thumb">
        <input data-element="XInput" type="range" />
        <input data-element="YInput" type="range" />
      </div>
    </div>
  </uni-color-area>`;

const colorSlider = (label: string, attributes = '') => `
  <uni-color-slider${attributes}>
    <div data-uni="color-slider"${
      attributes.includes('vertical') ? '' : ' style="min-inline-size: 200px"'
    }>
      <span data-element="Label">${label}</span>
      <output data-element="Output"></output>
      <div data-element="Track">
        <div data-element="Thumb"><input data-element="Input" type="range" /></div>
      </div>
    </div>
  </uni-color-slider>`;

const colorField = (
  label: string,
  attributes = '',
  hint = 'Hex, rgb() or hsl().',
) => `
  <uni-color-field${attributes}>
    <div data-uni="color-field">
      <label data-element="Label">${label}</label>
      <div data-element="Wrapper"><input data-element="Input" /></div>
      ${description(hint)}
      <p data-element="Error">Give a color.</p>
    </div>
  </uni-color-field>`;

const colorChannelField = (label: string, attributes = '') => `
  <uni-color-channel-field${attributes}>
    <div data-uni="color-channel-field">
      <label data-element="Label">${label}</label>
      <div data-element="Wrapper">
        <input data-element="Input" />
        <button data-element="Decrement" type="button">−</button>
        <button data-element="Increment" type="button">+</button>
      </div>
      <p data-element="Error">Give a number.</p>
    </div>
  </uni-color-channel-field>`;

// White, black, a color between them, a see-through one, and the page's own.
const SWATCHES = ['#ffffff', '#000000', '#808080', '#d9302580', '#7a4dbf'];

const colorSwatchGroup = (label: string, attributes = '') => `
  <uni-color-swatch-group has-alpha${attributes}>
    <div data-uni="color-swatch-group">
      <span data-element="Label">${label}</span>
      <div>${SWATCHES.map(
        (color) =>
          `<span data-element="Swatch" data-key="${color}"><input data-element="Input" data-key="${color}" type="radio" /></span>`,
      ).join('')}</div>
      <p data-element="Description">Of the brand.</p>
      <p data-element="Error">Choose one.</p>
    </div>
  </uni-color-swatch-group>`;

const colorPicker = (
  label: string,
  { attributes = '', popover = '' }: { attributes?: string; popover?: string },
) => `
  <uni-color-picker has-alpha${attributes}>
    <div data-uni="color-picker">
      <span data-element="Label">${label}</span>
      <button data-element="Trigger" type="button"><span data-element="Value"></span></button>
      <div data-element="Popover">${popover}</div>
      ${popover ? '' : description('For buttons and links.')}
      <p data-element="Error">Choose a color.</p>
    </div>
  </uni-color-picker>`;

// Without the field's description, to fit in the page's height.
const COLOR_PIECES = `
  ${colorArea()}
  ${colorSlider('Hue', ' channel="hue"')}
  ${colorSlider('Opacity', ' channel="alpha"')}
  ${colorField('Color', '', '')}
  <button data-element="Clear" type="button">Clear</button>
  <button data-element="Close" type="button">Close</button>`;

const rating = (label: string, attributes = '', isHalf = false) => `
  <uni-rating${attributes}${isHalf ? ' step="0.5"' : ''}>
    <div data-uni="rating">
      <span data-element="Label">${label}</span>
      <div>${[1, 2, 3, 4, 5]
        .map(
          (star) =>
            `<span data-element="Star" data-key="${star}">${(isHalf
              ? [star - 0.5, star]
              : [star]
            )
              .map(
                (key) =>
                  `<input data-element="Input" data-key="${key}" type="radio" />`,
              )
              .join('')}</span>`,
        )
        .join('')}<button data-element="Clear" type="button">×</button></div>
      <p data-element="Description">How was it?</p>
      <p data-element="Error">Rate it first.</p>
    </div>
  </uni-rating>`;

// Panels from markup, padded as a consumer's content would be: the first
// at 40 percent, the second taking the rest.
const splitter = (props: { isVertical?: boolean; isDisabled?: boolean }) => `
  <uni-splitter${props.isVertical ? ' orientation="vertical"' : ''}${flags({
    disabled: props.isDisabled,
  })}>
    <div data-uni="splitter" style="inline-size: 300px; block-size: 140px">
      <div data-element="Panel" data-key="files" data-default-size="40" style="padding: 8px">Files</div>
      <div data-element="Handle" data-key="files" aria-label="Files"></div>
      <div data-element="Panel" data-key="code" style="padding: 8px">Code</div>
    </div>
  </uni-splitter>`;

const segmentField = (
  name: 'date' | 'time',
  count: number,
  attributes: string,
  label: string,
  messages: string,
) => `
  <uni-${name}-field ${attributes.includes('locale') ? '' : `locale="en-US"`} ${attributes}>
    <div data-uni="${name}-field">
      <span data-element="Label">${label}</span>
      <div data-element="Wrapper">${Array.from(
        { length: count },
        (_, key) =>
          `<input data-element="Segment" data-key="${key}" /><span data-element="Separator" data-key="${key}"></span>`,
      ).join('')}</div>
      ${messages}
    </div>
  </uni-${name}-field>`;
const dateField = (
  attributes: string,
  { label = 'Due date', messages = '' } = {},
) =>
  segmentField(
    'date',
    attributes.includes('granularity') ? 6 : 3,
    attributes,
    label,
    messages,
  );
const timeField = (attributes: string, label: string) =>
  segmentField(
    'time',
    attributes.includes('second') ? 4 : 3,
    attributes,
    label,
    '',
  );
const FILLED = 'default-value="2026-12-23"';

// December 2026, with the clock set, so every day looks the same any day.
const places = (length: number, cell: (place: number) => string) =>
  Array.from({ length }, (_, place) => cell(place)).join('');
const calendarMonth = (month: number) => `
      <table data-element="Grid" data-key="${month}">
        <thead><tr>${places(7, (key) => `<th data-element="Weekday" data-key="${month * 7 + key}"></th>`)}</tr></thead>
        <tbody>${places(
          6,
          (week) =>
            `<tr data-element="Week" data-key="${month * 6 + week}">${places(
              7,
              (index) => {
                const key = month * 42 + week * 7 + index;
                return `<td data-element="Day" data-key="${key}"><span data-element="DayNumber" data-key="${key}"></span></td>`;
              },
            )}</tr>`,
        )}</tbody>
      </table>`;

const calendar = (attributes: string, hasMessages = false) => `
  <uni-calendar locale="en-US" today="2026-12-23" ${attributes}>
    <div data-uni="calendar">
      <span data-element="Label">Departure</span>
      <button data-element="Previous">‹</button>
      <h2 data-element="Heading"></h2>
      <button data-element="Next">›</button>${calendarMonth(0)}${
        hasMessages
          ? `
      <p data-element="Description">Flights leave on weekdays.</p>
      <p data-element="Error">Pick a date to see its flights</p>`
          : ''
      }
    </div>
  </uni-calendar>`;

const DATE_RANGE = `selection-mode="range" default-value='["2026-12-08","2026-12-21"]'`;

const datePicker = (
  attributes: string,
  { label = 'Due date', messages = '', places: count = 3, presets = '' } = {},
) => {
  const isRange = attributes.includes('selection-mode="range"');
  const segments = (from: number) =>
    places(count, (index) => {
      const key = from + index;
      return `<input data-element="Segment" data-key="${key}" /><span data-element="Separator" data-key="${key}"></span>`;
    });
  return `
  <uni-date-picker ${attributes.includes('locale') ? '' : `locale="en-US"`} today="2026-12-23" ${attributes}>
    <div data-uni="date-picker">
      <span data-element="Label">${label}</span>
      <div data-element="Wrapper">
        <span data-element="StartInput">${segments(0)}</span>
        ${
          isRange
            ? `<span aria-hidden="true">–</span><span data-element="EndInput">${segments(count > 3 ? 7 : 3)}</span>`
            : ''
        }${isRange || count > 3 ? '<button data-element="Clear">×</button>' : ''}
        <button data-element="Trigger"></button>
      </div>
      ${messages}
      <div data-element="Popover">
        ${presets && `<div style="display: flex; gap: 0.25rem">${presets}</div>`}
        <div data-element="Calendar">
          <button data-element="Previous">‹</button>
          <h2 data-element="Heading"></h2>
          <button data-element="Next">›</button>${calendarMonth(0)}
        </div>
        <button data-element="Close">Close</button>
      </div>
    </div>
  </uni-date-picker>`;
};

/** Two months side by side, with the selects, and one with a range. */
const calendarRange = (attributes: string, months = 1) => `
  <uni-calendar locale="en-US" today="2026-12-23" selection-mode="range" visible-months="${months}" ${attributes}>
    <div data-uni="calendar" aria-label="Stay">
      <button data-element="Previous">‹</button>
      <select data-element="MonthSelect"></select>
      <select data-element="YearSelect"></select>
      <button data-element="Next">›</button>
      <div style="grid-column: 1 / -1; display: flex; gap: 16px">${places(
        months,
        (month) =>
          `<div>${months > 1 ? `<h3 data-element="GridHeading" data-key="${month}"></h3>` : ''}${calendarMonth(month)}</div>`,
      )}</div>
    </div>
  </uni-calendar>`;

// Toggle buttons and a quiet button, with a separator across the toolbar
// and, horizontal, a toolbar inside it, a group of it. The separators are
// the consumer's markup, with no look of their own here.
const toolbar = (props: { isVertical?: boolean }) => `
  <uni-toolbar${props.isVertical ? ' orientation="vertical"' : ''}>
    <div data-uni="toolbar" aria-label="Text formatting">
      ${toggleButton('Bold', { isSelected: true })}
      ${toggleButton('Italic', {})}
      <div role="separator" aria-orientation="${props.isVertical ? 'horizontal' : 'vertical'}"></div>${
        props.isVertical
          ? ''
          : `
      <uni-toolbar>
        <div data-uni="toolbar" aria-label="Alignment">
          ${toggleButton('Left', { variant: 'quiet', isSelected: true })}
          ${toggleButton('Center', { variant: 'quiet' })}
        </div>
      </uni-toolbar>
      <div role="separator" aria-orientation="vertical"></div>`
      }
      <uni-button><button data-uni="button" data-variant="quiet">Copy</button></uni-button>
    </div>
  </uni-toolbar>`;

const tabs = (props: { isVertical?: boolean; isDisabled?: boolean }) => `
  <uni-tabs default-value="pnpm" disabled-keys='["bun"]'${
    props.isVertical ? ' orientation="vertical"' : ''
  }${flags({ disabled: props.isDisabled })}>
    <div data-uni="tabs">${
      props.isVertical
        ? '\n      <span data-element="Label">Install with</span>'
        : ''
    }
      <div data-element="List"${props.isVertical ? '' : ' aria-label="Install with"'}>
        <button data-element="Tab" data-key="npm">npm</button>
        <button data-element="Tab" data-key="pnpm">pnpm</button>
        <button data-element="Tab" data-key="bun">bun</button>
      </div>
      <div data-element="Panel" data-key="npm">npm install</div>
      <div data-element="Panel" data-key="pnpm">pnpm add</div>
      <div data-element="Panel" data-key="bun">bun add</div>
    </div>
  </uni-tabs>`;

// A group of three, the first expanded, and one on its own, with a frame
// and an action beside its trigger.
const disclosure = (
  title: string,
  props: { value?: string; isDisabled?: boolean; isExpanded?: boolean },
) => `
      <uni-disclosure${props.value ? ` value="${props.value}"` : ''}${flags({
        disabled: props.isDisabled,
        'default-expanded': props.isExpanded,
      })}>
        <div data-uni="disclosure" style="inline-size: 300px">
          <h3 style="margin: 0; font: inherit">
            <button data-element="Trigger">${title}</button>
          </h3>
          <div data-element="Panel"><p style="margin: 0 0 8px">Ships in two days.</p></div>
        </div>
      </uni-disclosure>`;

const disclosureGroup = (props: { isDisabled?: boolean }) => `
  <uni-disclosure-group default-value='["shipping"]'${flags({
    disabled: props.isDisabled,
  })}>
    <div data-uni="disclosure-group">${[
      disclosure('Shipping', { value: 'shipping' }),
      disclosure('Returns', { value: 'returns' }),
      disclosure('Billing', { value: 'billing' }),
    ].join('')}
    </div>
  </uni-disclosure-group>`;

const framedDisclosure = `
  <uni-disclosure default-expanded>
    <div data-uni="disclosure" style="inline-size: 300px">
      <div data-element="TriggerFrame">
        <h3 style="margin: 0; font: inherit">
          <button data-element="Trigger">Settings</button>
        </h3>
        <div data-element="TriggerExtras">
          <uni-button><button data-uni="button" data-variant="quiet">Reset</button></uni-button>
        </div>
      </div>
      <div data-element="Panel"><p style="margin: 0 0 8px">Saved on this device.</p></div>
    </div>
  </uni-disclosure>`;

const GALLERIES: readonly Gallery[] = [
  {
    name: 'button',
    html: [
      ...BUTTON_VARIANTS.map((variant) => button(variant, false)),
      ...BUTTON_VARIANTS.map((variant) => button(variant, true)),
    ].join(''),
    columns: 4,
    isFocused: true,
  },
  {
    name: 'toggle-button',
    html: [
      toggleButton('Bold', {}),
      toggleButton('Bold', { isSelected: true }),
      toggleButton('Quiet', { variant: 'quiet' }),
      toggleButton('Quiet', { variant: 'quiet', isSelected: true }),
      toggleButton('Disabled', { isDisabled: true }),
      toggleButton('Disabled', { isDisabled: true, isSelected: true }),
      toggleButton('Quiet', { variant: 'quiet', isDisabled: true }),
      toggleButton('Quiet', {
        variant: 'quiet',
        isDisabled: true,
        isSelected: true,
      }),
    ].join(''),
    columns: 4,
    isFocused: true,
  },
  {
    name: 'checkbox',
    html: [
      checkbox('Unchecked', { description: 'We keep them short.' }),
      checkbox('Checked', { isSelected: true }),
      checkbox('Mixed', { isIndeterminate: true }),
      checkbox('Read-only', { isSelected: true, isReadOnly: true }),
      checkbox('Disabled', { isDisabled: true }),
      checkbox('Disabled', { isDisabled: true, isSelected: true }),
      checkbox('Invalid', { isInvalid: true }),
      checkbox('Invalid', { isInvalid: true, isSelected: true }),
    ].join(''),
    columns: 4,
    isFocused: true,
  },
  {
    name: 'switch',
    html: [
      toggleSwitch('Off', { description: 'Joins the networks you know.' }),
      toggleSwitch('On', { isSelected: true }),
      toggleSwitch('Read-only', { isSelected: true, isReadOnly: true }),
      toggleSwitch('Disabled', { isDisabled: true }),
      toggleSwitch('Disabled', { isDisabled: true, isSelected: true }),
      toggleSwitch('Invalid', { isInvalid: true }),
    ].join(''),
    columns: 3,
    isFocused: true,
  },
  {
    name: 'radio-group',
    html: [
      radioGroup({ name: 'plan', selected: 'pro' }),
      radioGroup({ name: 'disabled', selected: 'pro', isDisabled: true }),
      radioGroup({ name: 'invalid', isInvalid: true }),
      radioGroup({ name: 'row', selected: 'free', isHorizontal: true }),
    ].join(''),
    columns: 3,
    isFocused: true,
  },
  {
    name: 'checkbox-group',
    html: [
      checkboxGroup({ name: 'plan', selected: 'pro' }),
      checkboxGroup({ name: 'disabled', selected: 'pro', isDisabled: true }),
      checkboxGroup({ name: 'invalid', isInvalid: true }),
      checkboxGroup({ name: 'row', selected: 'free', isHorizontal: true }),
    ].join(''),
    columns: 3,
    isFocused: true,
  },
  {
    name: 'field',
    html: [
      field(),
      field({ value: 'ana@example.com' }),
      field({ value: 'ana@', isInvalid: true }),
      field({ value: 'ana@example.com', isDisabled: true }),
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'text-field',
    html: [
      textField({ placeholder: 'your_name' }),
      textField({ value: 'ana_lee', hasClear: true }),
      textField({ value: 'ana lee', isInvalid: true }),
      textField({ value: 'ana_lee', isReadOnly: true }),
      textField({ value: 'ana_lee', isDisabled: true }),
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'fieldset',
    html: [fieldset(), fieldset({ isDisabled: true })].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'number-field',
    html: [
      numberField({ value: '3' }),
      numberField({ value: '1', minValue: 1 }),
      numberField({ value: '0', isInvalid: true }),
      numberField({ value: '3', isReadOnly: true }),
      numberField({ value: '3', isDisabled: true }),
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'listbox',
    html: [
      listbox({ value: ['banana'] }),
      listbox({ value: ['apple', 'lemon'], isMultiple: true }),
      listbox({ value: ['banana'], isDisabled: true }),
      listbox({ isEmpty: true }),
    ].join(''),
    columns: 4,
    isFocused: true,
  },
  {
    name: 'select',
    html: [
      select(),
      select({ value: ['banana'] }),
      select({ isInvalid: true }),
      select({ value: ['banana'], isDisabled: true }),
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'select-open',
    html: select({ value: ['banana'], isOpen: true }),
    layout: 'popup',
  },
  {
    name: 'menu-list',
    html: [
      menuList(),
      menuList({ isRadio: true }),
      menuList({ isDisabled: true }),
    ].join(''),
    columns: 3,
    isFocused: true,
  },
  {
    name: 'tag-group',
    html: [
      tagGroup({ value: ['banana'] }),
      tagGroup({ isRemovable: true }),
      tagGroup({ value: ['apple', 'banana', 'lemon'], isInvalid: true }),
      tagGroup({ value: ['banana'], isDisabled: true }),
      tagGroup({ isEmpty: true }),
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'tag-field',
    html: [
      tagField({ value: ['apple', 'banana'] }),
      tagField({
        value: ['apple', 'banana', 'lemon', 'mango'],
        isInside: true,
      }),
      tagField({
        value: ['apple', 'kale'],
        refused: ['kale'],
        isInside: true,
        isInvalid: true,
      }),
      tagField({
        value: ['apple', 'banana'],
        locked: ['apple'],
        isInside: true,
      }),
      tagField({
        value: ['apple', 'banana'],
        isInside: true,
        isDisabled: true,
      }),
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'tag-field-open',
    html: tagField({ value: ['apple', 'lemon'], isInside: true, isOpen: true }),
    layout: 'popup',
  },
  {
    name: 'tag-field-create',
    html: tagField({ value: ['apple'], text: 'Papaya', isOpen: true }),
    layout: 'popup',
  },
  {
    name: 'tree',
    html: [
      tree({ value: ['index'] }),
      tree({ isCheckable: true, value: ['index', 'unit'] }),
      tree({ value: ['index'], isDisabled: true }),
    ].join(''),
    columns: 3,
    isFocused: true,
  },
  {
    name: 'tree-links',
    html: [navigationTree, tree({ value: ['guide'], isRtl: true })].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'menu-open',
    html: `
      <uni-menu default-open disabled-keys='["delete"]'>
        <button data-uni-part="menu-trigger">Actions</button>
        <div data-uni="menu">
          <div data-element="List">${MENU_ITEMS}
          </div>
        </div>
      </uni-menu>`,
    layout: 'popup',
  },
  {
    name: 'menu-submenu',
    html: menuWithSubmenus('share'),
    layout: 'popup',
    opens: 'share',
  },
  {
    name: 'menu-submenu-rtl',
    html: menuWithSubmenus('share'),
    layout: 'popup',
    opens: 'share',
    dir: 'rtl',
  },
  {
    name: 'command-list',
    html: [
      commandList(),
      commandList({ isGrouped: true, text: 'o' }),
      commandList({ text: 'zz' }),
      commandList({ isDisabled: true }),
    ].join(''),
    columns: 4,
    isFocused: true,
  },
  {
    name: 'command-list-pages',
    html: [pagedCommandList(), pagedCommandList('theme')].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'autocomplete',
    html: [
      autocomplete({ value: ['banana'] }),
      autocomplete({ value: ['apple', 'lemon'], isMultiple: true, text: 'l' }),
      autocomplete({ value: ['banana'], isDisabled: true }),
      autocomplete({ text: 'zz' }),
    ].join(''),
    columns: 4,
    isFocused: true,
  },
  {
    name: 'combobox',
    html: [
      combobox(),
      combobox({ value: ['banana'] }),
      combobox({ isInvalid: true }),
      combobox({ value: ['banana'], isDisabled: true }),
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'combobox-open',
    html: combobox({ isOpen: true }),
    layout: 'popup',
  },
  {
    name: 'dialog',
    html: `
      <uni-dialog default-open>
        <button data-uni-part="dialog-trigger">Delete file…</button>
        <dialog data-uni="dialog">
          <h2 data-element="Title">Delete “report.pdf”?</h2>
          <p data-element="Description">It stays in the trash for 30 days.</p>
          <button data-element="Close">Cancel</button>
        </dialog>
      </uni-dialog>`,
    layout: 'page',
  },
  {
    name: 'drawer',
    html: `
      <uni-drawer default-open>
        <button data-uni-part="drawer-trigger">Filters</button>
        <dialog data-uni="drawer">
          <div data-element="Handle"></div>
          <h2 data-element="Title">Filters</h2>
          <p data-element="Description">Show what is in stock.</p>
          <button data-element="Close">Done</button>
        </dialog>
      </uni-drawer>`,
    layout: 'page',
  },
  // At its small size, with the ring of its handle.
  {
    name: 'drawer-snap-points',
    html: `
      <uni-drawer default-open snap-points="240px full">
        <button data-uni-part="drawer-trigger">Filters</button>
        <dialog data-uni="drawer">
          <div data-element="Handle" aria-label="Size"></div>
          <h2 data-element="Title">Filters</h2>
          <p data-element="Description">Show what is in stock.</p>
          <div style="block-size: 200px"></div>
          <button data-element="Close">Done</button>
        </dialog>
      </uni-drawer>`,
    layout: 'page',
    isFocused: true,
  },
  {
    name: 'drawer-side-snap-points',
    html: `
      <uni-drawer default-open side="end" snap-points="240px full">
        <button data-uni-part="drawer-trigger">Filters</button>
        <dialog data-uni="drawer">
          <div data-element="Handle" aria-label="Size"></div>
          <h2 data-element="Title">Filters</h2>
          <p data-element="Description">Show what is in stock.</p>
          <div style="block-size: 200px"></div>
          <button data-element="Close">Done</button>
        </dialog>
      </uni-drawer>`,
    layout: 'page',
    isFocused: true,
  },
  {
    name: 'command-palette',
    html: `
      <uni-command-palette default-open disabled-keys='["delete"]'>
        <button data-uni-part="command-palette-trigger">Search…</button>
        <dialog data-uni="command-palette">
          <label data-element="Label">Commands</label>
          <input data-element="Input" type="search" placeholder="Search" />
          <div data-element="List">${MENU_ITEMS}</div>
          <p data-element="Empty">No commands match.</p>
        </dialog>
      </uni-command-palette>`,
    layout: 'page',
  },
  {
    name: 'popover',
    html: `
      <uni-popover default-open>
        <button data-uni-part="popover-trigger">Share</button>
        <div data-uni="popover">
          <div data-element="Arrow"></div>
          <p data-element="Description">Anyone with the link can view.</p>
          <button data-element="Close">Done</button>
        </div>
      </uni-popover>`,
    layout: 'centered',
  },
  {
    name: 'tooltip',
    html: `
      <uni-tooltip default-open>
        <button data-uni-part="tooltip-trigger">Save</button>
        <div data-uni="tooltip">
          Saves the file
          <div data-element="Arrow"></div>
        </div>
      </uni-tooltip>`,
    layout: 'centered',
  },
  {
    name: 'toast-region',
    html: `
      <uni-toast-region max-visible="5">
        <div data-uni="toast-region"></div>
      </uni-toast-region>`,
    layout: 'page',
    toasts: [
      { title: 'Saved', type: 'success' },
      { title: 'Storage is almost full', type: 'warning' },
      {
        title: 'A new version is out',
        description: 'Reload the page to get it.',
        type: 'note',
      },
      {
        title: 'Upload failed',
        description: 'The file is larger than 10 MB.',
        type: 'error',
      },
      { title: 'Message deleted', action: { label: 'Undo' } },
    ],
    isFocused: true,
  },
  {
    name: 'toast-region-stacked',
    html: `
      <uni-toast-region stacked>
        <div data-uni="toast-region"></div>
      </uni-toast-region>`,
    layout: 'page',
    toasts: [
      { title: 'Saved', type: 'success' },
      // Taller than the one in front, and cut to it.
      {
        title: 'Upload failed',
        description: 'The file is larger than 10 MB.',
        type: 'error',
      },
      { title: 'Message deleted', action: { label: 'Undo' } },
    ],
  },
  {
    name: 'file-field',
    html: [
      fileField(),
      fileField({ files: ['report.pdf', 'photo.png'] }),
      fileField({ isInvalid: true }),
      fileField({ isDisabled: true, files: ['report.pdf'] }),
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'file-field-drop',
    html: [
      fileField({ hasDropZone: true }),
      fileField({ hasDropZone: true, isDisabled: true }),
      fileField({ hasDropZone: true, drag: 'drop-target' }),
      fileField({ hasDropZone: true, drag: 'drop-rejecting' }),
      fileField({ drag: 'drop-target' }),
      fileField({ drag: 'drop-rejecting' }),
    ].join(''),
    columns: 2,
  },
  {
    name: 'one-time-code-field',
    html: [
      codeField('Security code', ''),
      codeField('Security code', '482915'),
      codeField('Security code', '482915', ' invalid'),
      codeField('Security code', '482', ' readonly'),
      codeField('Security code', '482', ' disabled'),
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    // Tab selects the code, and the rest stays as it is.
    name: 'one-time-code-field-selected',
    html: codeField('Security code', '4829'),
    isFocused: true,
  },
  {
    name: 'progress',
    html: [
      gauge('progress', 'Report.pdf', 37),
      gauge('progress', 'Photos.zip'),
      gauge('progress', 'Notes.txt', 100),
    ].join(''),
  },
  {
    name: 'meter',
    html: [
      gauge('meter', 'Storage', 64),
      gauge('meter', 'Memory', 8),
      gauge('meter', 'Trash', 0),
    ].join(''),
  },
  {
    name: 'color-area',
    html: [
      colorArea(' default-value="#7a4dbf"'),
      colorArea(' default-value="#ffffff"'),
      colorArea(' default-value="#000000"'),
      colorArea(' default-value="#0b8043" disabled'),
      `<div dir="rtl">${colorArea(' default-value="#7a4dbf"')}</div>`,
    ].join(''),
    columns: 3,
    isFocused: true,
  },
  {
    name: 'color-slider',
    html: [
      colorSlider('Hue', ' channel="hue" default-value="#7a4dbf"'),
      colorSlider('Red', ' channel="red" default-value="#ffffff"'),
      colorSlider(
        'Opacity',
        ' channel="alpha" has-alpha default-value="#7a4dbf40"',
      ),
      colorSlider(
        'Disabled',
        ' channel="hue" default-value="#0b8043" disabled',
      ),
      `<div dir="rtl">${colorSlider('Right to left', ' channel="saturation" default-value="#0b8043"')}</div>`,
      colorSlider(
        'Vertical',
        ' channel="lightness" default-value="#7a4dbf" orientation="vertical"',
      ),
    ].join(''),
    columns: 3,
    isFocused: true,
  },
  {
    name: 'color-field',
    html: [
      colorField('Focused', ' default-value="#7a4dbf"'),
      colorField('Empty'),
      colorField('Invalid', ' invalid'),
      colorField('Disabled', ' default-value="#7a4dbf" disabled'),
      colorField('Read-only', ' default-value="#7a4dbf" readonly'),
    ].join(''),
    columns: 3,
    isFocused: true,
  },
  {
    name: 'color-channel-field',
    html: [
      colorChannelField('Red', ' channel="red" default-value="#7a4dbf"'),
      colorChannelField('Hue', ' channel="hue" default-value="#7a4dbf"'),
      colorChannelField('Invalid', ' channel="red" invalid'),
      colorChannelField(
        'Disabled',
        ' channel="red" default-value="#7a4dbf" disabled',
      ),
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'color-swatch-group',
    html: [
      colorSwatchGroup('Focused', ' default-value="#ffffff"'),
      colorSwatchGroup('Black', ' default-value="#000000"'),
      colorSwatchGroup('See-through', ' default-value="#d9302580"'),
      colorSwatchGroup('Invalid', ' invalid default-value="#808080"'),
      colorSwatchGroup('Disabled', ' default-value="#7a4dbf" disabled'),
      `<div dir="rtl">${colorSwatchGroup('Right to left', ' default-value="#7a4dbf"')}</div>`,
    ].join(''),
    columns: 3,
    isFocused: true,
  },
  {
    name: 'color-picker',
    html: [
      colorPicker('Focused', { attributes: ' default-value="#7a4dbf"' }),
      colorPicker('See-through', { attributes: ' default-value="#d9302580"' }),
      colorPicker('Empty', {}),
      colorPicker('Invalid', { attributes: ' invalid' }),
      colorPicker('Disabled', {
        attributes: ' default-value="#7a4dbf" disabled',
      }),
      `<div dir="rtl">${colorPicker('Right to left', { attributes: ' default-value="#7a4dbf"' })}</div>`,
    ].join(''),
    columns: 3,
    isFocused: true,
  },
  {
    name: 'color-picker-inline',
    html: `
      <uni-color-picker has-alpha default-value="#7a4dbfc0">
        <div data-uni="color-picker">
          <span data-element="Label">Accent color</span>
          ${COLOR_PIECES}
        </div>
      </uni-color-picker>`,
  },
  {
    name: 'color-picker-open',
    html: colorPicker('Accent color', {
      attributes: ' default-value="#7a4dbf" default-open',
      popover: `${colorArea()}${colorSlider('Hue', ' channel="hue"')}`,
    }),
    layout: 'popup',
  },
  {
    name: 'rating',
    html: [
      rating('Quality', ' default-value="3"'),
      rating('Speed', ' default-value="2.5"', true),
      rating('Average', ' default-value="4.2" readonly'),
      rating('Price', ' invalid'),
      rating('Service', ' default-value="4" disabled'),
      `<div dir="rtl">${rating('Right to left', ' default-value="2.7" readonly')}</div>`,
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'slider',
    html: [
      slider('Volume', { value: '40' }),
      slider('Price', { value: '[200, 800]', isRange: true }),
      slider('Volume', { value: '90', isInvalid: true }),
      slider('Volume', { value: '40', isReadOnly: true }),
      slider('Volume', { value: '40', isDisabled: true }),
      slider('Volume', { value: '40', isVertical: true }),
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'date-field',
    html: [
      dateField(FILLED, { label: 'Focused' }),
      dateField('', { label: 'Empty' }),
      dateField(FILLED, {
        label: 'Invoice date',
        messages: '<p data-element="Description">The day it was sent.</p>',
      }),
      dateField(`${FILLED} min-value="2027-01-01"`, {
        label: 'Invalid',
        messages: '<p data-element="Error">Pick a day next year.</p>',
      }),
      dateField(`${FILLED} disabled`, { label: 'Disabled' }),
      dateField(`${FILLED} readonly`, { label: 'Read-only' }),
      dateField(`${FILLED} locale="ko"`, { label: 'Korean' }),
      dateField('disabled', { label: 'Disabled, empty' }),
      // Both read from the right, and the numbers of the first don't.
      `<div dir="rtl">${dateField(`${FILLED} locale="he"`, { label: 'עברית' })}</div>`,
      `<div dir="rtl">${dateField(`${FILLED} locale="ar-EG"`, { label: 'العربية' })}</div>`,
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'time-field',
    html: [
      timeField('default-value="14:30"', 'Focused'),
      timeField('', 'Empty'),
      timeField('default-value="14:30" locale="en-GB"', '24 hours'),
      timeField('default-value="14:30:05" granularity="second"', 'Seconds'),
      timeField('default-value="14:30" min-value="15:00"', 'Invalid'),
      timeField('default-value="14:30" disabled', 'Disabled'),
      timeField('default-value="14:30" locale="ko"', 'Korean'),
      timeField('default-value="14:30" locale="es-MX"', 'Spanish'),
      dateField('default-value="2026-12-23T14:30" granularity="minute"', {
        label: 'With a date',
      }),
      `<div dir="rtl">${timeField('default-value="14:30" locale="ar-EG"', 'العربية')}</div>`,
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'date-picker',
    html: [
      datePicker(FILLED, { label: 'Focused' }),
      datePicker('', { label: 'Empty' }),
      datePicker(FILLED, {
        label: 'Invoice date',
        messages: '<p data-element="Description">The day it was sent.</p>',
      }),
      datePicker(`${FILLED} min-value="2027-01-01"`, {
        label: 'Invalid',
        messages: '<p data-element="Error">Pick a day next year.</p>',
      }),
      datePicker(`${FILLED} disabled`, { label: 'Disabled' }),
      datePicker(`${FILLED} readonly`, { label: 'Read-only' }),
      // The numbers read from the left, at the page's start; the button is at
      // its end.
      `<div dir="rtl">${datePicker(`${FILLED} locale="he"`, { label: 'עברית' })}</div>`,
      `<div dir="rtl">${datePicker(`${FILLED} locale="ar-EG"`, { label: 'العربية' })}</div>`,
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'date-picker-open',
    html: datePicker('default-value="2026-12-10" default-open'),
    layout: 'popup',
  },
  {
    name: 'date-picker-range',
    html: [
      datePicker(DATE_RANGE, { label: 'Focused' }),
      datePicker('selection-mode="range"', { label: 'Empty' }),
      datePicker(
        `selection-mode="range" default-value='["2026-12-20","2026-12-10"]'`,
        {
          label: 'Invalid',
          messages: '<p data-element="Error">Pick an end after the start.</p>',
        },
      ),
      datePicker(`${DATE_RANGE} disabled`, { label: 'Disabled' }),
      datePicker('default-value="2026-12-23T14:30" granularity="minute"', {
        label: 'With a time',
        places: 6,
      }),
      `<div dir="rtl">${datePicker(`${DATE_RANGE} locale="he"`, { label: 'עברית' })}</div>`,
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'date-picker-presets',
    html: datePicker(
      `${DATE_RANGE} default-open max-value="2026-12-31" data-presets='${JSON.stringify(
        [
          { key: 'chosen', value: ['2026-12-08', '2026-12-21'] },
          { key: 'month', value: ['2026-12-01', '2026-12-31'] },
          { key: 'late', value: ['2027-01-01', '2027-01-31'] },
        ],
      )}'`,
      {
        presets: ['chosen', 'month', 'late']
          .map(
            (key) =>
              `<button data-element="Preset" data-key="${key}">${key}</button>`,
          )
          .join(''),
      },
    ),
    layout: 'popup',
  },
  {
    name: 'calendar',
    html: [
      calendar('default-value="2026-12-10"'),
      calendar(
        `selection-mode="multiple" default-value='["2026-12-03","2026-12-23","2026-12-25"]' has-adjacent-days min-value="2026-12-03" unavailable-dates='["2026-12-25",{"weekdays":[0]}]'`,
      ),
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'calendar-states',
    html: [
      calendar('default-value="2026-12-10" invalid', true),
      calendar('default-value="2026-12-10" disabled'),
    ].join(''),
    columns: 2,
  },
  {
    name: 'calendar-range',
    html: calendarRange(`default-value='["2026-12-29","2027-01-06"]'`, 2),
    columns: 1,
    isFocused: true,
  },
  {
    name: 'calendar-range-states',
    html: [
      calendarRange(
        `default-value='["2026-12-08","2026-12-17"]' unavailable-dates='["2026-12-10"]'`,
      ),
      calendarRange(`default-value='["2026-12-08","2026-12-17"]' disabled`),
    ].join(''),
    columns: 2,
  },
  {
    name: 'splitter',
    html: [
      splitter({}),
      splitter({ isVertical: true }),
      splitter({ isDisabled: true }),
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'tabs',
    html: [
      tabs({}),
      tabs({ isVertical: true }),
      tabs({ isDisabled: true }),
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'toolbar',
    html: [toolbar({}), toolbar({ isVertical: true })].join(''),
    isFocused: true,
  },
  {
    name: 'disclosure',
    html: [
      disclosureGroup({}),
      framedDisclosure,
      disclosureGroup({ isDisabled: true }),
      disclosure('Billing', { isDisabled: true }),
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'item-button',
    html: [
      itemButton('Save', { hasIcon: true, hint: 'Ctrl+S' }),
      itemButton('Save', { description: 'Saves the file' }),
      itemButton('Publish', {
        variant: 'primary',
        hasIcon: true,
        description: 'To everyone',
      }),
      itemButton('Save the quarterly report', { hint: 'Ctrl+S', width: 160 }),
      itemButton('Edit', { variant: 'quiet', description: 'The draft' }),
      itemButton('Archive', { description: 'Read-only', isDisabled: true }),
    ].join(''),
    columns: 3,
    isFocused: true,
  },
  {
    name: 'item-frame',
    html: [
      framedButton('Fruit', { hasIcon: true }),
      framedButton('Fruit', { variant: 'primary' }),
      framedButton('Fruit', { variant: 'quiet' }),
      framedButton('A fruit with a name too long to fit', {
        variant: 'danger',
      }),
      framedButton('Fruit', { isDisabled: true }),
      framedToggleButton('Fruit', { isSelected: true }),
      framedPopoverTrigger('Fruit', { description: 'Apple' }),
      framedSelect({ value: ['banana'] }),
      `<div dir="rtl">${framedButton('Fruit, right to left', { hasIcon: true })}</div>`,
    ].join(''),
    columns: 3,
    isFocused: true,
  },
  {
    name: 'item-options',
    html: [
      itemListbox({ value: ['banana'] }),
      itemListbox({ value: ['apple', 'lemon'], isMultiple: true }),
    ].join(''),
    columns: 2,
    isFocused: true,
  },
  {
    name: 'tooltip-overflow',
    html: `
      <uni-tooltip default-open open-only-when-truncated relation="none">
        <uni-button>
          <button data-uni="button" style="inline-size: 160px">
            <span data-element="Label">Save the quarterly report</span>
            <span data-element="Description">To the shared drive</span>
          </button>
        </uni-button>
        <div data-uni="tooltip">
          <span data-element="Text"></span>
          <div data-element="Arrow"></div>
        </div>
      </uni-tooltip>`,
    layout: 'centered',
  },
];

/** Shows toasts in the page's region, drawn as its consumer draws them. */
function showToasts(options: readonly ToastOptions[]): void {
  const region = document.querySelector<HTMLElement & { queue: unknown }>(
    'uni-toast-region',
  );
  if (!region) throw new Error('No toast region in the gallery');
  const part = (tag: string, name: string, toast: Toast, content = '') =>
    `<${tag} data-element="${name}" data-key="${toast.id}">${content}</${tag}>`;
  region.addEventListener('toastschange', (event) => {
    region.firstElementChild!.innerHTML = (event as CustomEvent<Toast[]>).detail
      .map((toast) =>
        part(
          'div',
          'Toast',
          toast,
          [
            part('span', 'ToastTitle', toast, toast.title),
            toast.description
              ? part('span', 'ToastDescription', toast, toast.description)
              : '',
            toast.action
              ? part('button', 'ToastAction', toast, toast.action.label)
              : '',
            part('button', 'ToastClose', toast, '×'),
          ].join(''),
        ),
      )
      .join('');
  });
  const queue = createToastQueue();
  for (const toast of options) queue.add({ ...toast, duration: null });
  region.queue = queue;
}

/**
 * Pixelmatch's default threshold, .1, passes a dark surface ten tones
 * lighter as the same color; .02 fails it, and still passes the level or
 * two antialiasing moves between runs. A few pixels may move more: in the
 * colored fringe of a letter, one did between two of CI's machines.
 */
const COMPARISON = {
  comparatorName: 'pixelmatch',
  comparatorOptions: { threshold: 0.02, allowedMismatchedPixels: 4 },
} as const;

const MODES: readonly (readonly [string, MediaFeatures])[] = [
  ['light', { colorScheme: 'light', contrast: 'no-preference' }],
  ['dark', { colorScheme: 'dark', contrast: 'no-preference' }],
  ['light-contrast', { colorScheme: 'light', contrast: 'more' }],
  ['dark-contrast', { colorScheme: 'dark', contrast: 'more' }],
  ['forced-colors', { colorScheme: 'light', forcedColors: 'active' }],
];

// Liberation Sans is in Playwright's Linux dependencies, so the Docker
// image and CI's runner draw the same text.
const LAYOUT = `
  [data-screenshot] {
    box-sizing: border-box;
    padding: 16px;
    font-family: 'Liberation Sans';
  }
  [data-screenshot='grid'] {
    display: grid;
    grid-template-columns: repeat(var(--columns), max-content);
    gap: 24px 32px;
    align-items: start;
    inline-size: max-content;
  }
  [data-screenshot='grid'] > [data-wide] { grid-column: 1 / -1; }
  [data-screenshot='popup'] { inline-size: 320px; block-size: 360px; }
  [data-screenshot='centered'] {
    display: grid;
    place-items: center;
    inline-size: 320px;
    block-size: 280px;
  }
  [data-screenshot='page'] { position: fixed; inset: 0; }
  #rest { position: fixed; inset: auto 0 0 auto; inline-size: 1px; block-size: 1px; }
  /* The input that tabInto() starts from, hidden from the page layout. */
  body > input { position: absolute; opacity: 0; }`;

describe.skipIf(!isReference)('screenshots', () => {
  setUpPage();

  // Where the pointer rests between tests: away from every case.
  const rest = document.createElement('div');
  rest.id = 'rest';
  let removeLayout: () => void;
  beforeAll(async () => {
    await browserPage.viewport(720, 480);
    removeLayout = addStyle(LAYOUT);
    document.body.append(rest);
  });
  afterAll(() => {
    removeLayout();
    rest.remove();
  });

  describe.each(MODES)('%s', (mode, features) => {
    beforeAll(() => emulateMedia(features));
    afterAll(() =>
      emulateMedia({ colorScheme: null, contrast: null, forcedColors: null }),
    );
    afterEach(() => {
      unmount();
      document.documentElement.removeAttribute('dir');
    });

    test.for(GALLERIES)('$name', async (gallery) => {
      // A click resets the input modality, so only `isFocused` shows a ring.
      await pointer.click(rest);
      page.container.dataset.screenshot = gallery.layout ?? 'grid';
      if (gallery.dir) document.documentElement.dir = gallery.dir;
      page.container.style.setProperty(
        '--columns',
        String(gallery.columns ?? 1),
      );
      // Values first, as markup would give them: a picker open on mount
      // focuses its list's selected option as it shows.
      const cases = document.createElement('template');
      cases.innerHTML = gallery.html;
      const content = document.importNode(cases.content, true);
      for (const host of content.querySelectorAll<
        HTMLElement & { value: unknown }
      >('[data-value]')) {
        host.value = JSON.parse(host.dataset.value ?? '[]');
      }
      // A tag field's `validateTag`, refusing the values listed.
      for (const host of content.querySelectorAll<
        HTMLElement & { validateTag: unknown }
      >('[data-refused]')) {
        const refused: unknown = JSON.parse(host.dataset.refused ?? '[]');
        host.validateTag = (tag: string) =>
          Array.isArray(refused) && refused.includes(tag)
            ? 'Not a fruit.'
            : null;
      }
      // A date picker's presets, which are a property alone.
      for (const host of content.querySelectorAll<
        HTMLElement & { presets: unknown }
      >('[data-presets]')) {
        host.presets = JSON.parse(host.dataset.presets ?? '[]');
      }
      // A file input's files can't be in markup, so the text says them.
      for (const host of content.querySelectorAll('uni-file-field')) {
        const text = host.dataset.text ?? '';
        host.getValueText = () => text;
      }
      page.container.replaceChildren(content);
      if (gallery.toasts) showToasts(gallery.toasts);
      await settle();
      // A page has one drag at a time, so its state is written by hand.
      for (const host of page.container.querySelectorAll<HTMLElement>(
        '[data-drag]',
      )) {
        for (const part of host.querySelectorAll('[data-uni], [data-element]'))
          part.setAttribute(`data-${host.dataset.drag}`, '');
      }
      if (gallery.opens) {
        const overlay = document.getElementById(gallery.opens) as
          (HTMLElement & { open(): void }) | null;
        overlay?.open();
        await settle();
      }
      if (gallery.isFocused) await tabInto();
      // An overlay opened on mount: wait out its entering frames.
      while (document.querySelector('[data-entering]')) {
        await new Promise(requestAnimationFrame);
      }
      // Past the viewport's edge, a screenshot gets no pixels.
      expect(page.container.getBoundingClientRect().right).toBeLessThanOrEqual(
        innerWidth,
      );
      await expect
        .element(browserPage.elementLocator(page.container))
        .toMatchScreenshot(`${gallery.name}-${mode}`, COMPARISON);
    });
  });
});
