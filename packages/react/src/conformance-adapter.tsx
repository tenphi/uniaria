/**
 * The React adapter's side of the mount contract (root AGENTS.md → The mount
 * contract): renders a conformance template as React elements, spreading
 * `ui.parts.<name>` onto part elements, inside StrictMode so every scenario
 * also runs through a double mount. Test support only; not exported.
 */

import type { AnyDefinition, Instance } from '@uniaria/core';
import { answers, callbackName } from '@uniaria/core';
import { button } from '@uniaria/core/button';
import { checkbox } from '@uniaria/core/checkbox';
import { checkboxGroup } from '@uniaria/core/checkbox-group';
import { autocomplete } from '@uniaria/core/autocomplete';
import { combobox } from '@uniaria/core/combobox';
import { form } from '@uniaria/core/form';
import { dialog } from '@uniaria/core/dialog';
import { popover } from '@uniaria/core/popover';
import { radio } from '@uniaria/core/radio';
import { radioGroup } from '@uniaria/core/radio-group';
import { toggleSwitch } from '@uniaria/core/switch';
import { splitter } from '@uniaria/core/splitter';
import { tabs } from '@uniaria/core/tabs';
import { disclosure } from '@uniaria/core/disclosure';
import { disclosureGroup } from '@uniaria/core/disclosure-group';
import { field } from '@uniaria/core/field';
import { fieldset } from '@uniaria/core/fieldset';
import { listbox } from '@uniaria/core/listbox';
import { menu } from '@uniaria/core/menu';
import { menuList } from '@uniaria/core/menu-list';
import { numberField } from '@uniaria/core/number-field';
import { select } from '@uniaria/core/select';
import { slider } from '@uniaria/core/slider';
import { tagField } from '@uniaria/core/tag-field';
import { tagGroup } from '@uniaria/core/tag-group';
import { textField } from '@uniaria/core/text-field';
import { toggleButton } from '@uniaria/core/toggle-button';
import { toolbar } from '@uniaria/core/toolbar';
import { tooltip } from '@uniaria/core/tooltip';
import { tree } from '@uniaria/core/tree';
import { virtualizer } from '@uniaria/core/virtual';
import type {
  ConformanceAdapter,
  TemplateComponent,
  TemplateElement,
  TemplateNode,
  TemplateRows,
} from '@uniaria/testing';
import { VIRTUALIZER, isNested, isRows } from '@uniaria/testing';
import type { ReactNode } from 'react';
import { StrictMode, createElement, useContext } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

import { OwnerContext, OwnerProvider } from './owner';
import { reactPropName, reactPropValue, reactStyleName } from './props';
import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** Definitions by component name, as conformance suites name them. */
const definitions: Readonly<Record<string, AnyDefinition>> = {
  button,
  'toggle-button': toggleButton,
  field,
  fieldset,
  'text-field': textField,
  checkbox,
  'checkbox-group': checkboxGroup,
  switch: toggleSwitch,
  radio,
  'radio-group': radioGroup,
  dialog,
  popover,
  tooltip,
  'number-field': numberField,
  listbox,
  select,
  autocomplete,
  combobox,
  form,
  tabs,
  disclosure,
  'disclosure-group': disclosureGroup,
  slider,
  splitter,
  toolbar,
  'menu-list': menuList,
  menu,
  'tag-group': tagGroup,
  'tag-field': tagField,
  tree,
};

/** Form values a consumer would pass as defaults in React. */
const UNCONTROLLED: Readonly<Record<string, string>> = {
  value: 'defaultValue',
  checked: 'defaultChecked',
};

/** A `style` attribute as the object React takes. */
function styleObject(value: string): Record<string, string> {
  const style: Record<string, string> = {};
  for (const declaration of value.split(';')) {
    const colon = declaration.indexOf(':');
    if (colon === -1) continue;
    const name = declaration.slice(0, colon).trim();
    if (name) style[reactStyleName(name)] = declaration.slice(colon + 1).trim();
  }
  return style;
}

function templateProps(node: TemplateElement): Record<string, unknown> {
  const props: Record<string, unknown> = {};
  const isFormControl = ['input', 'textarea', 'select'].includes(node.tag);
  for (const [name, value] of Object.entries(node.attrs)) {
    if (name === 'style') {
      props.style = styleObject(value);
      continue;
    }
    const prop = (isFormControl && UNCONTROLLED[name]) || reactPropName(name);
    props[prop] = reactPropValue(prop, value);
  }
  return props;
}

/** Props with `VIRTUALIZER` replaced by the virtualizer it stands for. */
function resolveProps(
  props: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    result[key] = value === VIRTUALIZER ? virtualizer : value;
  }
  return result;
}

/**
 * Spreads part props onto part elements: `ui.parts.<name>`, or for an item
 * part `ui.getItemProps(part, key)` with the key the template gives as
 * `data-key`, as a consumer mapping its items would. Rows rendered from
 * state are keyed by part and `data-key`, so a row that stays keeps its
 * element.
 */
function renderNodes(
  nodes: readonly TemplateNode[],
  ui: BehaviorHandle<AnyDefinition>,
  isKeyed = false,
): ReactNode[] {
  const itemParts: readonly string[] = ui.instance.definition.itemParts ?? [];
  return nodes.map((node, index) => {
    if (typeof node === 'string') return node;
    if (isNested(node)) return createElement(Nested, { key: index, node });
    if (isRows(node)) return createElement(Rows, { key: index, node, ui });
    const dataKey = node.attrs['data-key'];
    const props: Record<string, unknown> = {
      key:
        isKeyed && dataKey !== undefined ? `${node.part}\n${dataKey}` : index,
      ...templateProps(node),
    };
    if (node.part !== undefined) {
      const key = node.attrs['data-key'];
      Object.assign(
        props,
        itemParts.includes(node.part) && key !== undefined
          ? ui.getItemProps(node.part, key)
          : (ui.parts as Readonly<Record<string, unknown>>)[node.part],
      );
      // A consumer's id goes after the spread, where it overrides the
      // part's (root AGENTS.md → DOM, lifecycle and SSR).
      if (node.attrs.id !== undefined) props.id = node.attrs.id;
      // So does an `aria-haspopup`, which a menu's trigger keeps (Menu
      // spec, Anatomy) when the consumer writes it there.
      if (node.attrs['aria-haspopup'] !== undefined) {
        props['aria-haspopup'] = node.attrs['aria-haspopup'];
      }
      // So does a consumer's inline style, merged over the part's, as
      // `style={{ ...part.style, ...own }}` writes it.
      if (node.attrs.style !== undefined) {
        props.style = {
          ...(props.style as Record<string, string> | undefined),
          ...styleObject(node.attrs.style),
        };
      }
    }
    return createElement(
      node.tag,
      props,
      ...renderNodes(node.children, ui, isKeyed),
    );
  });
}

const NONE: readonly string[] = [];

/**
 * Rows from the component's `renderedKeys` and `renderedSections`, in a
 * component of their own, as the virtualization spec's consumer writes
 * them: a change of the rendered set renders this, never the owner.
 */
function Rows({
  node,
  ui,
}: {
  readonly node: TemplateRows;
  readonly ui: BehaviorHandle<AnyDefinition>;
}) {
  const keys = useBehaviorState(
    ui,
    (state: { renderedKeys?: readonly string[] }) => state.renderedKeys ?? NONE,
  );
  const sections = useBehaviorState(
    ui,
    (state: { renderedSections?: readonly string[] }) =>
      state.renderedSections ?? NONE,
  );
  return renderNodes(node.rows({ keys, sections }), ui, true);
}

function definitionOf(component: string): AnyDefinition {
  const definition = definitions[component];
  if (!definition) {
    throw new Error(`No definition registered for "${component}".`);
  }
  return definition;
}

/**
 * A component nested in the template, rendered as a consumer would: its own
 * `useBehavior()`, inside its owner's provider.
 */
function Nested({ node }: { readonly node: TemplateComponent }) {
  const definition = definitionOf(node.component);
  // A link to the component it sits in directly, passed as a consumer
  // would: `useBehavior(button, { tooltip: hint.instance })`.
  const parent = useContext(OwnerContext)?.instance;
  const links: Record<string, unknown> = {};
  for (const key of definition.links ?? []) {
    if (parent && answers(parent.definition, key)) links[key.name] = parent;
  }
  const ui = useBehavior(definition, { ...links, ...node.props } as never);
  return createElement(
    OwnerProvider,
    { owner: ui.instance },
    ...renderNodes(node.children, ui),
  );
}

interface HarnessProps {
  readonly definition: AnyDefinition;
  readonly props: Readonly<Record<string, unknown>>;
  readonly template: readonly TemplateNode[];
  readonly onRender: () => void;
  readonly onInstance: (instance: Instance, actions: object) => void;
}

function Harness({
  definition,
  props,
  template,
  onRender,
  onInstance,
}: HarnessProps) {
  onRender();
  const ui = useBehavior(definition, props as never);
  onInstance(ui.instance, ui.actions);
  // Components nested in the template find this one as their owner.
  return createElement(
    OwnerProvider,
    { owner: ui.instance },
    ...renderNodes(template, ui),
  );
}

export const reactAdapter: ConformanceAdapter = {
  name: 'react',
  async mount({ component, props, template, events, record, container }) {
    const definition = definitionOf(component);
    let renders = 0;
    let instance: Instance | undefined;
    let actions: object = {};
    let current = resolveProps(props);
    // Records each event, then calls the scenario's own handler of the
    // same name, if any, and returns what it returned: an action event's
    // wait (change details spec, Action events).
    const callbacks: Record<string, (...args: unknown[]) => unknown> = {};
    for (const name of events) {
      const key = callbackName(name);
      callbacks[key] = (detail, ...rest) => {
        record(name, detail);
        const handler = current[key];
        return typeof handler === 'function'
          ? (handler as (...args: unknown[]) => unknown)(detail, ...rest)
          : undefined;
      };
    }

    const root = createRoot(container);
    const render = () =>
      flushSync(() =>
        root.render(
          createElement(
            StrictMode,
            null,
            createElement(Harness, {
              definition,
              props: { ...current, ...callbacks },
              template,
              onRender: () => renders++,
              onInstance: (next, nextActions) => {
                instance = next;
                actions = nextActions;
              },
            }),
          ),
        ),
      );
    render();

    return {
      async setProps(next) {
        current = { ...current, ...resolveProps(next) };
        render();
      },
      state: () => instance!.getState() as Readonly<Record<string, unknown>>,
      async call(action, ...args) {
        // The handle's `actions`, as a consumer calls them.
        return await (
          actions as Record<string, (...args: readonly unknown[]) => unknown>
        )[action]!(...args);
      },
      renderCount: () => renders,
      async unmount() {
        root.unmount();
      },
    };
  },
};
