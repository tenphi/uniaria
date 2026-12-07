#!/usr/bin/env node
/**
 * Writes the docs that `@uniaria/core` ships to coding agents (its harness,
 * `../harness`): every guide, component and API page from the repository's
 * `docs/`, as plain Markdown, and an `llms.txt` index of them, into
 * `packages/core/docs/` (gitignored). harnesspm copies them into each
 * project that installs the package, for the installed version.
 *
 * MDX turns into Markdown outside code blocks: imports go, a live demo
 * becomes its HTML in a code block, a tab becomes a bold heading, the
 * site's own components (`.astro`, such as the Copy prompt dialog) go, and
 * links to `.mdx` pages point at the `.md` copies. Pages for contributors
 * (`docs/contributing/`, `docs/_internal/`) stay out.
 *
 * Run by the package's `prepack`, and by `pnpm check:harness`.
 */

import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../../..');
const source = path.join(root, 'docs');
const target = path.resolve(import.meta.dirname, '../docs');
const SITE = 'https://uniaria.tenphi.me';

/** The sections of the index, in order, and the pages in each. */
const SECTIONS = [
  {
    title: 'Start here',
    folder: 'guide',
    pages: ['introduction', 'getting-started', 'comparison'],
  },
  { title: 'Guides', folder: 'guide' },
  { title: 'Components', folder: 'components' },
  { title: 'API', folder: 'api' },
];

/** Reads `title` and `description` from a page's frontmatter. */
function frontmatter(text) {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  const fields = {};
  for (const line of match?.[1].split('\n') ?? []) {
    const field = /^(\w+):\s*(.*)$/.exec(line);
    if (field) fields[field[1]] = field[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return { fields, body: match ? text.slice(match[0].length) : text };
}

/** The value a JSX attribute holds: `"text"`, `{name}` or `{['a']}`. */
function attribute(tag, name) {
  const match = new RegExp(`\\b${name}=(?:"([^"]*)"|\\{([^}]*)\\})`).exec(tag);
  return match ? (match[1] ?? match[2]) : undefined;
}

/** MDX as Markdown, outside fenced code blocks; see the file's header. */
function toMarkdown(body, file) {
  const imports = new Map();
  for (const match of body.matchAll(
    /^import (\w+) from '(\.[^']+)\?raw';$/gm,
  )) {
    imports.set(match[1], path.resolve(path.dirname(file), match[2]));
  }
  const siteComponents = [
    ...body.matchAll(/^import (\w+) from '[^']+\.astro';$/gm),
  ].map((match) => match[1]);
  const siteComponent = siteComponents.length
    ? new RegExp(`^\\s*<(${siteComponents.join('|')})\\b`)
    : null;
  const out = [];
  let fence = null;
  let tag = null;
  // A site component's lines so far, up to its end.
  let site = null;
  for (const line of body.split('\n')) {
    if (fence) {
      out.push(line);
      if (line.trimStart().startsWith(fence)) fence = null;
      continue;
    }
    const opening = /^\s*(```+|~~~+)/.exec(line);
    if (opening) {
      fence = opening[1];
      out.push(line);
      continue;
    }
    if (tag !== null) {
      tag += `\n${line}`;
      if (!line.trimEnd().endsWith('/>')) continue;
      out.push(...demo(tag, imports));
      tag = null;
      continue;
    }
    if (site !== null || siteComponent?.test(line)) {
      site = site === null ? line : `${site}\n${line}`;
      const [, name] = siteComponent.exec(site);
      const end = new RegExp(`^\\s*<${name}\\b[^>]*/>|</${name}>`);
      if (end.test(site)) site = null;
      continue;
    }
    if (/^import .* from '.*';$/.test(line)) continue;
    if (/^\s*<Preview\b/.test(line)) {
      if (line.trimEnd().endsWith('/>')) out.push(...demo(line, imports));
      else tag = line;
      continue;
    }
    if (/^\s*<\/?(Tabs|Callout|Card)\b[^>]*>\s*$/.test(line)) {
      const title = attribute(line, 'title');
      if (title && !line.includes('</')) out.push(`**${title}**`, '');
      continue;
    }
    const tab = /^\s*<Tab label="([^"]+)">\s*$/.exec(line);
    if (tab) {
      out.push(`**${tab[1]}**`);
      continue;
    }
    if (/^\s*<\/Tab>\s*$/.test(line)) continue;
    out.push(
      line
        // Pages for contributors aren't shipped: their links go to the site.
        .replace(
          /\]\((?:\.\.\/)+contributing\/([\w-]+)\.mdx?(#[^)]*)?\)/g,
          (_, page, hash = '') =>
            `](${SITE}/contributing/${page === 'index' ? '' : `${page}/`}${hash})`,
        )
        .replace(/(\]\([^)\s]*?)\.mdx(#[^)]*)?\)/g, '$1.md$2)'),
    );
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}

/** A live demo as its markup, which a reader can't run. */
function demo(tag, imports) {
  const name = attribute(tag, 'html');
  const file = name && imports.get(name.trim());
  if (!file) return [];
  const title = attribute(tag, 'title');
  const html = readFileSync(file, 'utf8').trimEnd();
  return [...(title ? [`Demo: ${title}`, ''] : []), '```html', html, '```'];
}

rmSync(target, { recursive: true, force: true });
const listed = new Set();
const index = [
  '# UniAria',
  '',
  '> Docs for UniAria (`@uniaria/core` and its adapters), the version installed in this project. Read a component\'s page before you use it, and "Custom components" before you write one.',
];
for (const section of SECTIONS) {
  const folder = path.join(source, section.folder);
  const names = (
    section.pages ??
    readdirSync(folder)
      .filter((name) => /\.mdx?$/.test(name))
      .map((name) => name.replace(/\.mdx?$/, ''))
      .sort()
  ).filter((name) => !listed.has(`${section.folder}/${name}`));
  const lines = [];
  for (const name of names) {
    const file = ['.md', '.mdx']
      .map((extension) => path.join(folder, `${name}${extension}`))
      .find((candidate) => {
        try {
          readFileSync(candidate);
          return true;
        } catch {
          return false;
        }
      });
    if (!file) throw new Error(`No page ${section.folder}/${name}.`);
    listed.add(`${section.folder}/${name}`);
    const { fields, body } = frontmatter(readFileSync(file, 'utf8'));
    const page = `${section.folder}/${name}.md`;
    mkdirSync(path.join(target, section.folder), { recursive: true });
    writeFileSync(
      path.join(target, page),
      `# ${fields.title}\n\n${fields.description ?? ''}\n\n${toMarkdown(body, file).trim()}\n`,
    );
    lines.push(`- [${fields.title}](${page}): ${fields.description ?? ''}`);
  }
  if (lines.length) index.push('', `## ${section.title}`, '', ...lines);
}
writeFileSync(path.join(target, 'llms.txt'), `${index.join('\n')}\n`);
console.log(`Wrote ${listed.size} pages and llms.txt to ${target}.`);
