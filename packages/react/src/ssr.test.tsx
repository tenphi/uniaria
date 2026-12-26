import { defineBehavior } from '@uniaria/core';
import { button } from '@uniaria/core/button';
import { checkbox } from '@uniaria/core/checkbox';
import { checkboxGroup } from '@uniaria/core/checkbox-group';
import { colorArea } from '@uniaria/core/color-area';
import { colorPicker } from '@uniaria/core/color-picker';
import { colorSlider } from '@uniaria/core/color-slider';
import { combobox } from '@uniaria/core/combobox';
import { dialog } from '@uniaria/core/dialog';
import { disclosure } from '@uniaria/core/disclosure';
import { disclosureGroup } from '@uniaria/core/disclosure-group';
import { field } from '@uniaria/core/field';
import { listbox } from '@uniaria/core/listbox';
import { popover } from '@uniaria/core/popover';
import {
  createCookieStorage,
  createLocalStorage,
} from '@uniaria/core/preferences';
import type { ValueStorage } from '@uniaria/core/preferences';
import { radio } from '@uniaria/core/radio';
import { radioGroup } from '@uniaria/core/radio-group';
import { rating } from '@uniaria/core/rating';
import { select } from '@uniaria/core/select';
import { slider } from '@uniaria/core/slider';
import { splitter } from '@uniaria/core/splitter';
import { toggleSwitch } from '@uniaria/core/switch';
import { tabs } from '@uniaria/core/tabs';
import { textField } from '@uniaria/core/text-field';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { OwnerProvider } from './owner';
import { useBehavior, useBehaviorState } from './use-behavior';

function Docs({ isDisabled = false }: { readonly isDisabled?: boolean }) {
  const ui = useBehavior(button, { href: '/docs', isDisabled });
  const isUnavailable = useBehaviorState(ui, (state) => state.isDisabled);
  return (
    <a {...ui.parts.root} title={isUnavailable ? 'Unavailable' : undefined}>
      Docs
    </a>
  );
}

describe('server rendering without a DOM', () => {
  it('renders the attributes UniAria owns and no handlers', () => {
    const html = renderToString(<Docs />);
    expect(html).toBe(
      '<a href="/docs" tabindex="0" data-uni="button">Docs</a>',
    );
  });

  it('renders state read through a selector', () => {
    const html = renderToString(<Docs isDisabled />);
    expect(html).toContain('role="link"');
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain('title="Unavailable"');
    expect(html).not.toContain('href');
  });
});

function Email() {
  const ui = useBehavior(field, { isInvalid: true, controlId: 'email' });
  return (
    <div {...ui.parts.root}>
      <label {...ui.parts.label}>Email</label>
      <input {...ui.parts.control} />
      <p {...ui.parts.error}>Enter a valid email</p>
    </div>
  );
}

describe('Field on the server', () => {
  it('renders ids and the label for, and links the rest on hydration', () => {
    const html = renderToString(<Email />);
    expect(html).toContain('for="email"');
    expect(html).toContain('id="email"');
    expect(html).toContain('aria-invalid="true"');
    // Only rendered parts are referenced, which is known after commit.
    expect(html).not.toContain('aria-labelledby');
    expect(html).not.toContain('aria-describedby');
  });
});

function Name() {
  const ui = useBehavior(textField, { defaultValue: 'Jane', inputId: 'name' });
  return (
    <div {...ui.parts.root}>
      <label {...ui.parts.label}>Name</label>
      <input {...ui.parts.input} />
    </div>
  );
}

describe('TextField on the server', () => {
  it('renders the starting value and the label for', () => {
    const html = renderToString(<Name />);
    expect(html).toContain('value="Jane"');
    expect(html).toContain('for="name"');
    expect(html).toContain('id="name"');
  });
});

function Terms() {
  const ui = useBehavior(checkbox, {
    defaultSelected: true,
    labelElementType: 'span',
  });
  return (
    <label {...ui.parts.root}>
      <input {...ui.parts.input} name="terms" />
      <span {...ui.parts.indicator} />
      <span {...ui.parts.label}>Accept terms</span>
    </label>
  );
}

describe('Checkbox on the server', () => {
  it('renders a checkbox in its starting state', () => {
    const html = renderToString(<Terms />);
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('checked=""');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('data-selected=""');
    expect(html).not.toContain('aria-checked');
  });
});

function Wifi() {
  const ui = useBehavior(toggleSwitch, {
    defaultSelected: true,
    labelElementType: 'span',
  });
  return (
    <label {...ui.parts.root}>
      <input {...ui.parts.input} name="wifi" />
      <span {...ui.parts.indicator} />
      <span {...ui.parts.label}>Wi-Fi</span>
    </label>
  );
}

describe('Switch on the server', () => {
  it('renders a switch in its starting state', () => {
    const html = renderToString(<Wifi />);
    expect(html).toMatch(/<input[^>]*role="switch"/);
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('checked=""');
    expect(html).toContain('data-uni="switch"');
    expect(html).not.toContain('aria-checked');
  });
});

function PlanOption({
  value,
  children,
}: {
  readonly value: string;
  readonly children: string;
}) {
  const ui = useBehavior(radio, { value, labelElementType: 'span' });
  return (
    <label {...ui.parts.root}>
      <input {...ui.parts.input} />
      <span {...ui.parts.label}>{children}</span>
    </label>
  );
}

function Plan() {
  const ui = useBehavior(radioGroup, { defaultValue: 'pro', name: 'plan' });
  return (
    <div {...ui.parts.root}>
      <span {...ui.parts.label}>Plan</span>
      <OwnerProvider owner={ui}>
        <PlanOption value="free">Free</PlanOption>
        <PlanOption value="pro">Pro</PlanOption>
      </OwnerProvider>
    </div>
  );
}

describe('RadioGroup on the server', () => {
  it("renders its radios with the group's name and value", () => {
    const html = renderToString(<Plan />);
    expect(html).toContain('role="radiogroup"');
    const radios = html.match(/<input[^>]*>/g)!;
    expect(radios).toHaveLength(2);
    for (const input of radios) {
      expect(input).toContain('type="radio"');
      expect(input).toContain('name="plan"');
    }
    expect(radios[0]).toContain('value="free"');
    expect(radios[0]).not.toContain('checked');
    expect(radios[1]).toContain('checked=""');
    expect(html).not.toContain('aria-checked');
  });
});

function Channel(props: { value?: string; isParent?: boolean; title: string }) {
  const ui = useBehavior(checkbox, {
    value: props.value,
    isParent: props.isParent,
    labelElementType: 'span',
  });
  return (
    <label {...ui.parts.root}>
      <input {...ui.parts.input} />
      <span {...ui.parts.label}>{props.title}</span>
    </label>
  );
}

function Channels({ defaultValue }: { defaultValue: readonly string[] }) {
  const ui = useBehavior(checkboxGroup, {
    allValues: ['email', 'sms'],
    defaultValue,
    name: 'channels',
  });
  return (
    <div {...ui.parts.root}>
      <OwnerProvider owner={ui}>
        <Channel isParent title="Every channel" />
        <Channel value="email" title="Email" />
        <Channel value="sms" title="SMS" />
      </OwnerProvider>
    </div>
  );
}

describe('CheckboxGroup on the server', () => {
  it("renders its parent checkbox's state from allValues", () => {
    const mixed = renderToString(<Channels defaultValue={['email']} />);
    const [mixedParent] = mixed.match(/<label[^>]*>/g)!;
    expect(mixedParent).toContain('data-indeterminate=""');
    expect(mixedParent).not.toContain('data-selected');

    const all = renderToString(<Channels defaultValue={['email', 'sms']} />);
    const [parent, email] = all.match(/<input[^>]*>/g)!;
    expect(parent).toContain('checked=""');
    // It submits nothing, and lists its checkboxes only once they start.
    expect(parent).not.toContain('name=');
    expect(parent).not.toContain('aria-controls');
    expect(email).toContain('name="channels"');
  });
});

function Question({ value, title }: { value: string; title: string }) {
  const ui = useBehavior(disclosure, { value });
  return (
    <div {...ui.parts.root}>
      <h3>
        <button {...ui.parts.trigger}>{title}</button>
      </h3>
      <div {...ui.parts.panel}>{title} answered.</div>
    </div>
  );
}

function Faq() {
  const ui = useBehavior(disclosureGroup, { defaultValue: ['shipping'] });
  return (
    <div {...ui.parts.root}>
      <OwnerProvider owner={ui}>
        <Question value="shipping" title="Shipping" />
        <Question value="returns" title="Returns" />
      </OwnerProvider>
    </div>
  );
}

describe('DisclosureGroup on the server', () => {
  it('renders the panel of the expanded disclosure shown, and the others hidden', () => {
    const html = renderToString(<Faq />);
    const [shipping, returns] = html.match(/<button[^>]*>/g)!;
    expect(shipping).toContain('aria-expanded="true"');
    expect(returns).toContain('aria-expanded="false"');
    const [open, closed] = html.match(/<div[^>]*role="group"[^>]*>/g)!;
    expect(open).not.toMatch(/\shidden[\s=>]/);
    expect(open).toContain('--panel-height:auto');
    expect(closed).toMatch(/\shidden[\s=>]/);
    expect(closed).toContain('aria-hidden="true"');
    expect(closed).toContain('--panel-height:0px');
  });
});

function Confirm() {
  const ui = useBehavior(dialog, { defaultOpen: true });
  return (
    <>
      <button {...ui.parts.trigger}>Delete file</button>
      <dialog {...ui.parts.root}>
        <h2 {...ui.parts.title}>Delete file</h2>
        <button {...ui.parts.close}>Cancel</button>
      </dialog>
    </>
  );
}

describe('Dialog on the server', () => {
  it('renders a closed dialog, even one open by default', () => {
    const html = renderToString(<Confirm />);
    const tag = html.match(/<dialog[^>]*>/)![0];
    // `open` would open it non-modally; it opens after hydration.
    expect(tag).not.toMatch(/\sopen[\s=>]/);
    expect(tag).toContain('tabindex="-1"');
    // Only rendered parts are referenced, which is known after commit.
    expect(tag).not.toContain('aria-labelledby');
    expect(html).toContain('type="button"');
  });
});

function SizePicker() {
  const ui = useBehavior(popover, {});
  return (
    <>
      <button {...ui.parts.trigger}>Size</button>
      <div {...ui.parts.root}>
        <input aria-label="Width" />
      </div>
    </>
  );
}

describe('Popover on the server', () => {
  it('renders a closed popover that assumes the Popover API', () => {
    const html = renderToString(<SizePicker />);
    const root = html.match(/<div[^>]*>/)![0];
    expect(root).toContain('popover="manual"');
    expect(root).toContain('role="dialog"');
    expect(root).toContain('tabindex="-1"');
    expect(root).not.toMatch(/\shidden[\s=>]/);
    // Only rendered parts are referenced, which is known after commit.
    expect(root).not.toContain('aria-labelledby');
    const trigger = html.match(/<button[^>]*>/)![0];
    expect(trigger).toContain('aria-expanded="false"');
    expect(trigger).toContain('type="button"');
  });
});

const FRUIT = [
  { key: 'apple', textValue: 'Apple' },
  { key: 'banana', textValue: 'Banana' },
];

function FruitList() {
  const ui = useBehavior(listbox, {
    items: FRUIT,
    defaultValue: ['banana'],
    listId: 'fruit',
  });
  return (
    <div {...ui.parts.root}>
      <span {...ui.parts.label}>Fruit</span>
      <ul {...ui.parts.list}>
        {FRUIT.map((item) => (
          <li
            key={item.key}
            data-key={item.key}
            {...ui.getItemProps('option', item.key)}
          >
            {item.textValue}
          </li>
        ))}
      </ul>
      <p {...ui.parts.empty}>No fruit</p>
    </div>
  );
}

describe('Listbox on the server', () => {
  it('renders its options, the selection and the tab stop', () => {
    const html = renderToString(<FruitList />);
    const [apple, banana] = html.match(/<li[^>]*>/g)!;
    expect(apple).toContain('id="fruit-option-apple"');
    expect(apple).toContain('role="option"');
    expect(apple).toContain('aria-selected="false"');
    expect(apple).toContain('tabindex="-1"');
    expect(apple).toContain('data-element="Option"');
    expect(banana).toContain('aria-selected="true"');
    expect(banana).toContain('tabindex="0"');
    const list = html.match(/<ul[^>]*>/)![0];
    expect(list).toContain('role="listbox"');
    expect(list).toContain('id="fruit"');
    expect(list).toContain('tabindex="-1"');
    expect(list).toContain('data-element="List"');
    const root = html.match(/<div[^>]*>/)![0];
    expect(root).toContain('data-uni="listbox"');
    expect(root).not.toContain('data-element');
    expect(html.match(/<p[^>]*>/)![0]).toMatch(/\shidden[\s=>]/);
  });
});

const MANAGERS = [{ key: 'npm' }, { key: 'pnpm' }];

function Install() {
  const ui = useBehavior(tabs, {
    items: MANAGERS,
    defaultValue: 'pnpm',
    listId: 'install',
  });
  const selectedKey = useBehaviorState(ui, (state) => state.selectedKey);
  return (
    <div {...ui.parts.root}>
      <div {...ui.parts.list} aria-label="Installation">
        {MANAGERS.map((item) => (
          <button key={item.key} {...ui.getItemProps('tab', item.key)}>
            {item.key}
          </button>
        ))}
      </div>
      {MANAGERS.map((item) => (
        <section key={item.key} {...ui.getItemProps('panel', item.key)}>
          {selectedKey === item.key ? `Run ${item.key}.` : null}
        </section>
      ))}
    </div>
  );
}

function Price() {
  const ui = useBehavior(slider, {
    defaultValue: [20, 80],
    formatOptions: { style: 'currency', currency: 'USD' },
  });
  return (
    <div {...ui.parts.root}>
      <span {...ui.parts.label}>Price</span>
      <div {...ui.parts.track}>
        <div {...ui.parts.thumb}>
          <input {...ui.parts.input} />
        </div>
        <div {...ui.parts.endThumb}>
          <input {...ui.parts.endInput} />
        </div>
      </div>
    </div>
  );
}

function Levels() {
  const ui = useBehavior(slider, {
    defaultValue: [20, 50, 80],
    thumbLabels: ['Low', 'Medium', 'High'],
  });
  return (
    <div {...ui.parts.root}>
      <span {...ui.parts.label}>Levels</span>
      <div {...ui.parts.track}>
        {['0', '1', '2'].map((key) => (
          <div key={key} {...ui.getItemProps('indexedThumb', key)}>
            <input {...ui.getItemProps('indexedInput', key)} />
          </div>
        ))}
      </div>
    </div>
  );
}

describe('Slider on the server', () => {
  it('renders three indexed thumbs in place, each with its bounds and name', () => {
    const html = renderToString(<Levels />);
    const root = html.match(/<div[^>]*>/)![0];
    expect(root).toContain('--slider-start:20%');
    expect(root).toContain('--slider-end:80%');
    expect(root).toContain('--slider-position-1:50%');
    const middle = html.match(/<input[^>]*>/g)![1]!;
    expect(middle).toContain('min="20"');
    expect(middle).toContain('max="80"');
    expect(middle).toContain('value="50"');
    expect(middle).toContain('aria-valuetext="50"');
    expect(middle).toContain('aria-label="Medium"');
    expect(html).toContain('--slider-position:50%');
  });

  it('renders each thumb in place, with its bounds, value and name', () => {
    const html = renderToString(<Price />);
    const root = html.match(/<div[^>]*>/)![0];
    expect(root).toContain('role="group"');
    expect(root).toContain('--slider-start:20%');
    expect(root).toContain('--slider-end:80%');
    expect(root).toContain('--slider-position-0:20%');
    const [start, end] = html.match(/<input[^>]*>/g)!;
    expect(start).toContain('type="range"');
    expect(start).toContain('min="0"');
    expect(start).toContain('max="80"');
    expect(start).toContain('value="20"');
    expect(start).toContain('aria-label="Minimum"');
    expect(start).toContain('aria-valuetext="$20.00"');
    expect(end).toContain('min="20"');
    expect(end).toContain('value="80"');
    expect(html).toContain('--slider-position:80%');
  });
});

describe('Tabs on the server', () => {
  it('renders the tab shown, its tab stop, and every other panel hidden', () => {
    const html = renderToString(<Install />);
    const [npm, pnpm] = html.match(/<button[^>]*>/g)!;
    expect(npm).toContain('id="install-tab-npm"');
    expect(npm).toContain('role="tab"');
    expect(npm).toContain('aria-selected="false"');
    expect(npm).toContain('tabindex="-1"');
    expect(pnpm).toContain('aria-selected="true"');
    expect(pnpm).toContain('tabindex="0"');
    const [first, second] = html.match(/<section[^>]*>/g)!;
    expect(first).toContain('role="tabpanel"');
    expect(first).toMatch(/\shidden[\s=>]/);
    expect(second).not.toMatch(/\shidden[\s=>]/);
    expect(second).toContain('tabindex="0"');
    expect(html).toContain('Run pnpm.');
    expect(html).not.toContain('Run npm.');
    expect(html.match(/<div[^>]*>/g)![1]).toContain('role="tablist"');
  });
});

/** A file tree in pixels beside an editor, saved under `editor-layout`. */
function Editor({ storage }: { readonly storage: ValueStorage }) {
  const ui = useBehavior(splitter, {
    panels: [
      { key: 'files', defaultSize: '240px', minSize: '160px' },
      { key: 'editor', defaultSize: '480px' },
    ],
    storageKey: 'editor-layout',
    storage,
  });
  return (
    <div {...ui.parts.root}>
      <nav {...ui.getItemProps('panel', 'files')}>Files</nav>
      <div {...ui.getItemProps('handle', 'files')} aria-label="Files" />
      <main {...ui.getItemProps('panel', 'editor')}>Editor</main>
    </div>
  );
}

describe('Splitter on the server', () => {
  const saved = encodeURIComponent(
    JSON.stringify({ 'files,editor': { files: 35, editor: 65 } }),
  );
  /** The style of each panel in `html`. */
  const panelStyles = (html: string) =>
    [...html.matchAll(/<(?:nav|main)[^>]*style="([^"]*)"/g)].map(
      (match) => match[1],
    );

  it('renders the layout a cookie holds as shares, over pixel default sizes', () => {
    const storage = createCookieStorage({
      cookie: `theme=dark; editor-layout=${saved}`,
    });
    const [files, editor] = panelStyles(
      renderToString(<Editor storage={storage} />),
    );
    expect(files).toContain('flex:var(--splitter-panel-flex)');
    expect(files).toContain('--splitter-panel-flex:35 1 0px');
    expect(editor).toContain('--splitter-panel-flex:65 1 0px');
  });

  it('renders the pixel default sizes without a cookie, and from a storage the server can’t read', () => {
    for (const storage of [
      createCookieStorage({ cookie: 'theme=dark' }),
      createLocalStorage(),
    ]) {
      const [files, editor] = panelStyles(
        renderToString(<Editor storage={storage} />),
      );
      expect(files).toContain('--splitter-panel-flex:0 0 240px');
      expect(editor).toContain('--splitter-panel-flex:0 0 480px');
    }
  });
});

function FruitSelect() {
  const ui = useBehavior(select, {
    items: FRUIT,
    defaultValue: ['banana'],
    triggerId: 'pick',
    listId: 'fruit',
  });
  return (
    <div {...ui.parts.root}>
      <span {...ui.parts.label}>Fruit</span>
      <button {...ui.parts.trigger}>
        <span {...ui.parts.value} />
      </button>
      <div {...ui.parts.popover}>
        <ul {...ui.parts.list}>
          {FRUIT.map((item) => (
            <li
              key={item.key}
              data-key={item.key}
              {...ui.getItemProps('option', item.key)}
            >
              {item.textValue}
            </li>
          ))}
        </ul>
      </div>
      <select {...ui.parts.hiddenSelect} name="fruit" />
    </div>
  );
}

describe('Select on the server', () => {
  it('renders the trigger, the hidden popover with its options and the hidden select', () => {
    const html = renderToString(<FruitSelect />);
    const trigger = html.match(/<button[^>]*>/)![0];
    expect(trigger).toContain('id="pick"');
    expect(trigger).toContain('role="combobox"');
    expect(trigger).toContain('aria-haspopup="listbox"');
    expect(trigger).toContain('aria-expanded="false"');
    expect(trigger).toContain('aria-controls="fruit"');
    const popover = html.match(/<div[^>]*popover[^>]*>/)![0];
    expect(popover).toContain('popover="manual"');
    expect(popover).toContain('role="presentation"');
    expect(popover).not.toContain('tabindex=');
    const [, banana] = html.match(/<li[^>]*>/g)!;
    expect(banana).toContain('aria-selected="true"');
    const hidden = html.match(/<select[^>]*>/)![0];
    expect(hidden).toContain('aria-hidden="true"');
    expect(hidden).toContain('tabindex="-1"');
  });
});

function FruitCombobox() {
  const ui = useBehavior(combobox, {
    items: FRUIT,
    defaultValue: ['banana'],
    inputId: 'pick',
    listId: 'fruit',
  });
  return (
    <div {...ui.parts.root}>
      <label {...ui.parts.label}>Fruit</label>
      <input {...ui.parts.input} />
      <button {...ui.parts.button}>▾</button>
      <div {...ui.parts.popover}>
        <ul {...ui.parts.list}>
          {FRUIT.map((item) => (
            <li
              key={item.key}
              data-key={item.key}
              {...ui.getItemProps('option', item.key)}
            >
              {item.textValue}
            </li>
          ))}
        </ul>
      </div>
      <input {...ui.parts.hiddenInput} name="fruit" />
    </div>
  );
}

describe('Combobox on the server', () => {
  it("renders the input with the value's text, the hidden popover and the hidden input", () => {
    const html = renderToString(<FruitCombobox />);
    const [input, hidden] = html.match(/<input[^>]*>/g)!;
    expect(input).toContain('id="pick"');
    expect(input).toContain('role="combobox"');
    expect(input).toContain('aria-autocomplete="list"');
    expect(input).toContain('aria-expanded="false"');
    expect(input).toContain('aria-controls="fruit"');
    expect(input).toContain('value="Banana"');
    expect(input).not.toContain('aria-activedescendant');
    expect(html).toContain('for="pick"');
    const button = html.match(/<button[^>]*>/)![0];
    expect(button).toContain('tabindex="-1"');
    expect(button).toContain('aria-label="Show suggestions"');
    const popover = html.match(/<div[^>]*popover[^>]*>/)![0];
    expect(popover).toContain('popover="manual"');
    expect(popover).toContain('role="presentation"');
    const [, banana] = html.match(/<li[^>]*>/g)!;
    expect(banana).toContain('aria-selected="true"');
    expect(banana).not.toContain('tabindex');
    expect(hidden).toContain('type="hidden"');
    expect(hidden).toContain('value="banana"');
  });
});

/** Item parts with live values: an input per key, checked for "b". */
const choices = defineBehavior({
  name: 'choices',
  parts: ['root'],
  itemParts: ['choice'],
  props: {},
  setup: () => ({}),
  connect: () => ({ root: { attrs: {} } }),
  connectItem: (_view, _part, key) => ({
    attrs: { type: 'checkbox' },
    properties: { value: `value-${key}`, checked: key === 'b' },
  }),
});

function Choices() {
  const ui = useBehavior(choices, {});
  return (
    <div {...ui.parts.root}>
      {['a', 'b'].map((key) => (
        <input key={key} {...ui.getItemProps('choice', key)} />
      ))}
    </div>
  );
}

describe('item parts on the server', () => {
  it("render each item's live values as defaults, as parts do", () => {
    const [first, second] = renderToString(<Choices />).match(/<input[^>]*>/g)!;
    expect(first).toContain('value="value-a"');
    expect(first).not.toContain('checked');
    expect(second).toContain('value="value-b"');
    expect(second).toContain('checked');
  });
});

describe('a document that a library gives the server', () => {
  it('with next to nothing in it breaks no component', () => {
    function Page() {
      const stars = useBehavior(rating, { value: 4 });
      const one = useBehavior(radio, { value: 'a' });
      return (
        <>
          <div {...stars.parts.root} />
          <input {...one.parts.input} />
        </>
      );
    }
    const html = renderToString(<Page />);
    // As linkedom's, which has no `getElementsByName()`.
    vi.stubGlobal('document', { getElementById: () => null });
    expect(renderToString(<Page />)).toBe(html);
    vi.unstubAllGlobals();
  });
});

function Hue() {
  const ui = useBehavior(colorSlider, {});
  return (
    <div {...ui.parts.root}>
      <output {...ui.parts.output} />
      <div {...ui.parts.track}>
        <div {...ui.parts.thumb}>
          <input {...ui.parts.input} />
        </div>
      </div>
    </div>
  );
}

function Shade() {
  const ui = useBehavior(colorArea, {});
  return (
    <div {...ui.parts.root}>
      <div {...ui.parts.thumb}>
        <input {...ui.parts.xInput} />
        <input {...ui.parts.yInput} />
      </div>
    </div>
  );
}

function Accent() {
  const picker = useBehavior(colorPicker, {
    name: 'accent',
    defaultValue: '#7a4dbf',
  });
  return (
    <OwnerProvider owner={picker}>
      <div {...picker.parts.root}>
        <span {...picker.parts.label}>Accent color</span>
        <Shade />
        <Hue />
        <input {...picker.parts.hiddenInput} />
      </div>
    </OwnerProvider>
  );
}

describe('ColorPicker on the server', () => {
  it('has its color in each piece, with names, places and variables', () => {
    const html = renderToString(<Accent />);
    const root = html.match(/<div[^>]*>/)![0];
    expect(root).toContain('--color-value:rgb(122 77 191)');
    const area = html.match(/<div[^>]*data-uni="color-area"[^>]*>/)![0];
    expect(area).toContain('--area-x:60%');
    expect(area).toContain('--color-hue:rgb(101 0 255)');
    const [x, y, hue, hidden] = html.match(/<input[^>]*>/g)!;
    expect(x).toContain('value="60"');
    expect(y).toContain('value="75"');
    expect(hue).toContain('value="264"');
    expect(hue).toContain('aria-label="Hue"');
    expect(hue).toContain('aria-valuetext="264°, purple"');
    expect(hidden).toContain('name="accent"');
    expect(hidden).toContain('value="#7a4dbf"');
    expect(html).toContain('--color-stops:rgb(255 0 0), ');
    expect(html).toContain('--thumb-color:rgb(101 0 255)');
  });
});
