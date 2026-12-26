/**
 * Editor metadata (#128): what editors and coding agents need to know of
 * the elements, written from each definition's schema and parts, so it
 * can't drift from them.
 *
 * - **A Custom Elements Manifest** (`custom-elements.json`, schema 2.1.0):
 *   every `<uni-*>` tag with its attributes, properties, events and
 *   actions, in the module that registers it.
 * - **VS Code HTML custom data** (`html-custom-data.json`): the tags and
 *   their attributes, with the values a union type allows, and the part
 *   markers as global attributes: `data-uni`, `data-uni-part` and
 *   `data-element`, whose values list the components each one is a part of
 *   (VS Code can't scope a value by its ancestor), plus `data-key` and
 *   `data-text-value`.
 * - **Words** come from the component's docs page where it has them (its
 *   Props, Anatomy and Events tables), else from the schema.
 *
 * `metadata.test.ts` compares both with the files in the package and
 * writes them with `pnpm metadata`. Nothing here ships in a bundle.
 */

import type {
  AnyDefinition,
  LinkKey,
  OwnerLink,
  PropInfo,
} from '@uniaria/core';
import { domEventName, partMarker } from '@uniaria/core';

/** What a component's docs page says, by prop, part and DOM event name. */
export interface ElementDocs {
  readonly props: ReadonlyMap<
    string,
    { readonly type?: string; readonly description: string }
  >;
  readonly parts: ReadonlyMap<string, string>;
  readonly events: ReadonlyMap<string, string>;
}

/** One element as the package registers it. */
export interface ElementEntry {
  readonly definition: AnyDefinition;
  /** The entry's name, as in `@uniaria/elements/<entry>`. */
  readonly entry: string;
  /** The class the entry exports: `UniSelect`. */
  readonly className: string;
  /** One sentence on what it is, from its docs page. */
  readonly description: string;
  /** Its docs page, as in `docs/components/<page>.mdx`. */
  readonly page: string;
  readonly docs?: ElementDocs;
}

const SITE = 'https://uniaria.tenphi.me';

const tagOf = (definition: AnyDefinition) => `uni-${definition.name}`;
const docsOf = (entry: ElementEntry) => `${SITE}/components/${entry.page}/`;

/** The first sentence of `text`. */
const firstSentence = (text: string) =>
  /^.*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text;

function typeText(entry: ElementEntry, info: PropInfo): string {
  const documented = entry.docs?.props.get(info.key)?.type;
  if (documented) return documented;
  if (info.type !== 'json') return info.type;
  if (Array.isArray(info.defaultValue)) return 'unknown[]';
  return info.defaultValue === null ? 'unknown' : 'object';
}

/** The string literals a union type allows: `'top' | 'bottom'`. */
function literals(type: string): string[] | undefined {
  const parts = type.split('|').map((part) => part.trim());
  if (parts.length < 2) return undefined;
  const values = parts.map((part) => /^'([^']*)'$/.exec(part)?.[1]);
  return values.every((value) => value !== undefined)
    ? (values as string[])
    : undefined;
}

/** A default as source text, for a value that has one worth showing. */
function defaultText(value: unknown): string | undefined {
  if (value === undefined || typeof value === 'function') return undefined;
  if (Array.isArray(value) && value.length === 0) return '[]';
  if (value !== null && typeof value === 'object') return undefined;
  // JSON has no `Infinity`: it would say `null`.
  return typeof value === 'number' ? String(value) : JSON.stringify(value);
}

function propDescription(entry: ElementEntry, key: string, fallback: string) {
  return entry.docs?.props.get(key)?.description ?? fallback;
}

interface AttributeInfo {
  readonly name: string;
  readonly description: string;
  readonly type: string;
  readonly default?: string;
  readonly fieldName?: string;
}

/** Every attribute the element observes, in its own order. */
function attributesOf(entry: ElementEntry): AttributeInfo[] {
  const { definition } = entry;
  const attributes: AttributeInfo[] = [];
  for (const info of definition.schema.props) {
    if (info.attribute === false) continue;
    const value = defaultText(info.defaultValue);
    const isBindable = info.kind === 'bindable';
    const field = isBindable ? info.defaultKey! : info.key;
    attributes.push({
      name: info.attribute,
      description: propDescription(
        entry,
        field,
        isBindable
          ? `The starting \`${info.key}\`, while the \`${info.key}\` property is unset.`
          : `Sets \`${info.key}\`.`,
      ),
      type: typeText(entry, info),
      ...(value === undefined ? {} : { default: value }),
      fieldName: field,
    });
  }
  const owner = (definition as { owner?: OwnerLink }).owner;
  if (owner) {
    attributes.push({
      name: owner.attribute,
      description: `The id of the \`<${tagOf(owner.definition)}>\` it belongs to, when it doesn't sit inside one.`,
      type: 'string',
    });
  }
  for (const key of (definition.links ?? []) as readonly LinkKey[]) {
    attributes.push({
      name: key.attribute ?? key.name,
      description: propDescription(
        entry,
        key.name,
        `The id of the element its \`${key.name}\` link names${
          key.isInherited ? '; an empty value means none' : ''
        }.`,
      ),
      type: 'string',
    });
  }
  return attributes;
}

function eventsOf(entry: ElementEntry) {
  const { definition } = entry;
  const changes = new Map(
    definition.schema.props.flatMap((info) =>
      info.changeEvent ? [[info.changeEvent, info] as const] : [],
    ),
  );
  return definition.schema.events.map((event) => {
    const name = domEventName(event);
    const info = changes.get(event);
    const documented = entry.docs?.events.get(name);
    if (!info) {
      return {
        name,
        type: { text: 'CustomEvent' },
        description:
          documented ?? `\`${event}\`, with its details in \`detail\`.`,
      };
    }
    const cancel = `\`detail\` is the new \`${info.key}\`, and \`reason\`, \`source\` and \`event\` say why. Cancelable: \`preventDefault()\` keeps the value.`;
    return {
      name,
      type: { text: `CustomEvent<${typeText(entry, info)}>` },
      description: documented ? `${documented} ${cancel}` : cancel,
    };
  });
}

function membersOf(entry: ElementEntry) {
  const { definition } = entry;
  const members: Record<string, unknown>[] = [];
  for (const info of definition.schema.props) {
    const value = defaultText(info.defaultValue);
    const isBindable = info.kind === 'bindable';
    const type = { text: typeText(entry, info) };
    members.push({
      kind: 'field',
      name: info.key,
      type,
      description: isBindable
        ? `${propDescription(entry, info.key, `The current \`${info.key}\`.`)} Reads the current value; setting it controls the value, and \`undefined\` lets it go.`
        : propDescription(entry, info.key, `The \`${info.key}\` prop.`),
      ...(value === undefined || isBindable ? {} : { default: value }),
      ...(info.attribute === false || isBindable
        ? {}
        : { attribute: info.attribute }),
    });
    if (isBindable) {
      members.push({
        kind: 'field',
        name: info.defaultKey!,
        type,
        description: propDescription(
          entry,
          info.defaultKey!,
          `The starting \`${info.key}\`, while \`${info.key}\` is unset.`,
        ),
        ...(value === undefined ? {} : { default: value }),
        ...(info.attribute === false ? {} : { attribute: info.attribute }),
      });
    }
  }
  if ((definition as { owner?: OwnerLink }).owner) {
    members.push({
      kind: 'field',
      name: 'owner',
      type: { text: 'Instance | undefined' },
      description:
        'The instance it belongs to, in place of its attribute or the element around it.',
    });
  }
  members.push({
    kind: 'field',
    name: 'instance',
    type: { text: 'Instance' },
    readonly: true,
    description: 'The behavior instance the element drives.',
  });
  for (const action of definition.actions ?? []) {
    members.push({
      kind: 'method',
      name: action,
      description: `The \`${action}\` action, as \`instance.actions.${action}()\`.`,
    });
  }
  return members;
}

/** The Custom Elements Manifest for `entries`. */
export function customElementsManifest(entries: readonly ElementEntry[]) {
  return {
    schemaVersion: '2.1.0',
    readme: 'README.md',
    modules: entries.map((entry) => {
      const { definition, className } = entry;
      const path = `dist/${entry.entry}.js`;
      const declaration = { name: className, module: path };
      return {
        kind: 'javascript-module',
        path,
        declarations: [
          {
            kind: 'class',
            name: className,
            description: entry.description,
            customElement: true,
            tagName: tagOf(definition),
            superclass: { name: 'HTMLElement' },
            attributes: attributesOf(entry).map((attribute) => ({
              name: attribute.name,
              description: attribute.description,
              type: { text: attribute.type },
              ...(attribute.default === undefined
                ? {}
                : { default: attribute.default }),
              ...(attribute.fieldName === undefined
                ? {}
                : { fieldName: attribute.fieldName }),
            })),
            members: membersOf(entry),
            events: eventsOf(entry),
          },
        ],
        exports: [
          { kind: 'js', name: className, declaration },
          {
            kind: 'custom-element-definition',
            name: tagOf(definition),
            declaration,
          },
        ],
      };
    }),
  };
}

/** A marker's value, with a line for each component it's a part of. */
type MarkerValues = Map<string, string[]>;

function addValue(values: MarkerValues, name: string, line: string): void {
  values.set(name, [...(values.get(name) ?? []), line]);
}

const markdown = (value: string) => ({ kind: 'markdown', value });

const listed = (values: MarkerValues) =>
  [...values]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, lines]) => ({
      name,
      description: markdown(lines.map((line) => `- ${line}`).join('\n')),
    }));

/** VS Code's HTML custom data for `entries`. */
export function htmlCustomData(entries: readonly ElementEntry[]) {
  const roots: MarkerValues = new Map();
  const outside: MarkerValues = new Map();
  const inside: MarkerValues = new Map();
  for (const entry of entries) {
    const { definition } = entry;
    const tag = `\`<${tagOf(definition)}>\``;
    const itemParts = definition.itemParts ?? [];
    for (const part of [...definition.parts, ...itemParts]) {
      const isOutside = definition.outsideParts?.includes(part) ?? false;
      const [attribute, value] = partMarker(definition.name, part, isOutside);
      const notes = entry.docs?.parts.get(part);
      const about = notes ? `: ${firstSentence(notes)}` : '.';
      if (attribute === 'data-uni') {
        addValue(roots, value, `The root of ${tag}${about}`);
      } else if (attribute === 'data-uni-part') {
        addValue(
          outside,
          value,
          `\`${part}\` of ${tag}, outside its root${about}`,
        );
      } else {
        const item = itemParts.includes(part)
          ? ', an item: give it a `data-key`'
          : '';
        addValue(inside, value, `\`${part}\` of ${tag}${item}${about}`);
      }
    }
  }
  return {
    version: 1.1,
    tags: entries.map((entry) => ({
      name: tagOf(entry.definition),
      description: markdown(entry.description),
      attributes: attributesOf(entry).map((attribute) => {
        const values = literals(attribute.type);
        return {
          name: attribute.name,
          description: markdown(attribute.description),
          ...(attribute.type === 'boolean' ? { valueSet: 'v' } : {}),
          ...(values ? { values: values.map((name) => ({ name })) } : {}),
        };
      }),
      references: [{ name: 'UniAria', url: docsOf(entry) }],
    })),
    globalAttributes: [
      {
        name: 'data-uni',
        description: markdown(
          "Marks a UniAria component's root, by the component's name. Styles and the testing helpers find the component by it.",
        ),
        values: listed(roots),
      },
      {
        name: 'data-uni-part',
        description: markdown(
          "Marks a UniAria part outside its component's root, like an overlay's trigger.",
        ),
        values: listed(outside),
      },
      {
        name: 'data-element',
        description: markdown(
          "Marks a UniAria part inside its component, by the part's capitalized name. Any other value is your own sub-element.",
        ),
        values: listed(inside),
      },
      {
        name: 'data-key',
        description: markdown(
          'The key of an item part (an option, a tab), unique within its component. An item without one is left alone.',
        ),
      },
      {
        name: 'data-text-value',
        description: markdown(
          'The text an item is matched by, in typeahead and filtering, in place of its own text.',
        ),
      },
    ],
  };
}
