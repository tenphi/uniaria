import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { AnyDefinition, OwnerLink } from '@uniaria/core';
import { format, resolveConfig } from 'prettier';
import { describe, expect, it } from 'vitest';

import { customElementsManifest, htmlCustomData } from './metadata';
import type { ElementDocs, ElementEntry } from './metadata';

/**
 * Writes the files instead of comparing them: `pnpm metadata`, after a
 * definition's parts, props, events or actions change.
 */
const shouldWrite = process.env.UNIARIA_WRITE_METADATA === '1';

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const read = (path: string) => readFileSync(at(path), 'utf8');

const isDefinition = (value: unknown, name: string): value is AnyDefinition =>
  typeof value === 'object' &&
  value !== null &&
  'schema' in value &&
  (value as { name?: unknown }).name === name;

/** A table cell's text, without Markdown links or escaped pipes. */
const plain = (cell: string) =>
  cell
    .replaceAll('\\|', '|')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .trim();

/** The rows of every table under `## <heading>`, by column name. */
function tables(page: string, heading: string): Record<string, string>[] {
  const start = page.indexOf(`\n## ${heading}\n`);
  if (start < 0) return [];
  const end = page.indexOf('\n## ', start + 1);
  const lines = page.slice(start, end < 0 ? undefined : end).split('\n');
  const cells = (line: string) =>
    line
      .trim()
      .slice(1, -1)
      .split(/(?<!\\)\|/)
      .map(plain);
  const rows: Record<string, string>[] = [];
  let header: string[] | null = null;
  for (const [index, line] of lines.entries()) {
    if (!line.startsWith('|')) {
      header = null;
      continue;
    }
    if (!header) {
      if (lines[index + 1]?.startsWith('| -')) header = cells(line);
      continue;
    }
    if (line.startsWith('| -')) continue;
    const row = cells(line);
    rows.push(
      Object.fromEntries(header.map((name, i) => [name, row[i] ?? ''])),
    );
  }
  return rows;
}

/** The names a row's first cell gives in code: `` `isOpen` `` → `isOpen`. */
const keysOf = (cell: string | undefined) =>
  [...(cell ?? '').matchAll(/`([^`]+)`/g)].map((match) => match[1]!);

/** What a component's page says of its props, parts and events. */
function docsOf(page: string): ElementDocs {
  const props = new Map<string, { type?: string; description: string }>();
  for (const row of tables(page, 'Props')) {
    const type = row.Type?.replaceAll('`', '');
    for (const key of keysOf(row.Prop)) {
      props.set(key, {
        ...(type && type !== '—' ? { type } : {}),
        description: row.Description ?? '',
      });
    }
  }
  const parts = new Map<string, string>();
  for (const row of tables(page, 'Anatomy')) {
    for (const key of keysOf(row.Part)) parts.set(key, row.Notes ?? '');
  }
  const events = new Map<string, string>();
  for (const row of tables(page, 'Events')) {
    for (const key of keysOf(row.Event)) events.set(key, row.When ?? '');
  }
  return { props, parts, events };
}

/** Every registering entry in `package.json`, with its definition. */
async function entries(): Promise<ElementEntry[]> {
  const manifest = JSON.parse(read('../package.json')) as {
    exports: Record<string, unknown>;
  };
  const names = Object.keys(manifest.exports)
    .filter((key) => key !== '.' && !key.endsWith('.json'))
    .map((key) => key.slice(2));
  return Promise.all(
    names.map(async (entry) => {
      const module = (await import(`@uniaria/core/${entry}`)) as Record<
        string,
        unknown
      >;
      const definition = Object.values(module).find((value) =>
        isDefinition(value, entry),
      );
      if (!definition) throw new Error(`No definition named "${entry}".`);
      const className = /export const (Uni\w+)/.exec(
        read(`./${entry}.ts`),
      )?.[1];
      if (!className) throw new Error(`No class exported by ${entry}.ts.`);
      // An owned element without a page of its own (`<uni-radio>`) is on
      // its owner's.
      const owner = (definition as { owner?: OwnerLink }).owner;
      const page = existsSync(at(`../../../docs/components/${entry}.mdx`))
        ? entry
        : owner?.definition.name;
      if (!page) throw new Error(`No docs page for ${entry}.`);
      const text = read(`../../../docs/components/${page}.mdx`);
      const description =
        page === entry
          ? /^description:\s*(.+)$/m
              .exec(text)?.[1]
              ?.trim()
              .replace(/^(['"])(.*)\1$/, '$2')
              .replaceAll("''", "'")
          : `One ${entry} of a \`<uni-${page}>\`, inside it or linked by its id through the \`${owner!.attribute}\` attribute.`;
      if (!description) throw new Error(`No description on ${page}.mdx.`);
      return {
        definition,
        entry,
        className,
        description,
        page,
        ...(page === entry ? { docs: docsOf(text) } : {}),
      };
    }),
  );
}

async function formatted(path: string, value: unknown): Promise<string> {
  const file = at(path);
  const options = await resolveConfig(file);
  return format(JSON.stringify(value), { ...options, filepath: file });
}

describe('editor metadata', async () => {
  const all = await entries();
  const files = {
    '../custom-elements.json': await formatted(
      '../custom-elements.json',
      customElementsManifest(all),
    ),
    '../html-custom-data.json': await formatted(
      '../html-custom-data.json',
      htmlCustomData(all),
    ),
  };

  it.each(Object.keys(files))('%s follows the definitions', (path) => {
    const expected = files[path as keyof typeof files];
    if (shouldWrite) writeFileSync(at(path), expected);
    expect(
      read(path),
      `${path.slice(3)} is out of date: run \`pnpm metadata\`.`,
    ).toBe(expected);
  });

  it('describes an element’s attributes, properties, events and actions', () => {
    const manifest = customElementsManifest(all);
    const select = manifest.modules.find(
      (module) => module.path === 'dist/select.js',
    )!;
    const [declaration] = select.declarations;
    expect(declaration).toMatchObject({
      name: 'UniSelect',
      tagName: 'uni-select',
      customElement: true,
    });
    const attributes = declaration!.attributes.map((each) => each.name);
    expect(attributes).toEqual(
      expect.arrayContaining(['placeholder', 'disabled', 'default-open']),
    );
    expect(declaration!.members).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'field', name: 'isOpen' }),
        expect.objectContaining({
          kind: 'field',
          name: 'defaultOpen',
          attribute: 'default-open',
        }),
        expect.objectContaining({ kind: 'method', name: 'open' }),
      ]),
    );
    expect(declaration!.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'openchange',
          type: { text: 'CustomEvent<boolean>' },
        }),
      ]),
    );
    expect(select.exports).toContainEqual(
      expect.objectContaining({
        kind: 'custom-element-definition',
        name: 'uni-select',
      }),
    );
  });

  it('lists each part marker with the components it belongs to', () => {
    const data = htmlCustomData(all);
    const values = (name: string) =>
      data.globalAttributes.find((each) => each.name === name)!.values!;
    expect(values('data-uni').map((each) => each.name)).toContain('select');
    expect(values('data-uni-part').map((each) => each.name)).toContain(
      'dialog-trigger',
    );
    const option = values('data-element').find(
      (each) => each.name === 'Option',
    )!;
    expect(option.description.value).toContain('<uni-select>');
    expect(option.description.value).toContain('<uni-listbox>');
    expect(option.description.value).toContain('data-key');
    const checkbox = data.tags.find((tag) => tag.name === 'uni-checkbox')!;
    expect(checkbox.attributes).toContainEqual(
      expect.objectContaining({ name: 'disabled', valueSet: 'v' }),
    );
    expect(checkbox.attributes.map((each) => each.name)).toContain('group');
  });
});
