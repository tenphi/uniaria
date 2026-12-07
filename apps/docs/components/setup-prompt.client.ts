/**
 * The Copy prompt dialog's behavior, in the browser. The dialog, its radio
 * groups and its buttons are UniAria's own custom elements; this script
 * registers them, keeps the choices in the groups (controlled, so a group
 * shows what the choice holds), shows the project group of the picked
 * framework, writes the prompt into the preview and copies it.
 *
 * The choice is kept in `localStorage`, so the next dialog, on any page,
 * opens on it. Cookbook swaps pages without a reload, so each page's dialogs
 * start on `astro:page-load`. Nothing here may import Tasty or Cookbook's
 * styling, which stay on the server.
 */

import '@uniaria/elements/button';
import '@uniaria/elements/dialog';
import '@uniaria/elements/radio';
import '@uniaria/elements/radio-group';

import { announce } from '@uniaria/core/dom';

import {
  frameworks,
  setupPrompt,
  styleChoices,
  type StylesId,
} from '../lib/setup-prompts';

const STORAGE_KEY = 'uniaria:setup-prompt';

interface Choice {
  framework: string;
  /** The project picked for each framework. */
  projects: Record<string, string>;
  styles: StylesId;
}

type RadioGroupElement = HTMLElement & { value: string | null };

const started = new WeakSet<Element>();

/** The saved choice, with anything that no longer exists left out. */
function readChoice(): Choice {
  const choice: Choice = {
    framework: frameworks[0]!.id,
    projects: {},
    styles: 'default',
  };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    const framework = frameworks.find((item) => item.id === saved.framework);
    if (framework) choice.framework = framework.id;
    for (const item of frameworks) {
      const project = saved.projects?.[item.id];
      if (item.projects.some(({ id }) => id === project)) {
        choice.projects[item.id] = project;
      }
    }
    if (styleChoices.some(({ id }) => id === saved.styles)) {
      choice.styles = saved.styles;
    }
  } catch {
    // Storage that can't be read or holds something else: the defaults.
  }
  return choice;
}

function saveChoice(choice: Choice): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(choice));
  } catch {
    // Private modes and full storage keep the choice for this page only.
  }
}

/** Copies through a selection where the Clipboard API isn't allowed. */
async function writeClipboard(text: string, source: Element): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const selection = getSelection();
    const range = document.createRange();
    range.selectNodeContents(source);
    selection?.removeAllRanges();
    selection?.addRange(range);
    const isCopied = document.execCommand('copy');
    selection?.removeAllRanges();
    if (!isCopied) throw new Error('The clipboard is unavailable.');
  }
}

function start(dialog: Element): void {
  if (started.has(dialog)) return;
  started.add(dialog);
  const choice = readChoice();
  const groups = [
    ...dialog.querySelectorAll<RadioGroupElement>('[data-choice]'),
  ];
  const prompt = dialog.querySelector<HTMLElement>('[data-element="Prompt"]');
  const copy = dialog.querySelector<HTMLElement>('[data-copy]');
  const copyButton = copy?.querySelector<HTMLElement>('[data-uni="button"]');

  const valueOf = (group: RadioGroupElement): string => {
    const { choice: kind, framework } = group.dataset;
    if (kind === 'framework') return choice.framework;
    if (kind === 'styles') return choice.styles;
    return (
      choice.projects[framework!] ??
      frameworks.find((item) => item.id === framework)!.projects[0]!.id
    );
  };

  const render = (): void => {
    for (const group of groups) {
      group.value = valueOf(group);
      if (group.dataset.choice === 'project') {
        group.hidden = group.dataset.framework !== choice.framework;
      }
    }
    if (prompt) {
      prompt.textContent = setupPrompt({
        frameworkId: choice.framework,
        projectId: choice.projects[choice.framework],
        styles: choice.styles,
      });
    }
  };

  for (const group of groups) {
    group.addEventListener('valuechange', (event) => {
      const value = (event as CustomEvent<string | null>).detail;
      if (value !== null) {
        const { choice: kind, framework } = group.dataset;
        if (kind === 'framework') choice.framework = value;
        else if (kind === 'styles') choice.styles = value as StylesId;
        else choice.projects[framework!] = value;
        saveChoice(choice);
      }
      render();
    });
  }

  let reset: ReturnType<typeof setTimeout> | undefined;
  copy?.addEventListener('press', () => {
    if (!prompt || !copyButton) return;
    writeClipboard(prompt.textContent ?? '', prompt).then(
      () => {
        copyButton.toggleAttribute('data-copied', true);
        announce('Copied the prompt to your clipboard.');
        clearTimeout(reset);
        reset = setTimeout(() => {
          copyButton.removeAttribute('data-copied');
        }, 2000);
      },
      () => {
        announce("Couldn't copy: select the prompt and copy it yourself.");
      },
    );
  });

  render();
}

function startAll(): void {
  for (const dialog of document.querySelectorAll('[data-setup-prompt]')) {
    start(dialog);
  }
}

startAll();
document.addEventListener('astro:page-load', startAll);
