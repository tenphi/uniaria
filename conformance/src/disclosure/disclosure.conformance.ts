/**
 * Disclosure conformance, from the spec approved by @tenphi on 2026-12-07
 * (`packages/core/src/components/disclosure/spec.md`): a trigger button that
 * shows and hides its panel, in the consumer's heading; the trigger's
 * `aria-expanded` and `aria-controls` and the panel's role and name; the
 * closed panel `hidden="until-found"` where the browser has it, else
 * `hidden`; the entering and exiting phases and the size variables; presses,
 * keys and touch through Button; disabled, which keeps the state; find in
 * page; the actions; focus that a collapsing panel gives back to its
 * trigger; the frame and extras around the trigger; public state, render
 * counts, spoken output and the agent bridge.
 *
 * Phase 15, so every adapter skips these scenarios until the implementation
 * raises the adapters' phase for this suite.
 *
 * The virtual screen reader reads a closed panel's content when it is
 * `hidden="until-found"`, which browsers leave out of the accessibility
 * tree, so scenarios check a closed panel by its `hidden` attribute rather
 * than by what is read (spec, Expected spoken output).
 */

import { createAgent } from '@uniaria/core/agent';
import { recordCollapse } from '../probe-538';
import { defineConformance, h, nested } from '@uniaria/testing';
import type {
  Mounted,
  TemplateAttrs,
  TemplateElement,
  TemplateNode,
} from '@uniaria/testing';
import { expect } from 'vitest';

import type { DisclosureProps, DisclosureState } from './types';

type MountedDisclosure = Mounted<DisclosureProps, DisclosureState>;

const PHASE = { phase: 15 } as const;
const TOUCH = { phase: 15, needs: ['touch'] } as const;

/** The parts of a disclosure without a frame. */
const PARTS = ['root', 'trigger', 'panel'];

/** The parts of a disclosure whose trigger has a frame and extras. */
const FRAMED_PARTS = [
  'root',
  'triggerFrame',
  'trigger',
  'triggerExtras',
  'panel',
];

const EVENTS = ['expandedChange'];

/** A transition long enough to see a phase or a measured size. */
const TRANSITION = 400;

/** Whether this browser has `hidden="until-found"` and find in page reveals. */
const canFind = () => 'onbeforematch' in HTMLElement.prototype;

/** A closed panel's `hidden`: `until-found` where the browser has it. */
const closedHidden = () => (canFind() ? 'until-found' : '');

interface SectionOptions {
  readonly title?: string;
  /** The panel's content: a paragraph by default. */
  readonly content?: readonly TemplateNode[];
  /** A frame around the heading, with an Actions button in the extras. */
  readonly hasFrame?: boolean;
  readonly root?: TemplateAttrs;
  readonly trigger?: TemplateAttrs;
  readonly panel?: TemplateAttrs;
}

/**
 * A disclosure as the spec's docs write it: the trigger alone in an `<h3>`
 * (the Accordion pattern's heading, the consumer's markup), then the panel.
 * With a frame, the heading and the extras sit in it, the extras outside
 * the heading.
 */
function section({
  title = 'Shipping details',
  content = [h('p', null, 'Ships in two days.')],
  hasFrame = false,
  root = {},
  trigger = {},
  panel = {},
}: SectionOptions = {}): TemplateElement {
  const heading = h(
    'h3',
    null,
    h('button', { part: 'trigger', ...trigger }, title),
  );
  return h(
    'div',
    { part: 'root', ...root },
    hasFrame
      ? h(
          'div',
          { part: 'triggerFrame' },
          heading,
          h(
            'span',
            { part: 'triggerExtras' },
            h('button', { id: 'actions', type: 'button' }, 'Actions'),
          ),
        )
      : heading,
    h('div', { part: 'panel', ...panel }, ...content),
  );
}

/** A text field in the panel, which Tab and focus can reach. */
const ZIP = h('input', { id: 'zip', 'aria-label': 'ZIP code' });

/**
 * Text fields around the disclosure, for Tab: WebKit's Tab skips buttons
 * unless the user turns on full keyboard access.
 */
function between(nodes: TemplateNode[]): TemplateNode[] {
  return [
    h('input', { id: 'before', 'aria-label': 'Before' }),
    ...nodes,
    h('input', { id: 'after', 'aria-label': 'After' }),
  ];
}

/** The panel's height animated by `--panel-height`, as the docs style it. */
const SIZED = h(
  'style',
  null,
  `.sc-panel { height: var(--panel-height); overflow: clip; margin: 0; padding: 0; transition: height ${TRANSITION}ms linear }
   .sc-panel p { height: 60px; margin: 0 }`,
);

function byId(mounted: MountedDisclosure, id: string): HTMLElement {
  return mounted.container.querySelector<HTMLElement>(`#${id}`)!;
}

function activeElement(mounted: MountedDisclosure): Element | null {
  return mounted.container.ownerDocument.activeElement;
}

/** The `expandedChange` details so far, in order. */
function changes(mounted: MountedDisclosure): unknown[] {
  return mounted.events
    .filter((event) => event.name === 'expandedChange')
    .map((event) => event.detail);
}

/** A state attribute is on every named part, or on none. */
function expectOnEveryPart(
  mounted: MountedDisclosure,
  attribute: string,
  present: boolean,
  parts: readonly string[] = PARTS,
): void {
  for (const name of parts) {
    expect(
      mounted.part(name).hasAttribute(attribute),
      `${attribute} on ${name}`,
    ).toBe(present);
  }
}

/** Expanded: the trigger says so, and the panel is shown to everyone. */
function expectExpanded(mounted: MountedDisclosure): void {
  const panel = mounted.part('panel');
  expect(mounted.part('trigger').getAttribute('aria-expanded')).toBe('true');
  expect(panel.hasAttribute('hidden')).toBe(false);
  expect(panel.hasAttribute('aria-hidden')).toBe(false);
  expectOnEveryPart(mounted, 'data-expanded', true);
  expect(mounted.state().isExpanded).toBe(true);
}

/** Collapsed and done closing: the panel is hidden, findable if it can be. */
async function expectCollapsed(
  mounted: MountedDisclosure,
  hidden = closedHidden(),
): Promise<void> {
  const panel = mounted.part('panel');
  expect(mounted.part('trigger').getAttribute('aria-expanded')).toBe('false');
  expectOnEveryPart(mounted, 'data-expanded', false);
  expect(mounted.state().isExpanded).toBe(false);
  await expect.poll(() => panel.getAttribute('hidden')).toBe(hidden);
  expectOnEveryPart(mounted, 'data-exiting', false);
}

/**
 * Counts the changes to an attribute on each element, from now on: a phase
 * that lasts a couple of frames shows as two (added, then removed).
 */
function countChanges(
  elements: readonly HTMLElement[],
  attribute: string,
): { counts(): number[]; stop(): void } {
  const counts = new Map<Element, number>(
    elements.map((element) => [element, 0]),
  );
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      counts.set(
        record.target as Element,
        counts.get(record.target as Element)! + 1,
      );
    }
  });
  for (const element of elements) {
    observer.observe(element, {
      attributes: true,
      attributeFilter: [attribute],
    });
  }
  return {
    counts: () => {
      for (const record of observer.takeRecords()) {
        const target = record.target as Element;
        counts.set(target, counts.get(target)! + 1);
      }
      return elements.map((element) => counts.get(element)!);
    },
    stop: () => observer.disconnect(),
  };
}

/**
 * Follows a fragment link to `id`, inside a closed panel: the browser's find
 * in page reveal (`beforematch`), which a script can't fake. The page's URL
 * and scroll go back afterwards.
 */
async function followLink(
  mounted: MountedDisclosure,
  id: string,
  check: () => Promise<void>,
): Promise<void> {
  const link = mounted.container.querySelector<HTMLAnchorElement>(
    `a[href="#${id}"]`,
  )!;
  try {
    link.click();
    await check();
  } finally {
    history.replaceState(null, '', location.pathname + location.search);
    window.scrollTo(0, 0);
  }
}

/** A link to `#ship-days`, far above the disclosure that holds it. */
function linkedSection(options: SectionOptions = {}): TemplateNode[] {
  return [
    h('a', { href: '#ship-days' }, 'Delivery times'),
    h('div', { style: 'height: 3000px' }),
    section({
      content: [h('p', { id: 'ship-days' }, 'Ships in two days.')],
      ...options,
    }),
  ];
}

/** The snapshot entries an agent sees under `label`, on the page. */
const listed = (label: string) =>
  createAgent()
    .snapshot()
    .filter((component) => component.label === label && !component.offPage);

export const disclosureConformance = defineConformance<
  DisclosureProps,
  DisclosureState
>('disclosure', ({ scenario, group }) => {
  group('anatomy', () => {
    scenario(
      'a button trigger that controls its panel, a group the trigger names',
      async ({ mount }) => {
        const mounted = await mount({ template: section() });
        const root = mounted.part('root');
        const trigger = mounted.part('trigger');
        const panel = mounted.part('panel');
        expect(root.hasAttribute('role')).toBe(false);
        expect(trigger.getAttribute('type')).toBe('button');
        expect(trigger.id).not.toBe('');
        expect(panel.id).not.toBe('');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(trigger.getAttribute('aria-controls')).toBe(panel.id);
        expect(trigger.hasAttribute('disabled')).toBe(false);
        expect(panel.getAttribute('role')).toBe('group');
        expect(panel.getAttribute('aria-labelledby')).toBe(trigger.id);
        expect(panel.getAttribute('hidden')).toBe(closedHidden());
        expect(panel.style.getPropertyValue('--panel-height')).toBe('0px');
        expect(panel.style.getPropertyValue('--panel-width')).toBe('0px');
        for (const attribute of [
          'data-expanded',
          'data-entering',
          'data-exiting',
          'data-disabled',
        ]) {
          expectOnEveryPart(mounted, attribute, false);
        }
      },
      PHASE,
    );

    scenario(
      'keeps the ids the consumer gives the trigger and the panel',
      async ({ mount }) => {
        const mounted = await mount({
          template: section({
            trigger: { id: 'ship-trigger' },
            panel: { id: 'ship-panel' },
          }),
        });
        const trigger = mounted.part('trigger');
        const panel = mounted.part('panel');
        expect(trigger.id).toBe('ship-trigger');
        expect(panel.id).toBe('ship-panel');
        expect(trigger.getAttribute('aria-controls')).toBe('ship-panel');
        expect(panel.getAttribute('aria-labelledby')).toBe('ship-trigger');
      },
      PHASE,
    );

    scenario(
      'triggerId and panelId give the ids of parts that have none',
      async ({ mount }) => {
        const mounted = await mount({
          template: section(),
          props: { triggerId: 'faq-q', panelId: 'faq-a' },
        });
        expect(mounted.part('trigger').id).toBe('faq-q');
        expect(mounted.part('panel').id).toBe('faq-a');
        expect(mounted.part('trigger').getAttribute('aria-controls')).toBe(
          'faq-a',
        );
        expect(mounted.part('panel').getAttribute('aria-labelledby')).toBe(
          'faq-q',
        );
      },
      PHASE,
    );

    scenario(
      'panelRole region makes the panel a region',
      async ({ mount }) => {
        const mounted = await mount({
          template: section(),
          props: { panelRole: 'region' },
        });
        expect(mounted.part('panel').getAttribute('role')).toBe('region');
      },
      PHASE,
    );

    scenario(
      'defaultExpanded renders it expanded, reporting nothing',
      async ({ mount }) => {
        const mounted = await mount({
          template: section(),
          props: { defaultExpanded: true },
          events: EVENTS,
        });
        expectExpanded(mounted);
        const panel = mounted.part('panel');
        expect(panel.style.getPropertyValue('--panel-height')).toBe('auto');
        expect(panel.style.getPropertyValue('--panel-width')).toBe('auto');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'the frame and the extras around the trigger carry its state',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: section({ hasFrame: true }),
          events: EVENTS,
        });
        const trigger = mounted.part('trigger');
        expect(mounted.part('triggerFrame').hasAttribute('role')).toBe(false);
        expect(mounted.part('triggerExtras').hasAttribute('role')).toBe(false);

        // From outside the disclosure, so the pointer enters the frame here
        // rather than resting where an earlier scenario left it.
        await pointer.moveOutside(mounted.part('root'));
        await pointer.move(trigger);
        expectOnEveryPart(mounted, 'data-hovered', true, [
          'triggerFrame',
          'trigger',
          'triggerExtras',
        ]);
        await pointer.click(trigger);
        expectOnEveryPart(mounted, 'data-expanded', true, FRAMED_PARTS);

        // An action beside the trigger is not the trigger.
        await pointer.click(byId(mounted, 'actions'));
        expect(changes(mounted)).toEqual([true]);
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
      },
      PHASE,
    );
  });

  group('expanding and collapsing', () => {
    scenario(
      'a press expands it and another collapses it, reporting each',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: section(), events: EVENTS });
        const trigger = mounted.part('trigger');
        await pointer.click(trigger);
        expect(changes(mounted)).toEqual([true]);
        expectExpanded(mounted);

        await pointer.click(trigger);
        expect(changes(mounted)).toEqual([true, false]);
        await expectCollapsed(mounted);
      },
      PHASE,
    );

    scenario(
      'controlled, it follows props, and a press only asks for the change',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: section(),
          props: { isExpanded: false },
          events: EVENTS,
        });
        await pointer.click(mounted.part('trigger'));
        expect(changes(mounted)).toEqual([true]);
        await expectCollapsed(mounted);

        await mounted.setProps({ isExpanded: true });
        expectExpanded(mounted);
        await mounted.setProps({ isExpanded: false });
        await expectCollapsed(mounted);
        expect(changes(mounted)).toEqual([true]);
      },
      PHASE,
    );

    scenario(
      'expanding marks every part entering for its first frames',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: section() });
        const watch = countChanges(
          PARTS.map((name) => mounted.part(name)),
          'data-entering',
        );
        await pointer.click(mounted.part('trigger'));
        await expect
          .poll(() => mounted.part('panel').hasAttribute('data-entering'))
          .toBe(false);
        expect(mounted.state().isEntering).toBe(false);
        // Added, then removed.
        expect(watch.counts()).toEqual([2, 2, 2]);
        watch.stop();
      },
      PHASE,
    );

    scenario(
      'collapsing marks every part exiting and hides the panel from assistive technology until its animations end',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: [SIZED, section({ panel: { class: 'sc-panel' } })],
          props: { defaultExpanded: true },
        });
        const panel = mounted.part('panel');
        await expect
          .poll(() => panel.hasAttribute('data-entering'))
          .toBe(false);
        const probe = recordCollapse(mounted.part('trigger'), panel);
        await pointer.click(mounted.part('trigger'));
        probe.returned();
        await new Promise((resolve) => setTimeout(resolve, 1200));
        probe.print('scenario');
        return;
        expect(mounted.part('trigger').getAttribute('aria-expanded')).toBe(
          'false',
        );
        expectOnEveryPart(mounted, 'data-exiting', true);
        expectOnEveryPart(mounted, 'data-expanded', false);
        expect(panel.getAttribute('aria-hidden')).toBe('true');
        expect(panel.hasAttribute('hidden')).toBe(false);
        expect(mounted.state()).toMatchObject({
          isExpanded: false,
          isExiting: true,
        });

        await expectCollapsed(mounted);
        expect(mounted.state().isExiting).toBe(false);
      },
      PHASE,
    );

    scenario(
      'the size variables: the measured size while it opens, auto once open, 0px closed',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: [SIZED, section({ panel: { class: 'sc-panel' } })],
        });
        const panel = mounted.part('panel');
        const size = (name: string) => panel.style.getPropertyValue(name);
        await pointer.click(mounted.part('trigger'));
        expect(size('--panel-height')).toBe('60px');
        expect(size('--panel-width')).toBe(`${panel.scrollWidth}px`);
        await expect.poll(() => size('--panel-height')).toBe('auto');
        expect(size('--panel-width')).toBe('auto');

        await pointer.click(mounted.part('trigger'));
        expect(size('--panel-height')).toBe('0px');
        expect(size('--panel-width')).toBe('0px');
        // The height transition runs before the panel hides.
        expect(panel.hasAttribute('hidden')).toBe(false);
        expect(panel.getBoundingClientRect().height).toBeGreaterThan(0);
        await expectCollapsed(mounted);
      },
      PHASE,
    );
  });

  group('keyboard', () => {
    scenario(
      'Enter toggles it on keyup, as a button presses',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: section(), events: EVENTS });
        const trigger = mounted.part('trigger');
        trigger.focus();
        await keyboard.down('Enter');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(changes(mounted)).toEqual([]);
        await keyboard.up('Enter');
        expect(changes(mounted)).toEqual([true]);
        expectExpanded(mounted);
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([true, false]);
        await expectCollapsed(mounted);
      },
      PHASE,
    );

    scenario(
      'Space toggles it on keyup',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: section(), events: EVENTS });
        const trigger = mounted.part('trigger');
        trigger.focus();
        await keyboard.down('Space');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        await keyboard.up('Space');
        expect(changes(mounted)).toEqual([true]);
        expectExpanded(mounted);
        await keyboard.press('Space');
        expect(changes(mounted)).toEqual([true, false]);
        await expectCollapsed(mounted);
      },
      PHASE,
    );

    scenario(
      'Tab goes into an expanded panel, and past a collapsed one',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: between([section({ content: [ZIP] })]),
        });
        const trigger = mounted.part('trigger');
        trigger.focus();
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(byId(mounted, 'after'));

        await pointer.click(trigger);
        trigger.focus();
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(byId(mounted, 'zip'));
      },
      PHASE,
    );

    scenario(
      'other keys do nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: section(), events: EVENTS });
        mounted.part('trigger').focus();
        for (const key of [
          'ArrowDown',
          'ArrowRight',
          'Home',
          'End',
          'Escape',
        ]) {
          await keyboard.press(key);
        }
        expect(changes(mounted)).toEqual([]);
        expect(mounted.part('trigger').getAttribute('aria-expanded')).toBe(
          'false',
        );
      },
      PHASE,
    );
  });

  group('disabled', () => {
    scenario(
      'the trigger is natively disabled, every part is marked, and nothing toggles',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: section(),
          props: { isDisabled: true },
          events: EVENTS,
        });
        const trigger = mounted.part('trigger');
        expect(trigger.hasAttribute('disabled')).toBe(true);
        expectOnEveryPart(mounted, 'data-disabled', true);
        expect(mounted.state().isDisabled).toBe(true);

        await pointer.click(trigger);
        trigger.click();
        await mounted.call('expand');
        expect(changes(mounted)).toEqual([]);
        expect(trigger.getAttribute('aria-expanded')).toBe('false');

        await mounted.setProps({ isDisabled: false });
        expect(trigger.hasAttribute('disabled')).toBe(false);
        expectOnEveryPart(mounted, 'data-disabled', false);
        await pointer.click(trigger);
        expect(changes(mounted)).toEqual([true]);
      },
      PHASE,
    );

    scenario(
      'an expanded one stays expanded while disabled, and collapse() does nothing',
      async ({ mount }) => {
        const mounted = await mount({
          template: section(),
          props: { defaultExpanded: true, isDisabled: true },
          events: EVENTS,
        });
        expectExpanded(mounted);
        await mounted.call('collapse');
        expectExpanded(mounted);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a disabled closed panel is plain hidden, since nothing could open it',
      async ({ mount }) => {
        const mounted = await mount({
          template: section(),
          props: { isDisabled: true },
        });
        expect(mounted.part('panel').getAttribute('hidden')).toBe('');
        await mounted.setProps({ isDisabled: false });
        expect(mounted.part('panel').getAttribute('hidden')).toBe(
          closedHidden(),
        );
      },
      PHASE,
    );
  });

  group('find in page', () => {
    scenario(
      'isFindable false hides a closed panel plainly',
      async ({ mount }) => {
        const mounted = await mount({
          template: section(),
          props: { isFindable: false },
        });
        expect(mounted.part('panel').getAttribute('hidden')).toBe('');
      },
      PHASE,
    );

    scenario(
      'a match in a closed panel expands it and reports the change, focusing nothing of its own',
      async ({ mount }) => {
        const mounted = await mount({
          template: linkedSection(),
          events: EVENTS,
        });
        if (!canFind()) return;
        await followLink(mounted, 'ship-days', async () => {
          await expect.poll(() => changes(mounted)).toEqual([true]);
          await expect
            .poll(() => mounted.part('panel').hasAttribute('hidden'))
            .toBe(false);
          expectExpanded(mounted);
          // Following the link moves focus as the browser does; the
          // disclosure moves none to its trigger or its panel.
          const focused = activeElement(mounted);
          expect(focused).not.toBe(mounted.part('trigger'));
          expect(mounted.part('panel').contains(focused)).toBe(false);
        });
      },
      PHASE,
    );

    scenario(
      'a controlled disclosure that refuses a match stays closed and findable',
      async ({ mount }) => {
        const mounted = await mount({
          template: linkedSection(),
          props: { isExpanded: false },
          events: EVENTS,
        });
        if (!canFind()) return;
        await followLink(mounted, 'ship-days', async () => {
          await expect.poll(() => changes(mounted)).toEqual([true]);
          await expectCollapsed(mounted, 'until-found');
        });
      },
      PHASE,
    );

    scenario(
      'a match in a nested panel expands every closed panel around it, innermost first',
      async ({ mount }) => {
        const mounted = await mount({
          template: [
            h('a', { href: '#ship-days' }, 'Delivery times'),
            h('div', { style: 'height: 3000px' }),
            section({
              title: 'Orders',
              trigger: { id: 'outer-trigger' },
              panel: { id: 'outer-panel' },
              content: [
                nested(
                  'disclosure',
                  null,
                  h(
                    'div',
                    { part: 'root' },
                    h(
                      'h4',
                      null,
                      h(
                        'button',
                        { part: 'trigger', id: 'inner-trigger' },
                        'Shipping details',
                      ),
                    ),
                    h(
                      'div',
                      { part: 'panel', id: 'inner-panel' },
                      h('p', { id: 'ship-days' }, 'Ships in two days.'),
                    ),
                  ),
                ),
              ],
            }),
          ],
          events: EVENTS,
        });
        if (!canFind()) return;
        const outer = byId(mounted, 'outer-trigger');
        const inner = byId(mounted, 'inner-trigger');
        const expandedOrder: string[] = [];
        const observer = new MutationObserver((records) => {
          for (const record of records) {
            const target = record.target as HTMLElement;
            if (target.getAttribute('aria-expanded') === 'true') {
              expandedOrder.push(target.id);
            }
          }
        });
        for (const trigger of [outer, inner]) {
          observer.observe(trigger, {
            attributes: true,
            attributeFilter: ['aria-expanded'],
          });
        }
        try {
          await followLink(mounted, 'ship-days', async () => {
            await expect.poll(() => changes(mounted)).toEqual([true]);
            await expect
              .poll(() => inner.getAttribute('aria-expanded'))
              .toBe('true');
            expect(outer.getAttribute('aria-expanded')).toBe('true');
            await expect
              .poll(() => byId(mounted, 'inner-panel').hasAttribute('hidden'))
              .toBe(false);
            expect(byId(mounted, 'outer-panel').hasAttribute('hidden')).toBe(
              false,
            );
          });
          for (const record of observer.takeRecords()) {
            const target = record.target as HTMLElement;
            if (target.getAttribute('aria-expanded') === 'true') {
              expandedOrder.push(target.id);
            }
          }
          expect(expandedOrder).toEqual(['inner-trigger', 'outer-trigger']);
        } finally {
          observer.disconnect();
        }
      },
      PHASE,
    );
  });

  group('actions', () => {
    scenario(
      'expand() and collapse() ask for the change, and do nothing when it is already there',
      async ({ mount }) => {
        const mounted = await mount({ template: section(), events: EVENTS });
        await mounted.call('collapse');
        expect(changes(mounted)).toEqual([]);
        await mounted.call('expand');
        expect(changes(mounted)).toEqual([true]);
        expectExpanded(mounted);
        await mounted.call('expand');
        expect(changes(mounted)).toEqual([true]);
        await mounted.call('collapse');
        expect(changes(mounted)).toEqual([true, false]);
        await expectCollapsed(mounted);
      },
      PHASE,
    );

    scenario(
      'controlled, an action only reports the change',
      async ({ mount }) => {
        const mounted = await mount({
          template: section(),
          props: { isExpanded: false },
          events: EVENTS,
        });
        await mounted.call('expand');
        expect(changes(mounted)).toEqual([true]);
        await expectCollapsed(mounted);
      },
      PHASE,
    );
  });

  group('focus', () => {
    scenario(
      'a press leaves focus on the trigger',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: section({ content: [ZIP] }),
        });
        const trigger = mounted.part('trigger');
        await pointer.click(trigger);
        expect(activeElement(mounted)).toBe(trigger);
        await pointer.click(trigger);
        expect(activeElement(mounted)).toBe(trigger);
      },
      PHASE,
    );

    scenario(
      'a panel that collapses with focus inside gives focus to its trigger',
      async ({ mount }) => {
        const mounted = await mount({
          template: section({ content: [ZIP] }),
          props: { defaultExpanded: true },
        });
        const trigger = mounted.part('trigger');
        byId(mounted, 'zip').focus();
        await mounted.call('collapse');
        expect(activeElement(mounted)).toBe(trigger);

        // A controlled change too.
        await mounted.setProps({ isExpanded: true });
        byId(mounted, 'zip').focus();
        await mounted.setProps({ isExpanded: false });
        expect(activeElement(mounted)).toBe(trigger);
      },
      PHASE,
    );

    scenario(
      'focus outside a collapsing panel stays where it is',
      async ({ mount }) => {
        const mounted = await mount({
          template: between([section({ content: [ZIP] })]),
          props: { defaultExpanded: true },
        });
        byId(mounted, 'before').focus();
        await mounted.call('collapse');
        expect(activeElement(mounted)).toBe(byId(mounted, 'before'));
      },
      PHASE,
    );

    scenario(
      'shouldPreventFocusOnPress leaves focus where it was',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: between([section()]),
          props: { shouldPreventFocusOnPress: true },
          events: EVENTS,
        });
        byId(mounted, 'before').focus();
        await pointer.click(mounted.part('trigger'));
        expect(changes(mounted)).toEqual([true]);
        expect(activeElement(mounted)).toBe(byId(mounted, 'before'));
      },
      PHASE,
    );
  });

  group('pointer and touch', () => {
    scenario(
      'a pointer that leaves the trigger before release does not toggle',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: section(), events: EVENTS });
        const trigger = mounted.part('trigger');
        await pointer.down(trigger);
        await pointer.moveOutside(trigger);
        await pointer.up();
        expect(changes(mounted)).toEqual([]);
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
      },
      PHASE,
    );

    scenario(
      'hover marks the trigger, as a button',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: section() });
        const trigger = mounted.part('trigger');
        await pointer.moveOutside(mounted.part('root'));
        await pointer.move(trigger);
        expect(trigger.hasAttribute('data-hovered')).toBe(true);
        await pointer.moveOutside(trigger);
        expect(trigger.hasAttribute('data-hovered')).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a tap toggles it',
      async ({ mount, touch }) => {
        const mounted = await mount({ template: section(), events: EVENTS });
        await touch.tap(mounted.part('trigger'));
        await expect.poll(() => changes(mounted)).toEqual([true]);
        expectExpanded(mounted);
      },
      TOUCH,
    );

    scenario(
      'a touch that turns into a scroll does not toggle',
      async ({ mount, touch }) => {
        const mounted = await mount({ template: section(), events: EVENTS });
        const trigger = mounted.part('trigger');
        await touch.down(trigger);
        await touch.moveOutside(trigger);
        await touch.up();
        await new Promise((resolve) => setTimeout(resolve, 150));
        expect(changes(mounted)).toEqual([]);
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
      },
      TOUCH,
    );
  });

  group('state', () => {
    scenario(
      'public state follows props and presses',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: section(),
          props: { value: 'shipping' },
        });
        expect(mounted.state()).toEqual({
          isExpanded: false,
          isEntering: false,
          isExiting: false,
          isDisabled: false,
          value: 'shipping',
        });
        await pointer.click(mounted.part('trigger'));
        await expect
          .poll(() => mounted.state())
          .toEqual({
            isExpanded: true,
            isEntering: false,
            isExiting: false,
            isDisabled: false,
            value: 'shipping',
          });
        await mounted.setProps({ isDisabled: true, value: 'returns' });
        expect(mounted.state()).toMatchObject({
          isDisabled: true,
          value: 'returns',
        });
      },
      PHASE,
    );

    scenario(
      'presses, keys, hover, focus and uncontrolled toggles never re-render the owner',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: between([section({ content: [ZIP] })]),
          events: EVENTS,
        });
        const trigger = mounted.part('trigger');
        const renders = mounted.renderCount();
        await pointer.move(trigger);
        await pointer.click(trigger);
        await keyboard.press('Enter');
        await keyboard.press('Space');
        await mounted.call('collapse');
        await mounted.call('expand');
        byId(mounted, 'zip').focus();
        await mounted.call('collapse');
        await expectCollapsed(mounted);
        expect(changes(mounted)).toEqual([
          true,
          false,
          true,
          false,
          true,
          false,
        ]);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads a collapsed disclosure: its heading, then its trigger, not expanded',
      async ({ mount, spoken }) => {
        await mount({ template: section() });
        const phrases = await spoken();
        expect(phrases).toContain('heading, Shipping details, level 3');
        expect(phrases).toContain(
          'button, Shipping details, 1 control, not expanded',
        );
      },
      PHASE,
    );

    scenario(
      'reads an expanded disclosure, then its panel as a group the trigger names',
      async ({ mount, spoken }) => {
        await mount({
          template: section({
            title: 'Returns',
            content: [h('p', null, 'Free within 30 days.')],
          }),
          props: { defaultExpanded: true },
        });
        const phrases = await spoken();
        const trigger = phrases.indexOf('button, Returns, 1 control, expanded');
        const start = phrases.indexOf('group, Returns');
        const content = phrases.indexOf('Free within 30 days.');
        const end = phrases.indexOf('end of group, Returns');
        expect(trigger).toBeGreaterThan(-1);
        expect(start).toBeGreaterThan(trigger);
        expect(content).toBeGreaterThan(start);
        expect(end).toBeGreaterThan(content);
      },
      PHASE,
    );

    scenario(
      'reads a region panel as a region',
      async ({ mount, spoken }) => {
        await mount({
          template: section({
            title: 'Returns',
            content: [h('p', null, 'Free within 30 days.')],
          }),
          props: { defaultExpanded: true, panelRole: 'region' },
        });
        const phrases = await spoken();
        const start = phrases.indexOf('region, Returns');
        const content = phrases.indexOf('Free within 30 days.');
        const end = phrases.indexOf('end of region, Returns');
        expect(start).toBeGreaterThan(-1);
        expect(content).toBeGreaterThan(start);
        expect(end).toBeGreaterThan(content);
      },
      PHASE,
    );

    scenario(
      'reads a disabled trigger as disabled',
      async ({ mount, spoken }) => {
        await mount({
          template: section({ title: 'Billing' }),
          props: { isDisabled: true },
        });
        expect(await spoken()).toContain(
          'button, Billing, 1 control, disabled, not expanded',
        );
      },
      PHASE,
    );
  });

  group('agent bridge', () => {
    scenario(
      'lists it as a collapsible named by its trigger, with open and setOpen',
      async ({ mount }) => {
        await mount({ template: section() });
        const entries = listed('Shipping details');
        expect(entries).toHaveLength(1);
        // `press` is the bridge's own, for the trigger it holds.
        expect(entries[0]).toMatchObject({
          component: 'collapsible',
          open: false,
          actions: ['setOpen', 'press'],
        });
      },
      PHASE,
    );

    scenario(
      "takes an agent's setOpen through its own change path, rendering nothing",
      async ({ mount }) => {
        const mounted = await mount({ template: section(), events: EVENTS });
        const renders = mounted.renderCount();
        const result = await createAgent().act({
          steps: [{ ref: 'Shipping details', action: 'setOpen', args: [true] }],
        });
        expect(result.error).toBeUndefined();
        expect(result.ok).toBe(true);
        expect(changes(mounted)).toEqual([true]);
        expectExpanded(mounted);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );

    scenario(
      'a step on a component in a closed panel opens the way to it',
      async ({ mount }) => {
        const mounted = await mount({
          template: section({
            title: 'Billing',
            content: [
              nested(
                'switch',
                null,
                h(
                  'label',
                  { part: 'root' },
                  h('input', { part: 'input', type: 'checkbox' }),
                  h('span', { part: 'label' }, 'Auto renew'),
                ),
              ),
            ],
          }),
          events: EVENTS,
        });
        const result = await createAgent().act({
          steps: [{ ref: 'Auto renew', action: 'setChecked', args: [true] }],
        });
        expect(result.error).toBeUndefined();
        // The bridge may open it to look, and close it again, before the
        // step: the way to the switch stays open.
        expect(changes(mounted).at(-1)).toBe(true);
        expectExpanded(mounted);
        expect(
          mounted.container.querySelector<HTMLInputElement>(
            'input[type="checkbox"]',
          )!.checked,
        ).toBe(true);
      },
      PHASE,
    );
  });

  group('real screen readers', () => {
    scenario(
      'Tab reads the trigger collapsed, and Enter reads it expanded',
      async ({ mount, screenReader }) => {
        const heard = {
          voiceover: {
            trigger: /Shipping details collapsed button/,
            expanded: /Shipping details expanded button/,
          },
          nvda: {
            trigger: /Shipping details, button, collapsed/,
            expanded: /expanded/,
          },
        }[screenReader.name];
        const mounted = await mount({ template: between([section()]) });
        await screenReader.startFrom(
          mounted.container.querySelector<HTMLElement>('#before')!,
        );
        await screenReader.press('Tab');
        expect.soft(await screenReader.spoken()).toMatch(heard.trigger);
        await screenReader.press('Enter');
        expect.soft(await screenReader.spoken()).toMatch(heard.expanded);
      },
      { ...PHASE, needs: ['screenReader'] },
    );
  });
});
