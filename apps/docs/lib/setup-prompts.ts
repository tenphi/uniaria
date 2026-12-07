/**
 * The setup prompts: what a person pastes into their coding agent to set
 * UniAria up in a project. One module holds the data and builds every
 * prompt from it: the Copy prompt dialog's (`setupPrompt()`, for a new or
 * empty project of a framework and a project type) and Getting Started's
 * Quick Start prompts (`quickStartPrompt()`, for a project that exists).
 *
 * harnesspm's `init` gives the project's agents UniAria's rule, the docs
 * index of the installed version and the `uniaria-build` skill in one
 * command, so the prompts need no note in AGENTS.md and no skill install of
 * their own.
 *
 * Every fact here is checked against the packages in `setup-prompts.test.ts`:
 * the peer ranges, the entries, and the default styles' `./css` export. Each
 * project prompt was followed end to end in a fresh folder with the
 * published packages; a change to a step should be too.
 */

export type FrameworkId = 'react' | 'vue' | 'elements';
export type StylesId = 'default' | 'own';

export interface SetupProject {
  readonly id: string;
  readonly name: string;
  /** Creates the project in the current, empty folder, without questions. */
  readonly create: string;
  /**
   * Where the default styles go, when not at the top of the app's global
   * stylesheet: a sentence ending in a colon, and the line to add there.
   */
  readonly styles?: { readonly where: string; readonly code: string };
  /** Steps of the project's own, after the styles. */
  readonly steps?: readonly string[];
  /** Steps the default styles need in the project, after its own. */
  readonly defaultStylesSteps?: readonly string[];
}

export interface SetupFramework {
  readonly id: FrameworkId;
  readonly name: string;
  /** What the prompt sets up, and where: "UniAria in this React project". */
  readonly subject: string;
  /** The adapter's package. */
  readonly adapter: string;
  /** What the project needs, or how the adapter is used. */
  readonly needs: string;
  readonly projects: readonly SetupProject[];
}

export const frameworks: readonly SetupFramework[] = [
  {
    id: 'react',
    name: 'React',
    subject: 'UniAria in this React project',
    adapter: '@uniaria/react',
    needs: 'It needs React 18 or newer.',
    projects: [
      {
        id: 'next',
        name: 'Next.js',
        create: 'npx create-next-app@latest . --yes',
        styles: {
          where:
            "Import UniAria's default styles once, at the top of the global stylesheet the root layout imports:",
          code: '@import "@uniaria/styles/css";',
        },
        steps: [
          'Components that call UniAria\'s hooks are client components: start their files with "use client".',
        ],
      },
      {
        id: 'vite',
        name: 'Vite',
        create: 'npm create vite@latest . -- --template react-ts',
      },
    ],
  },
  {
    id: 'vue',
    name: 'Vue',
    subject: 'UniAria in this Vue project',
    adapter: '@uniaria/vue',
    needs: 'It needs Vue 3.5 or newer.',
    projects: [
      {
        id: 'nuxt',
        name: 'Nuxt',
        create:
          'npm create nuxt@latest . -- --template minimal --packageManager npm --no-gitInit --force',
        styles: {
          where: "Add UniAria's default styles once to css in nuxt.config.ts:",
          code: 'css: ["@uniaria/styles/css"]',
        },
      },
      {
        id: 'vite',
        name: 'Vite',
        create: 'npm create vite@latest . -- --template vue-ts',
      },
    ],
  },
  {
    id: 'elements',
    name: 'Custom elements',
    subject: "UniAria's custom elements in this project",
    adapter: '@uniaria/elements',
    needs:
      'Each component registers its element when you import its entry, like @uniaria/elements/button.',
    projects: [
      {
        id: 'vite',
        name: 'Vite',
        create: 'npm create vite@latest . -- --template vanilla-ts',
      },
      {
        id: 'sveltekit',
        name: 'SvelteKit',
        create:
          'npx sv create . --template minimal --types ts --no-add-ons --install npm',
        styles: {
          where:
            "Import UniAria's default styles once, at the top of the global stylesheet the root layout imports (create src/app.css and import it in src/routes/+layout.svelte if there is none):",
          code: '@import "@uniaria/styles/css";',
        },
      },
      {
        id: 'angular',
        name: 'Angular',
        create:
          'npx @angular/cli@latest new app --directory . --defaults --skip-git',
        styles: {
          where:
            "Import UniAria's default styles once, at the top of src/styles.css:",
          code: '@import "@uniaria/styles/css";',
        },
        steps: [
          'Add CUSTOM_ELEMENTS_SCHEMA to the schemas of each component whose template has uni-* elements, so Angular accepts their tags. Listen to their events by their lowercase names, such as (press), and set controlled values as properties, such as [isSelected].',
        ],
        defaultStylesSteps: [
          "The default styles take the app past the 500 kB warning of Angular's initial budget, which counts CSS before compression: raise that budget's maximumWarning in angular.json to 1MB.",
        ],
      },
    ],
  },
];

export const styleChoices: readonly { id: StylesId; name: string }[] = [
  { id: 'default', name: 'Default styles' },
  { id: 'own', name: 'My own CSS' },
];

export const closing = "When you're done, ask me what I'd like to build.";

/** "a", "a and b", "a, b and c". */
function list(items: readonly string[]): string {
  return items.length < 2
    ? items.join('')
    : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

function numbered(steps: readonly string[]): string {
  return steps.map((step, index) => `${index + 1}. ${step}`).join('\n');
}

function installStep(framework: SetupFramework, styles: StylesId): string {
  const packages = ['@uniaria/core', framework.adapter];
  if (styles === 'default') packages.push('@uniaria/styles');
  return `Install ${list(packages)} with the project's package manager. If a release-age policy blocks the install, stop and ask me instead of changing it.`;
}

// A stylesheet import, not `import '@uniaria/styles/css'` in a script:
// TypeScript 6 checks side-effect imports, and that path has no types, so a
// fresh Vite project's build fails on it.
const defaultStyles: NonNullable<SetupProject['styles']> = {
  where:
    "Import UniAria's default styles once, at the top of the app's global stylesheet:",
  code: '@import "@uniaria/styles/css";',
};

function stylesStep(styles: StylesId, project?: SetupProject): string {
  if (styles === 'own') {
    return "Don't add a default look: style the parts in the project's own CSS, by the markers and state attributes UniAria writes, as the uniaria-build skill shows.";
  }
  const { where, code } = project?.styles ?? defaultStyles;
  return `${where}
   ${code}
   If the app uses Tailwind CSS, import them in its global stylesheet right after Tailwind instead, in Tailwind's components layer, so its base styles don't reset them and its utilities still win:
   @import "tailwindcss";
   @import "@uniaria/styles/css" layer(components);`;
}

const harnessSteps = [
  "Run git init if the project isn't in a git repository yet, so harnesspm can keep its per-machine files out of commits. Then run npx -y @harnesspm/cli init. It adds UniAria's rule and the index of its docs, for the installed version, to AGENTS.md, installs the uniaria-build skill, and keeps both current on every install. If it asks a person to trust or approve a package, leave that to me and tell me.",
  'Read the @uniaria/core section that init added to AGENTS.md now, since this session read AGENTS.md before it was there. Before writing code with UniAria, follow the uniaria-build skill if you support skills (init linked it into .claude/skills and .agents/skills), else read the docs index that section names.',
];

function findFramework(id: string): SetupFramework {
  return frameworks.find((framework) => framework.id === id) ?? frameworks[0]!;
}

/**
 * The prompt for a project that exists, as Getting Started shows it: no
 * create command, no project's own steps, the default styles and no build.
 */
export function quickStartPrompt(frameworkId: FrameworkId): string {
  const framework = findFramework(frameworkId);
  return `Set up ${framework.subject}. ${framework.needs}

${numbered([installStep(framework, 'default'), stylesStep('default'), ...harnessSteps])}

${closing}`;
}

/**
 * The prompt the Copy prompt dialog copies: a project of the framework,
 * created first in an empty folder, with the styles picked.
 */
export function setupPrompt({
  frameworkId,
  projectId,
  styles = 'default',
}: {
  frameworkId: string;
  projectId?: string;
  styles?: StylesId;
}): string {
  const framework = findFramework(frameworkId);
  const project =
    framework.projects.find((item) => item.id === projectId) ??
    framework.projects[0]!;
  return `Set up ${framework.subject} with ${project.name}. ${framework.needs}
If the folder is empty, create the project first: ${project.create}

${numbered([
  installStep(framework, styles),
  stylesStep(styles, project),
  ...(project.steps ?? []),
  ...((styles === 'default' && project.defaultStylesSteps) || []),
  ...harnessSteps,
  "Run the project's build and make sure it passes.",
])}

${closing}`;
}
