/**
 * Runs conformance suites against one adapter as Vitest browser tests. The
 * runner owns everything adapter-neutral: a fresh container per mount, part
 * lookup, the event log, real input, spoken output, cleanup after each
 * scenario, and skipping scenarios from later roadmap phases or that need
 * input the browser can't take.
 *
 * An adapter's conformance test file is one call:
 * `runConformance(reactAdapter, suites, { phase: 1 })`. Its screen-reader
 * file passes `screenReader: true` too.
 */

import { announce, clearAnnouncer } from '@uniaria/core/dom';
import { afterAll, afterEach, beforeAll, describe, it } from 'vitest';
import { commands } from 'vitest/browser';

import type {
  AdapterMount,
  ConformanceAdapter,
  MountOptions,
  Mounted,
  RecordedEvent,
} from './contract';
import {
  isTouchSupported,
  keyboard,
  pointer,
  releaseInput,
  touch,
} from './input';
import type {
  ConformanceSuite,
  Scenario,
  ScenarioContext,
  ScenarioGroup,
} from './scenario';
import {
  noScreenReader,
  screenReader,
  startScreenReader,
  stopScreenReader,
} from './screen-reader';
import { listenLive, spokenPhrases, stopListening } from './spoken';
import type { TemplateNode } from './template';
import { partSelector } from './template';

export interface RunOptions {
  /**
   * The highest roadmap phase this adapter implements. Scenarios tagged with
   * a later phase are skipped. Default: run everything.
   */
  readonly phase?: number;
  /**
   * Runs the scenarios that need a real screen reader
   * (`needs: ['screenReader']`), and only those, with the machine's screen
   * reader started for the whole file. Without it they aren't registered.
   * Needs `screenReaderCommands` from `@uniaria/testing/commands`.
   */
  readonly screenReader?: boolean;
  /**
   * What UniAria exports beside the component, by name, for the scenarios'
   * `create()`: `{ createToastQueue }`.
   */
  readonly exports?: RunExports;
}

/** Functions scenarios call through `create()`, by the name of their export. */
export type RunExports = Readonly<
  Record<string, (...args: never[]) => unknown>
>;

type Child = Scenario<unknown, unknown> | ScenarioGroup<unknown, unknown>;

const needsScreenReader = (child: Child): boolean =>
  child.kind === 'group'
    ? child.children.some(needsScreenReader)
    : child.needs.includes('screenReader');

/** Whether a run registers this child: a screen-reader run, only theirs. */
const isInRun = (child: Child, isScreenReaderRun: boolean): boolean =>
  child.kind === 'group'
    ? child.children.some((each) => isInRun(each, isScreenReaderRun))
    : needsScreenReader(child) === isScreenReaderRun;

function partsOf(container: HTMLElement, component: string, name: string) {
  return Array.from(
    container.querySelectorAll<HTMLElement>(partSelector(component, name)),
  );
}

/**
 * Waits until the page's announcer reads a message at once. A new one holds
 * its messages for 100 ms, so without this the first scenario of a page to
 * hear one would depend on what ran before it.
 */
async function settleAnnouncer(): Promise<void> {
  announce('Ready', { politeness: 'polite' });
  const isRead = () =>
    document.querySelector('[data-uni-live-announcer]')?.textContent !== '';
  while (!isRead()) await new Promise((resolve) => setTimeout(resolve, 10));
  clearAnnouncer(undefined, document);
}

/** The longest wait for the frames of a page that renders none (hidden). */
const FRAMES_TIMEOUT = 3000;

/**
 * Waits for a page's first frames. WebKit renders a page's first content,
 * then can hold the next frame back for up to a second on a loaded machine,
 * while keys and timers go on (#538). An overlay hides in the frame after it
 * closes, so the first scenarios of such a page saw a closed one stay.
 */
async function settleFrames(): Promise<void> {
  const content = document.body.appendChild(document.createElement('p'));
  content.textContent = 'Ready';
  const timeout = new Promise((resolve) => {
    setTimeout(resolve, FRAMES_TIMEOUT);
  });
  const at: number[] = [performance.now()];
  for (let count = 0; count < 3; count++) {
    await Promise.race([new Promise(requestAnimationFrame), timeout]);
    at.push(performance.now());
  }
  console.warn(
    `FRAMES538 ${JSON.stringify(at.slice(1).map((time, index) => Math.round(time - at[index]!)))}`,
  );
  content.remove();
}

function toNodes(
  template: TemplateNode | readonly TemplateNode[],
): readonly TemplateNode[] {
  return Array.isArray(template) ? template : [template as TemplateNode];
}

export function runConformance(
  adapter: ConformanceAdapter,
  // Suites differ in their props and state types.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  suites: readonly ConformanceSuite<any, any>[],
  options: RunOptions = {},
): void {
  const phase = options.phase ?? Number.POSITIVE_INFINITY;
  const isScreenReaderRun = options.screenReader ?? false;

  if (isScreenReaderRun) {
    // Starting takes seconds, and the screen reader is one per machine.
    beforeAll(startScreenReader);
    afterAll(stopScreenReader);
  } else {
    // An earlier file on the same page leaves its pointer behind, and a
    // toast that opens under it stays open.
    beforeAll(() => commands.uniPointerReset());
    beforeAll(settleFrames);
  }

  for (const suite of suites) {
    if (!suite.children.some((child) => isInRun(child, isScreenReaderRun))) {
      continue;
    }
    describe(`${suite.component} (${adapter.name})`, () => {
      const mounted: { mount: AdapterMount; container: HTMLElement }[] = [];

      afterEach(async () => {
        await releaseInput();
        await stopListening();
        // Blur before unmounting too: Firefox hides its validation bubble
        // when the invalid control blurs, and removing a focused element
        // fires no blur, so a bubble a scenario left open (Form reports a
        // control it doesn't bind) would swallow the next one's pointer.
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        for (const { mount, container } of mounted.splice(0)) {
          await mount.unmount();
          container.remove();
        }
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        // Live regions outside the containers (the announcer's) keep their
        // messages for seconds, and the next scenario's spoken() reads the
        // whole document. The announcer also holds messages sent while its
        // container settles (100 ms), which would go in during the next
        // scenario's listen(), so drop those too: each scenario starts as
        // a new page would.
        clearAnnouncer(undefined, document);
        for (const region of document.querySelectorAll('[aria-live]')) {
          region.replaceChildren();
        }
      });

      const context: ScenarioContext<unknown, unknown> = {
        pointer,
        keyboard,
        touch,
        screenReader: isScreenReaderRun ? screenReader : noScreenReader,
        create<Result>(name: string, ...args: readonly unknown[]) {
          const make = options.exports?.[name];
          if (!make) {
            throw new Error(
              `"${name}" is not handed to the scenarios: pass it in the run's exports.`,
            );
          }
          return make(...(args as never[])) as Result;
        },
        spoken: () => spokenPhrases(),
        async listen() {
          await settleAnnouncer();
          return listenLive();
        },
        async mount(mountOptions: MountOptions<unknown>) {
          const container = document.createElement('div');
          document.body.appendChild(container);
          const events: RecordedEvent[] = [];

          const mount = await adapter.mount({
            component: suite.component,
            props: (mountOptions.props ?? {}) as Record<string, unknown>,
            template: toNodes(mountOptions.template),
            events: mountOptions.events ?? [],
            record: (name, detail) => events.push({ name, detail }),
            container,
          });
          mounted.push({ mount, container });

          const result: Mounted<unknown, unknown> = {
            container,
            events,
            part(name = 'root') {
              const found = partsOf(container, suite.component, name);
              if (found.length !== 1) {
                throw new Error(
                  `Expected one "${name}" part of ${suite.component}, found ${found.length}. ` +
                    "Check the root's data-uni, an outside part's data-uni-part, or data-element inside the root.",
                );
              }
              return found[0]!;
            },
            parts: (name) => partsOf(container, suite.component, name),
            eventNames: () => events.map((event) => event.name),
            clearEvents: () => {
              events.length = 0;
            },
            state: () => mount.state(),
            setProps: (props) =>
              mount.setProps(props as Record<string, unknown>),
            call: (action, ...args) => mount.call(action, ...args),
            renderCount: () => mount.renderCount(),
          };
          return result;
        },
      };

      const register = (children: readonly Child[]) => {
        for (const child of children) {
          if (!isInRun(child, isScreenReaderRun)) continue;
          if (child.kind === 'group') {
            describe(child.name, () => register(child.children));
          } else if (child.phase > phase) {
            it.skip(`${child.name} (phase ${child.phase})`);
          } else {
            it(child.name, async ({ skip }) => {
              if (
                child.needs.includes('touch') &&
                !(await isTouchSupported())
              ) {
                skip('needs touch input, which only Chromium takes');
              }
              await child.run(context);
            });
          }
        }
      };
      register(suite.children);
    });
  }
}
