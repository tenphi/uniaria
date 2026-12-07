import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, test } from 'vitest';

import {
  closing,
  type FrameworkId,
  frameworks,
  quickStartPrompt,
  setupPrompt,
  styleChoices,
} from './setup-prompts';

const root = path.resolve(import.meta.dirname, '../../..');

function packageJson(name: string): {
  exports: Record<string, unknown>;
  peerDependencies?: Record<string, string>;
} {
  const folder = name.replace('@uniaria/', '');
  return JSON.parse(
    readFileSync(path.join(root, 'packages', folder, 'package.json'), 'utf8'),
  );
}

/** Every prompt the dialog and Getting Started can show. */
const prompts = [
  ...frameworks.flatMap((framework) =>
    framework.projects.flatMap((project) =>
      styleChoices.map((styles) => ({
        name: `${framework.id}, ${project.id}, ${styles.id}`,
        text: setupPrompt({
          frameworkId: framework.id,
          projectId: project.id,
          styles: styles.id,
        }),
      })),
    ),
  ),
  ...frameworks.map((framework) => ({
    name: `${framework.id}, Quick Start`,
    text: quickStartPrompt(framework.id),
  })),
];

/** The Quick Start prompts on Getting Started, by tab. */
function gettingStartedPrompts(): Map<string, string> {
  const page = readFileSync(
    path.join(root, 'docs/guide/getting-started.mdx'),
    'utf8',
  );
  const blocks = new Map<string, string>();
  for (const match of page.matchAll(
    /<Tab label="([^"]+)">\n\n```text\n([\s\S]*?)\n```/g,
  )) {
    blocks.set(match[1]!, match[2]!);
  }
  return blocks;
}

describe('setup prompts', () => {
  test.each(prompts)('$name names only exported entries', ({ text }) => {
    const entries = [
      ...text.matchAll(/@uniaria\/([\w-]+)((?:\/[\w-]+(?:\.[\w-]+)*)*)/g),
    ];
    expect(entries.length).toBeGreaterThan(0);
    for (const [entry, name, subpath] of entries) {
      const { exports } = packageJson(`@uniaria/${name}`);
      expect(exports, entry).toHaveProperty([`.${subpath}`]);
    }
  });

  test.each(prompts)('$name ends with the closing line', ({ text }) => {
    expect(text.endsWith(`\n\n${closing}`)).toBe(true);
  });

  test.each(prompts)('$name numbers its steps 1 to n', ({ text }) => {
    const numbers = [...text.matchAll(/^(\d+)\. /gm)].map((match) =>
      Number(match[1]),
    );
    expect(numbers.length).toBeGreaterThan(2);
    expect(numbers).toEqual(numbers.map((_, index) => index + 1));
  });

  test.each([
    ['react', 'react'],
    ['vue', 'vue'],
  ] as const)(
    "names %s's lowest version its adapter's peer range takes",
    (id, peer) => {
      const framework = frameworks.find((item) => item.id === id)!;
      const range = packageJson(framework.adapter).peerDependencies![peer]!;
      const [, major, minor] = /^\^(\d+)\.(\d+)\.\d+/.exec(range)!;
      const lowest = minor === '0' ? major : `${major}.${minor}`;
      expect(framework.needs).toMatch(
        new RegExp(` ${lowest!.replace('.', '\\.')} or newer\\.$`),
      );
    },
  );

  test('leaves the default styles out with your own CSS', () => {
    const prompt = setupPrompt({
      frameworkId: 'react',
      projectId: 'vite',
      styles: 'own',
    });
    expect(prompt).not.toContain('@uniaria/styles');
    expect(prompt).toContain(
      '1. Install @uniaria/core and @uniaria/react with',
    );
  });

  test('gives the React and Vite prompt in full', () => {
    expect(setupPrompt({ frameworkId: 'react', projectId: 'vite' })).toBe(
      `Set up UniAria in this React project with Vite. It needs React 18 or newer.
If the folder is empty, create the project first: npm create vite@latest . -- --template react-ts

1. Install @uniaria/core, @uniaria/react and @uniaria/styles with the project's package manager. If a release-age policy blocks the install, stop and ask me instead of changing it.
2. Import UniAria's default styles once, at the top of the app's global stylesheet:
   @import "@uniaria/styles/css";
   If the app uses Tailwind CSS, import them in its global stylesheet right after Tailwind instead, in Tailwind's components layer, so its base styles don't reset them and its utilities still win:
   @import "tailwindcss";
   @import "@uniaria/styles/css" layer(components);
3. Run git init if the project isn't in a git repository yet, so harnesspm can keep its per-machine files out of commits. Then run npx -y @harnesspm/cli init. It adds UniAria's rule and the index of its docs, for the installed version, to AGENTS.md, installs the uniaria-build skill, and keeps both current on every install. If it asks a person to trust or approve a package, leave that to me and tell me.
4. Read the @uniaria/core section that init added to AGENTS.md now, since this session read AGENTS.md before it was there. Before writing code with UniAria, follow the uniaria-build skill if you support skills (init linked it into .claude/skills and .agents/skills), else read the docs index that section names.
5. Run the project's build and make sure it passes.

When you're done, ask me what I'd like to build.`,
    );
  });

  test("puts a project's own steps after the styles", () => {
    const prompt = setupPrompt({ frameworkId: 'react', projectId: 'next' });
    expect(prompt).toContain(
      '3. Components that call UniAria\'s hooks are client components: start their files with "use client".\n4. Run git init',
    );
  });

  test('gives Angular the budget step only with the default styles', () => {
    const budget = /maximumWarning/;
    expect(
      setupPrompt({ frameworkId: 'elements', projectId: 'angular' }),
    ).toMatch(budget);
    expect(
      setupPrompt({
        frameworkId: 'elements',
        projectId: 'angular',
        styles: 'own',
      }),
    ).not.toMatch(budget);
  });

  test.each(frameworks.map((framework) => framework.name))(
    'Getting Started shows the %s Quick Start prompt word for word',
    (name) => {
      const framework = frameworks.find((item) => item.name === name)!;
      expect(gettingStartedPrompts().get(name)).toBe(
        quickStartPrompt(framework.id as FrameworkId),
      );
    },
  );

  test('Quick Start prompts create nothing and build nothing', () => {
    for (const framework of frameworks) {
      const prompt = quickStartPrompt(framework.id);
      expect(prompt).not.toContain('create the project');
      expect(prompt).not.toContain("Run the project's build");
    }
  });
});
