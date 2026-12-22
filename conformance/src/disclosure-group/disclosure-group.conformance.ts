/**
 * DisclosureGroup conformance, from the Disclosure spec approved by @tenphi
 * on 2026-12-07 (`packages/core/src/components/disclosure/spec.md`): an
 * accordion whose `value` lists its expanded disclosures by their `value`;
 * single mode, where expanding one collapses the others, and
 * `allowsMultipleExpanded`; a controlled value; values with no disclosure;
 * a disclosure without a `value`, which stays on its own; disabled; find in
 * page through the group; focus that a collapsing panel gives back; public
 * state, render counts, spoken output and the agent bridge. The disclosures
 * are nested Disclosure components.
 *
 * Phase 15, so every adapter skips these scenarios until the implementation
 * raises the adapters' phase for this suite.
 *
 * A group that keeps its expanded disclosure (`isCollapsible: false`,
 * Keeping one expanded and Resolved questions 6, owner, 2026-12-08, #362)
 * is phase 24.
 *
 * Only the group's events are recorded: a nested disclosure's own are the
 * Disclosure suite's, so a disclosure's state is read from its trigger.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h, nested, partSelector } from '@uniaria/testing';
import type {
  Mounted,
  TemplateComponent,
  TemplateElement,
  TemplateNode,
} from '@uniaria/testing';
import { expect } from 'vitest';

import type { DisclosureGroupProps, DisclosureGroupState } from './types';

type MountedGroup = Mounted<DisclosureGroupProps, DisclosureGroupState>;

const PHASE = { phase: 15 } as const;

const KEEPING = { phase: 24 } as const;

const EVENTS = ['valueChange'];

/** Whether this browser has `hidden="until-found"` and find in page reveals. */
const canFind = () => 'onbeforematch' in HTMLElement.prototype;

/** A closed panel's `hidden`: `until-found` where the browser has it. */
const closedHidden = () => (canFind() ? 'until-found' : '');

/** The FAQ's disclosures: their value and their trigger's text. */
const FAQ = [
  ['shipping', 'Shipping'],
  ['returns', 'Returns'],
  ['billing', 'Billing'],
] as const;

/**
 * A disclosure in the group: the trigger in an `<h3>`, then the panel. The
 * trigger's id is its value, so scenarios find it.
 */
function item(
  value: string | undefined,
  title: string,
  props: Readonly<Record<string, unknown>> = {},
  content: readonly TemplateNode[] = [h('p', null, `${title} answer.`)],
): TemplateComponent {
  const id = value ?? title.toLowerCase();
  return nested(
    'disclosure',
    { ...(value === undefined ? {} : { value }), ...props },
    h(
      'div',
      { part: 'root' },
      h('h3', null, h('button', { part: 'trigger', id }, title)),
      h('div', { part: 'panel', id: `${id}-panel` }, ...content),
    ),
  );
}

const ITEMS = FAQ.map(([value, title]) => item(value, title));

/** The group: a root around its disclosures. */
function faq(items: readonly TemplateNode[] = ITEMS): TemplateElement {
  return h('div', { part: 'root' }, ...items);
}

function byId(mounted: MountedGroup, id: string): HTMLElement {
  return mounted.container.querySelector<HTMLElement>(`#${id}`)!;
}

function activeElement(mounted: MountedGroup): Element | null {
  return mounted.container.ownerDocument.activeElement;
}

/** Every disclosure's trigger, in document order. */
function triggers(mounted: MountedGroup): HTMLElement[] {
  return Array.from(
    mounted.container.querySelectorAll<HTMLElement>(
      partSelector('disclosure', 'trigger'),
    ),
  );
}

/** The ids of the expanded disclosures' triggers, in document order. */
function expanded(mounted: MountedGroup): string[] {
  return triggers(mounted)
    .filter((trigger) => trigger.getAttribute('aria-expanded') === 'true')
    .map((trigger) => trigger.id);
}

/** The ids of the triggers whose panels are shown, in document order. */
function shown(mounted: MountedGroup): string[] {
  return triggers(mounted)
    .filter((trigger) => !byId(mounted, `${trigger.id}-panel`).hidden)
    .map((trigger) => trigger.id);
}

/** The ids of the triggers a group keeps expanded: `aria-disabled`. */
function kept(mounted: MountedGroup): string[] {
  return triggers(mounted)
    .filter((trigger) => trigger.getAttribute('aria-disabled') === 'true')
    .map((trigger) => trigger.id);
}

/** Waits for the panels that are closing to hide. */
async function settled(mounted: MountedGroup): Promise<void> {
  await expect.poll(() => shown(mounted)).toEqual(expanded(mounted));
}

/** The `valueChange` details so far, in order. */
function changes(mounted: MountedGroup): unknown[] {
  return mounted.events
    .filter((event) => event.name === 'valueChange')
    .map((event) => event.detail);
}

/**
 * Follows a fragment link to `id`, inside a closed panel: the browser's find
 * in page reveal (`beforematch`), which a script can't fake. The page's URL
 * and scroll go back afterwards.
 */
async function followLink(
  mounted: MountedGroup,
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

/** A link far above the FAQ to `#return-window`, in the Returns panel. */
function linked(): TemplateNode[] {
  return [
    h('a', { href: '#return-window' }, 'Return window'),
    h('div', { style: 'height: 3000px' }),
    faq([
      item('shipping', 'Shipping'),
      item('returns', 'Returns', {}, [
        h('p', { id: 'return-window' }, 'Free within 30 days.'),
      ]),
    ]),
  ];
}

export const disclosureGroupConformance = defineConformance<
  DisclosureGroupProps,
  DisclosureGroupState
>('disclosure-group', ({ scenario, group }) => {
  group('anatomy', () => {
    scenario(
      'a root with no role around disclosures that start collapsed',
      async ({ mount }) => {
        const mounted = await mount({ template: faq() });
        const root = mounted.part('root');
        expect(root.hasAttribute('role')).toBe(false);
        expect(root.hasAttribute('data-multiple')).toBe(false);
        expect(root.hasAttribute('data-disabled')).toBe(false);
        expect(triggers(mounted)).toHaveLength(3);
        expect(expanded(mounted)).toEqual([]);
        for (const trigger of triggers(mounted)) {
          expect(
            byId(mounted, `${trigger.id}-panel`).getAttribute('hidden'),
          ).toBe(closedHidden());
        }
      },
      PHASE,
    );

    scenario(
      'allowsMultipleExpanded marks the root',
      async ({ mount }) => {
        const mounted = await mount({
          template: faq(),
          props: { allowsMultipleExpanded: true },
        });
        expect(mounted.part('root').hasAttribute('data-multiple')).toBe(true);
        await mounted.setProps({ allowsMultipleExpanded: false });
        expect(mounted.part('root').hasAttribute('data-multiple')).toBe(false);
      },
      PHASE,
    );
  });

  group('value', () => {
    scenario(
      'defaultValue expands its disclosures, reporting nothing',
      async ({ mount }) => {
        const mounted = await mount({
          template: faq(),
          props: { defaultValue: ['returns'] },
          events: EVENTS,
        });
        expect(expanded(mounted)).toEqual(['returns']);
        expect(shown(mounted)).toEqual(['returns']);
        expect(mounted.state().value).toEqual(['returns']);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a press expands one and collapses the others, reporting every value once per press',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: faq(), events: EVENTS });
        await pointer.click(byId(mounted, 'shipping'));
        expect(changes(mounted)).toEqual([['shipping']]);
        expect(expanded(mounted)).toEqual(['shipping']);

        await pointer.click(byId(mounted, 'returns'));
        expect(changes(mounted)).toEqual([['shipping'], ['returns']]);
        expect(expanded(mounted)).toEqual(['returns']);
        expect(mounted.state().value).toEqual(['returns']);
        await settled(mounted);
        expect(shown(mounted)).toEqual(['returns']);
      },
      PHASE,
    );

    scenario(
      'a press on the expanded one collapses it',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: faq(),
          props: { defaultValue: ['returns'] },
          events: EVENTS,
        });
        await pointer.click(byId(mounted, 'returns'));
        expect(changes(mounted)).toEqual([[]]);
        expect(expanded(mounted)).toEqual([]);
        await settled(mounted);
      },
      PHASE,
    );

    scenario(
      'allowsMultipleExpanded: presses add and remove, keeping the others',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: faq(),
          props: { allowsMultipleExpanded: true },
          events: EVENTS,
        });
        await pointer.click(byId(mounted, 'shipping'));
        await pointer.click(byId(mounted, 'billing'));
        expect(expanded(mounted)).toEqual(['shipping', 'billing']);
        await pointer.click(byId(mounted, 'shipping'));
        expect(expanded(mounted)).toEqual(['billing']);
        expect(changes(mounted)).toEqual([
          ['shipping'],
          ['shipping', 'billing'],
          ['billing'],
        ]);
      },
      PHASE,
    );

    scenario(
      'controlled, it follows props, and a press only asks for the change',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: faq(),
          props: { value: ['shipping'] },
          events: EVENTS,
        });
        await pointer.click(byId(mounted, 'returns'));
        expect(changes(mounted)).toEqual([['returns']]);
        expect(expanded(mounted)).toEqual(['shipping']);

        await mounted.setProps({ value: ['returns'] });
        expect(expanded(mounted)).toEqual(['returns']);
        await settled(mounted);
        expect(changes(mounted)).toEqual([['returns']]);
      },
      PHASE,
    );

    scenario(
      'a value can expand them all, even in single mode',
      async ({ mount }) => {
        const mounted = await mount({
          template: faq(),
          props: { value: [] },
          events: EVENTS,
        });
        await mounted.setProps({ value: ['shipping', 'returns', 'billing'] });
        expect(expanded(mounted)).toEqual(['shipping', 'returns', 'billing']);
        expect(shown(mounted)).toEqual(['shipping', 'returns', 'billing']);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'values with no disclosure stay in the value and show nothing',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: faq(),
          props: { defaultValue: ['gift-cards'], allowsMultipleExpanded: true },
          events: EVENTS,
        });
        expect(expanded(mounted)).toEqual([]);
        await pointer.click(byId(mounted, 'billing'));
        expect(changes(mounted)).toEqual([['gift-cards', 'billing']]);
        expect(expanded(mounted)).toEqual(['billing']);
      },
      PHASE,
    );

    scenario(
      'a disclosure without a value stays on its own',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: faq([
            item('shipping', 'Shipping'),
            item(undefined, 'Contact'),
            item('returns', 'Returns'),
          ]),
          props: { defaultValue: ['shipping'] },
          events: EVENTS,
        });
        await pointer.click(byId(mounted, 'contact'));
        expect(changes(mounted)).toEqual([]);
        expect(expanded(mounted)).toEqual(['shipping', 'contact']);

        await pointer.click(byId(mounted, 'returns'));
        expect(changes(mounted)).toEqual([['returns']]);
        expect(expanded(mounted)).toEqual(['contact', 'returns']);
      },
      PHASE,
    );

    scenario(
      "a disclosure without a value inside a grouped one's panel stays on its own",
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: faq([
            item('shipping', 'Shipping', {}, [item(undefined, 'Customs')]),
            item('returns', 'Returns'),
          ]),
          props: { defaultValue: ['shipping'] },
          events: EVENTS,
        });
        await pointer.click(byId(mounted, 'customs'));
        expect(changes(mounted)).toEqual([]);
        expect(expanded(mounted)).toEqual(['shipping', 'customs']);
      },
      PHASE,
    );
  });

  group('disabled', () => {
    scenario(
      'a disabled group disables every disclosure, and each keeps its state',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: faq(),
          props: { isDisabled: true, defaultValue: ['returns'] },
          events: EVENTS,
        });
        expect(mounted.part('root').hasAttribute('data-disabled')).toBe(true);
        for (const trigger of triggers(mounted)) {
          expect(trigger.hasAttribute('disabled'), trigger.id).toBe(true);
          expect(trigger.hasAttribute('data-disabled'), trigger.id).toBe(true);
        }
        expect(mounted.state().isDisabled).toBe(true);
        await pointer.click(byId(mounted, 'shipping'));
        byId(mounted, 'returns').click();
        expect(changes(mounted)).toEqual([]);
        expect(expanded(mounted)).toEqual(['returns']);

        await mounted.setProps({ isDisabled: false });
        expect(mounted.part('root').hasAttribute('data-disabled')).toBe(false);
        await pointer.click(byId(mounted, 'shipping'));
        expect(changes(mounted)).toEqual([['shipping']]);
      },
      PHASE,
    );

    scenario(
      "a disclosure's own isDisabled disables only it",
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: faq([
            item('shipping', 'Shipping', { isDisabled: true }),
            item('returns', 'Returns'),
          ]),
          events: EVENTS,
        });
        expect(byId(mounted, 'shipping').hasAttribute('disabled')).toBe(true);
        expect(byId(mounted, 'returns').hasAttribute('disabled')).toBe(false);
        expect(mounted.part('root').hasAttribute('data-disabled')).toBe(false);
        await pointer.click(byId(mounted, 'shipping'));
        expect(changes(mounted)).toEqual([]);
        await pointer.click(byId(mounted, 'returns'));
        expect(changes(mounted)).toEqual([['returns']]);
      },
      PHASE,
    );
  });

  group('keeping one expanded', () => {
    scenario(
      "the kept trigger is aria-disabled and focusable, and the disclosure isn't disabled",
      async ({ mount }) => {
        const mounted = await mount({
          template: faq(),
          props: { isCollapsible: false, defaultValue: ['returns'] },
        });
        expect(expanded(mounted)).toEqual(['returns']);
        expect(kept(mounted)).toEqual(['returns']);
        const trigger = byId(mounted, 'returns');
        expect(trigger.hasAttribute('disabled')).toBe(false);
        expect(trigger.getAttribute('tabindex')).not.toBe('-1');
        trigger.focus();
        expect(activeElement(mounted)).toBe(trigger);
        expect(trigger.hasAttribute('data-focused')).toBe(true);
        expect(trigger.hasAttribute('data-disabled')).toBe(false);
        const panel = byId(mounted, 'returns-panel');
        expect(panel.hidden).toBe(false);
        expect(panel.hasAttribute('data-disabled')).toBe(false);
        expect(mounted.part('root').hasAttribute('data-disabled')).toBe(false);
        expect(mounted.state().isDisabled).toBe(false);
        for (const id of ['shipping', 'billing']) {
          expect(byId(mounted, id).hasAttribute('aria-disabled'), id).toBe(
            false,
          );
        }
      },
      KEEPING,
    );

    scenario(
      'a press, Enter or Space on the kept trigger does nothing and shows no hover',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: faq(),
          props: { isCollapsible: false, defaultValue: ['returns'] },
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        const trigger = byId(mounted, 'returns');
        await pointer.moveOutside(mounted.part('root'));
        await pointer.move(trigger);
        expect(trigger.hasAttribute('data-hovered')).toBe(false);
        await pointer.down(trigger);
        expect(trigger.hasAttribute('data-pressed')).toBe(false);
        await pointer.up();
        trigger.focus();
        await keyboard.press('Enter');
        await keyboard.press('Space');
        expect(changes(mounted)).toEqual([]);
        expect(expanded(mounted)).toEqual(['returns']);
        expect(shown(mounted)).toEqual(['returns']);
        expect(kept(mounted)).toEqual(['returns']);
        expect(mounted.renderCount()).toBe(renders);
      },
      KEEPING,
    );

    scenario(
      'another disclosure expanding replaces the kept one, which can be pressed again',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: faq(),
          props: { isCollapsible: false, defaultValue: ['returns'] },
          events: EVENTS,
        });
        await pointer.click(byId(mounted, 'shipping'));
        expect(changes(mounted)).toEqual([['shipping']]);
        expect(expanded(mounted)).toEqual(['shipping']);
        expect(kept(mounted)).toEqual(['shipping']);
        await settled(mounted);

        await pointer.click(byId(mounted, 'returns'));
        expect(changes(mounted)).toEqual([['shipping'], ['returns']]);
        expect(kept(mounted)).toEqual(['returns']);
      },
      KEEPING,
    );

    scenario(
      'nothing expands one by itself; the first one pressed is kept',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: faq(),
          props: { isCollapsible: false },
          events: EVENTS,
        });
        expect(expanded(mounted)).toEqual([]);
        expect(kept(mounted)).toEqual([]);
        expect(changes(mounted)).toEqual([]);

        await pointer.click(byId(mounted, 'billing'));
        await pointer.click(byId(mounted, 'billing'));
        expect(changes(mounted)).toEqual([['billing']]);
        expect(expanded(mounted)).toEqual(['billing']);
        expect(kept(mounted)).toEqual(['billing']);
      },
      KEEPING,
    );

    scenario(
      'with allowsMultipleExpanded it does nothing',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: faq(),
          props: {
            isCollapsible: false,
            allowsMultipleExpanded: true,
            defaultValue: ['returns'],
          },
          events: EVENTS,
        });
        expect(kept(mounted)).toEqual([]);
        await pointer.click(byId(mounted, 'returns'));
        expect(changes(mounted)).toEqual([[]]);
        expect(expanded(mounted)).toEqual([]);
      },
      KEEPING,
    );

    scenario(
      'isCollapsible coming back lets the expanded one collapse',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: faq(),
          props: { isCollapsible: false, defaultValue: ['returns'] },
          events: EVENTS,
        });
        await mounted.setProps({ isCollapsible: true });
        expect(kept(mounted)).toEqual([]);
        await pointer.click(byId(mounted, 'returns'));
        expect(changes(mounted)).toEqual([[]]);
        expect(expanded(mounted)).toEqual([]);

        await mounted.setProps({ isCollapsible: false });
        expect(kept(mounted)).toEqual([]);
      },
      KEEPING,
    );

    scenario(
      'controlled, the consumer can still empty the value',
      async ({ mount }) => {
        const mounted = await mount({
          template: faq(),
          props: { isCollapsible: false, value: ['returns'] },
          events: EVENTS,
        });
        expect(kept(mounted)).toEqual(['returns']);
        await mounted.setProps({ value: [] });
        expect(expanded(mounted)).toEqual([]);
        expect(kept(mounted)).toEqual([]);
        await settled(mounted);
        expect(changes(mounted)).toEqual([]);
      },
      KEEPING,
    );

    scenario(
      'a match in another panel replaces the kept one',
      async ({ mount }) => {
        const mounted = await mount({
          template: linked(),
          props: { isCollapsible: false, defaultValue: ['shipping'] },
          events: EVENTS,
        });
        if (!canFind()) return;
        await followLink(mounted, 'return-window', async () => {
          await expect.poll(() => changes(mounted)).toEqual([['returns']]);
          expect(expanded(mounted)).toEqual(['returns']);
          expect(kept(mounted)).toEqual(['returns']);
          await settled(mounted);
        });
      },
      KEEPING,
    );

    scenario(
      "an agent's setOpen(false) on the kept disclosure is refused",
      async ({ mount }) => {
        const mounted = await mount({
          template: faq(),
          props: { isCollapsible: false, defaultValue: ['returns'] },
          events: EVENTS,
        });
        const result = await createAgent().act({
          steps: [{ ref: 'Returns', action: 'setOpen', args: [false] }],
        });
        expect(result.ok).toBe(false);
        expect(changes(mounted)).toEqual([]);
        expect(expanded(mounted)).toEqual(['returns']);
      },
      KEEPING,
    );

    scenario(
      'reads the kept trigger as disabled and expanded',
      async ({ mount, spoken }) => {
        await mount({
          template: faq(),
          props: { isCollapsible: false, defaultValue: ['returns'] },
        });
        const phrases = await spoken();
        expect(phrases).toContain(
          'button, Returns, 1 control, disabled, expanded',
        );
        expect(phrases).toContain('button, Shipping, 1 control, not expanded');
      },
      KEEPING,
    );
  });

  group('find in page', () => {
    scenario(
      "a match in a closed panel changes the group's value, collapsing the expanded one",
      async ({ mount }) => {
        const mounted = await mount({
          template: linked(),
          props: { defaultValue: ['shipping'] },
          events: EVENTS,
        });
        if (!canFind()) return;
        await followLink(mounted, 'return-window', async () => {
          await expect.poll(() => changes(mounted)).toEqual([['returns']]);
          expect(expanded(mounted)).toEqual(['returns']);
          await settled(mounted);
        });
      },
      PHASE,
    );

    scenario(
      'a controlled group that refuses a match keeps the panel closed and findable',
      async ({ mount }) => {
        const mounted = await mount({
          template: linked(),
          props: { value: [] },
          events: EVENTS,
        });
        if (!canFind()) return;
        await followLink(mounted, 'return-window', async () => {
          await expect.poll(() => changes(mounted)).toEqual([['returns']]);
          expect(expanded(mounted)).toEqual([]);
          await expect
            .poll(() => byId(mounted, 'returns-panel').getAttribute('hidden'))
            .toBe('until-found');
        });
      },
      PHASE,
    );
  });

  group('focus', () => {
    scenario(
      'a panel the group collapses with focus inside gives focus to its trigger',
      async ({ mount }) => {
        const mounted = await mount({
          template: faq([
            item('shipping', 'Shipping', {}, [
              h('input', { id: 'zip', 'aria-label': 'ZIP code' }),
            ]),
            item('returns', 'Returns'),
          ]),
          props: { value: ['shipping'] },
        });
        byId(mounted, 'zip').focus();
        await mounted.setProps({ value: ['returns'] });
        expect(activeElement(mounted)).toBe(byId(mounted, 'shipping'));
      },
      PHASE,
    );
  });

  group('state', () => {
    scenario(
      'public state follows props and presses',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: faq() });
        expect(mounted.state()).toEqual({
          value: [],
          allowsMultipleExpanded: false,
          isDisabled: false,
        });
        await pointer.click(byId(mounted, 'billing'));
        expect(mounted.state().value).toEqual(['billing']);
        await mounted.setProps({
          allowsMultipleExpanded: true,
          isDisabled: true,
        });
        expect(mounted.state()).toEqual({
          value: ['billing'],
          allowsMultipleExpanded: true,
          isDisabled: true,
        });
      },
      PHASE,
    );

    scenario(
      'presses and uncontrolled changes never re-render the owner',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({ template: faq(), events: EVENTS });
        const renders = mounted.renderCount();
        await pointer.move(byId(mounted, 'shipping'));
        await pointer.click(byId(mounted, 'shipping'));
        await pointer.click(byId(mounted, 'returns'));
        await keyboard.press('Enter');
        await settled(mounted);
        expect(changes(mounted)).toEqual([['shipping'], ['returns'], []]);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads each disclosure by its heading and trigger, and the expanded panel as a group',
      async ({ mount, spoken }) => {
        await mount({
          template: faq(),
          props: { defaultValue: ['returns'] },
        });
        const phrases = await spoken();
        expect(phrases).toContain('heading, Shipping, level 3');
        expect(phrases).toContain('button, Shipping, 1 control, not expanded');
        const trigger = phrases.indexOf('button, Returns, 1 control, expanded');
        const start = phrases.indexOf('group, Returns');
        const content = phrases.indexOf('Returns answer.');
        const end = phrases.indexOf('end of group, Returns');
        expect(trigger).toBeGreaterThan(-1);
        expect(start).toBeGreaterThan(trigger);
        expect(content).toBeGreaterThan(start);
        expect(end).toBeGreaterThan(content);
        expect(phrases).toContain('button, Billing, 1 control, not expanded');
      },
      PHASE,
    );

    scenario(
      'reads the triggers of a disabled group as disabled',
      async ({ mount, spoken }) => {
        await mount({ template: faq(), props: { isDisabled: true } });
        expect(await spoken()).toContain(
          'button, Billing, 1 control, disabled, not expanded',
        );
      },
      PHASE,
    );
  });

  group('agent bridge', () => {
    scenario(
      'lists the disclosures, not the group',
      async ({ mount }) => {
        await mount({
          template: faq(),
          props: { defaultValue: ['returns'] },
        });
        const components = createAgent()
          .snapshot()
          .filter((component) => !component.offPage);
        const collapsibles = components.filter(
          (component) => component.component === 'collapsible',
        );
        expect(collapsibles.map((component) => component.label)).toEqual([
          'Shipping',
          'Returns',
          'Billing',
        ]);
        expect(collapsibles.map((component) => component.open)).toEqual([
          false,
          true,
          false,
        ]);
        expect(
          components.some(
            (component) => component.component === 'disclosure-group',
          ),
        ).toBe(false);
      },
      PHASE,
    );

    scenario(
      'setOpen on a disclosure goes through the group, as a press would',
      async ({ mount }) => {
        const mounted = await mount({
          template: faq(),
          props: { defaultValue: ['shipping'] },
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        const result = await createAgent().act({
          steps: [{ ref: 'Returns', action: 'setOpen', args: [true] }],
        });
        expect(result.error).toBeUndefined();
        expect(result.ok).toBe(true);
        expect(changes(mounted)).toEqual([['returns']]);
        expect(expanded(mounted)).toEqual(['returns']);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('real screen readers', () => {
    scenario(
      'Tab reads the next trigger, and Space reads it expanded',
      async ({ mount, screenReader }) => {
        const heard = {
          voiceover: {
            first: /Shipping collapsed button/,
            next: /Returns collapsed button/,
            expanded: /Returns expanded button/,
          },
          nvda: {
            first: /Shipping, button, collapsed/,
            next: /Returns, button, collapsed/,
            expanded: /expanded/,
          },
        }[screenReader.name];
        const mounted = await mount({
          template: [
            h('input', { id: 'before', 'aria-label': 'Before' }),
            faq(),
          ],
        });
        await screenReader.startFrom(
          mounted.container.querySelector<HTMLElement>('#before')!,
        );
        await screenReader.press('Tab');
        expect.soft(await screenReader.spoken()).toMatch(heard.first);
        await screenReader.press('Tab');
        expect.soft(await screenReader.spoken()).toMatch(heard.next);
        await screenReader.press('Space');
        expect.soft(await screenReader.spoken()).toMatch(heard.expanded);
      },
      { ...PHASE, needs: ['screenReader'] },
    );
  });
});
