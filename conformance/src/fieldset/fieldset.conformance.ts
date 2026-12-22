/**
 * Fieldset conformance, from the Field spec as changed on 2026-12-08
 * (owner, #362; `packages/core/src/components/field/spec.md`): its parts,
 * the root's references to the legend and the description (only parts that
 * are rendered), `isDisabled` with the root's native `disabled`, a disabled
 * fieldset around it, the fields in it following a disabled set (step 1 of
 * A disabled fieldset, the first-child legend excepted), and spoken output.
 * Everything here is phase 27.
 */

import { defineConformance, h, nested } from '@uniaria/testing';
import type {
  Mounted,
  TemplateComponent,
  TemplateElement,
  TemplateNode,
} from '@uniaria/testing';
import { expect } from 'vitest';

import type { FieldsetProps, FieldsetState } from './types';

type MountedFieldset = Mounted<FieldsetProps, FieldsetState>;

const PHASE = { phase: 27 } as const;

const PARTS = ['root', 'legend', 'description'];

/** A TextField, with its label and input, named by `name`. */
function textField(name: string, label: string): TemplateComponent {
  return nested(
    'text-field',
    { name },
    h(
      'div',
      { part: 'root', 'data-field': name },
      h('label', { part: 'label' }, label),
      h('input', { part: 'input' }),
    ),
  );
}

/** A Checkbox inside a `span`, so it fits in a legend. */
function checkbox(name: string, label: string): TemplateComponent {
  return nested(
    'checkbox',
    { name, labelElementType: 'span' },
    h(
      'span',
      { part: 'root', 'data-field': name },
      h(
        'label',
        { part: 'wrapper' },
        h('input', { part: 'input', type: 'checkbox' }),
        h('span', { part: 'label' }, label),
      ),
    ),
  );
}

interface AddressOptions {
  /** The legend part; `null` leaves it out. */
  readonly legend?: TemplateElement | null;
  /** The description's text; `null` leaves the part out. */
  readonly description?: string | null;
  /** What the set holds after its legend and description. */
  readonly fields?: readonly TemplateNode[];
}

/**
 * The spec's example: a `<fieldset>` root, its legend "Shipping address",
 * its description and a TextField "Street".
 */
function address({
  legend = h('legend', { part: 'legend' }, 'Shipping address'),
  description = 'Where we send your order',
  fields = [textField('street', 'Street')],
}: AddressOptions = {}): TemplateElement {
  const children: TemplateNode[] = [];
  if (legend) children.push(legend);
  if (description !== null) {
    children.push(h('p', { part: 'description' }, description));
  }
  return h('fieldset', { part: 'root' }, ...children, ...fields);
}

/** The ids an attribute lists; empty when it is missing. */
function idList(element: Element, attribute: string): string[] {
  return element.getAttribute(attribute)?.split(' ').filter(Boolean) ?? [];
}

/** A state attribute is on every rendered part, or on none. */
function expectOnEveryPart(
  mounted: MountedFieldset,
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

/** A nested field's root, by the `data-field` its template gives it. */
function fieldRoot(mounted: MountedFieldset, name: string): HTMLElement {
  const root = mounted.container.querySelector<HTMLElement>(
    `[data-field="${name}"]`,
  );
  if (!root) throw new Error(`No field "${name}" in the template.`);
  return root;
}

/** A nested field's native input. */
function inputOf(mounted: MountedFieldset, name: string): HTMLInputElement {
  const input = fieldRoot(mounted, name).querySelector('input');
  if (!input) throw new Error(`No input in field "${name}".`);
  return input;
}

/**
 * A nested field is disabled, as by its own `isDisabled`, or not:
 * `data-disabled` on its root and its input, and its input disabled. Its
 * state follows the set a microtask after the set changes, so this waits.
 * The input is the browser's: the set disables it natively, and UniAria
 * writes no `disabled` on it for the set (Field spec, A disabled fieldset).
 */
async function expectFieldDisabled(
  mounted: MountedFieldset,
  name: string,
  disabled: boolean,
): Promise<void> {
  await expect
    .poll(() => fieldRoot(mounted, name).hasAttribute('data-disabled'))
    .toBe(disabled);
  const input = inputOf(mounted, name);
  expect(input.hasAttribute('data-disabled'), 'data-disabled on input').toBe(
    disabled,
  );
  expect(input.matches(':disabled'), 'input disabled').toBe(disabled);
  expect(input.hasAttribute('disabled'), 'disabled written on input').toBe(
    false,
  );
}

/** Lets a fieldset's change reach what watches it, so a check that nothing changed means it. */
const nextTask = () => new Promise((resolve) => setTimeout(resolve));

export const fieldsetConformance = defineConformance<
  FieldsetProps,
  FieldsetState
>('fieldset', ({ scenario, group }) => {
  group('anatomy', () => {
    scenario(
      'marks its parts and links the legend and the description',
      async ({ mount }) => {
        const mounted = await mount({ template: address() });
        const root = mounted.part('root');
        const legend = mounted.part('legend');
        const description = mounted.part('description');
        expect(root.localName).toBe('fieldset');
        // A `<fieldset>` has its role; none is written.
        expect(root.hasAttribute('role')).toBe(false);
        expect(legend.id).not.toBe('');
        expect(description.id).not.toBe('');
        expect(idList(root, 'aria-labelledby')).toEqual([legend.id]);
        expect(idList(root, 'aria-describedby')).toEqual([description.id]);
        expect(root.hasAttribute('disabled')).toBe(false);
        expectOnEveryPart(mounted, 'data-disabled', false);
        expect(mounted.state()).toEqual({ isDisabled: false });
      },
      PHASE,
    );

    scenario(
      'keeps the ids the consumer gives its legend and description',
      async ({ mount }) => {
        const mounted = await mount({
          template: h(
            'fieldset',
            { part: 'root' },
            h('legend', { part: 'legend', id: 'ship-legend' }, 'Shipping'),
            h(
              'p',
              { part: 'description', id: 'ship-hint' },
              'Where we send your order',
            ),
            textField('street', 'Street'),
          ),
        });
        const root = mounted.part('root');
        expect(mounted.part('legend').id).toBe('ship-legend');
        expect(mounted.part('description').id).toBe('ship-hint');
        expect(idList(root, 'aria-labelledby')).toEqual(['ship-legend']);
        expect(idList(root, 'aria-describedby')).toEqual(['ship-hint']);
      },
      PHASE,
    );

    scenario(
      'links only the parts that are rendered',
      async ({ mount }) => {
        const mounted = await mount({
          template: address({ legend: null, description: null }),
        });
        const root = mounted.part('root');
        expect(root.hasAttribute('aria-labelledby')).toBe(false);
        expect(root.hasAttribute('aria-describedby')).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a legend that is not a <legend> names the set',
      async ({ mount, spoken }) => {
        const mounted = await mount({
          template: address({
            legend: h('div', { part: 'legend' }, 'Shipping address'),
          }),
        });
        expect(idList(mounted.part('root'), 'aria-labelledby')).toEqual([
          mounted.part('legend').id,
        ]);
        expect(await spoken()).toContain(
          'group, Shipping address, Where we send your order',
        );
      },
      PHASE,
    );
  });

  group('disabled', () => {
    scenario(
      'isDisabled writes the native disabled and data-disabled on every part',
      async ({ mount }) => {
        const mounted = await mount({
          template: address(),
          props: { isDisabled: true },
        });
        const root = mounted.part('root');
        expect(root.hasAttribute('disabled')).toBe(true);
        expect((root as HTMLFieldSetElement).disabled).toBe(true);
        expectOnEveryPart(mounted, 'data-disabled', true);
        expect(mounted.state()).toEqual({ isDisabled: true });

        await mounted.setProps({ isDisabled: false });
        expect(root.hasAttribute('disabled')).toBe(false);
        expectOnEveryPart(mounted, 'data-disabled', false);
        expect(mounted.state()).toEqual({ isDisabled: false });
      },
      PHASE,
    );

    scenario(
      'disables the fields in it, and enables them again',
      async ({ mount }) => {
        const mounted = await mount({
          template: address({
            fields: [textField('street', 'Street'), textField('city', 'City')],
          }),
        });
        await expectFieldDisabled(mounted, 'street', false);

        await mounted.setProps({ isDisabled: true });
        await expectFieldDisabled(mounted, 'street', true);
        await expectFieldDisabled(mounted, 'city', true);

        await mounted.setProps({ isDisabled: false });
        await expectFieldDisabled(mounted, 'street', false);
        await expectFieldDisabled(mounted, 'city', false);
      },
      PHASE,
    );

    scenario(
      'enables the inputs in it as soon as it is enabled',
      async ({ mount }) => {
        const mounted = await mount({
          template: address(),
          props: { isDisabled: true },
        });
        await expectFieldDisabled(mounted, 'street', true);

        // A script that enables the set and focuses a field in one task
        // finds the field's input enabled, as in a plain fieldset.
        await mounted.setProps({ isDisabled: false });
        const input = inputOf(mounted, 'street');
        expect(input.matches(':disabled')).toBe(false);
        input.focus();
        expect(document.activeElement).toBe(input);
      },
      PHASE,
    );

    scenario(
      'leaves a field in its first-child legend enabled',
      async ({ mount }) => {
        const mounted = await mount({
          template: address({
            legend: h(
              'legend',
              { part: 'legend' },
              'Billing address ',
              checkbox('same', 'Same as shipping'),
            ),
          }),
          props: { isDisabled: true },
        });
        await expectFieldDisabled(mounted, 'street', true);
        await nextTask();
        const same = inputOf(mounted, 'same');
        // As HTML has it: the browser leaves it enabled, and so does UniAria.
        expect(same.matches(':disabled')).toBe(false);
        expect(same.hasAttribute('disabled')).toBe(false);
        expect(fieldRoot(mounted, 'same').hasAttribute('data-disabled')).toBe(
          false,
        );
      },
      PHASE,
    );

    scenario(
      'a disabled fieldset around it disables it without its own disabled',
      async ({ mount }) => {
        const mounted = await mount({
          template: h('fieldset', null, address()),
        });
        const outer = mounted.container.querySelector('fieldset')!;
        const root = mounted.part('root');
        expect(outer).not.toBe(root);

        outer.disabled = true;
        await expect.poll(() => root.hasAttribute('data-disabled')).toBe(true);
        expectOnEveryPart(mounted, 'data-disabled', true);
        expect(mounted.state()).toEqual({ isDisabled: true });
        // The outer set disables what it holds; the root gets no `disabled`.
        expect(root.hasAttribute('disabled')).toBe(false);
        await expectFieldDisabled(mounted, 'street', true);

        outer.disabled = false;
        await expect.poll(() => root.hasAttribute('data-disabled')).toBe(false);
        expectOnEveryPart(mounted, 'data-disabled', false);
        expect(mounted.state()).toEqual({ isDisabled: false });
        await expectFieldDisabled(mounted, 'street', false);
      },
      PHASE,
    );

    scenario(
      'a disabled Fieldset disables a Fieldset in it, and its fields',
      async ({ mount }) => {
        const mounted = await mount({
          template: address({
            fields: [
              textField('street', 'Street'),
              nested(
                'fieldset',
                null,
                h(
                  'fieldset',
                  { part: 'root', 'data-set': 'billing' },
                  h('legend', { part: 'legend' }, 'Billing address'),
                  textField('billing-street', 'Billing street'),
                ),
              ),
            ],
          }),
        });
        const inner = mounted.container.querySelector<HTMLElement>(
          '[data-set="billing"]',
        )!;

        await mounted.setProps({ isDisabled: true });
        await expect.poll(() => inner.hasAttribute('data-disabled')).toBe(true);
        expect(inner.hasAttribute('disabled')).toBe(false);
        await expectFieldDisabled(mounted, 'billing-street', true);

        await mounted.setProps({ isDisabled: false });
        await expect
          .poll(() => inner.hasAttribute('data-disabled'))
          .toBe(false);
        await expectFieldDisabled(mounted, 'billing-street', false);
      },
      PHASE,
    );

    scenario(
      'following a fieldset around it renders nothing',
      async ({ mount }) => {
        const mounted = await mount({
          template: h('fieldset', null, address()),
        });
        const outer = mounted.container.querySelector('fieldset')!;
        const root = mounted.part('root');
        const renders = mounted.renderCount();

        outer.disabled = true;
        await expect.poll(() => root.hasAttribute('data-disabled')).toBe(true);
        outer.disabled = false;
        await expect.poll(() => root.hasAttribute('data-disabled')).toBe(false);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads the set as a group named by its legend and described',
      async ({ mount, spoken }) => {
        await mount({ template: address() });
        expect(await spoken()).toContain(
          'group, Shipping address, Where we send your order',
        );
      },
      PHASE,
    );

    scenario(
      'reads a disabled set as disabled',
      async ({ mount, spoken }) => {
        const mounted = await mount({
          template: address(),
          props: { isDisabled: true },
        });
        await expectFieldDisabled(mounted, 'street', true);
        // The virtual screen reader reads no inherited `disabled` on the
        // TextField's input, which browsers expose (Field spec, Expected
        // spoken output), so only the set's is checked.
        expect(await spoken()).toContain(
          'group, Shipping address, Where we send your order, disabled',
        );
      },
      PHASE,
    );
  });

  group('real screen readers', () => {
    scenario(
      'Tab into a field reads the set with its legend and description, then the field',
      async ({ mount, screenReader }) => {
        const heard = {
          voiceover: { entered: /Street edit text Shipping address group/ },
          nvda: {
            entered:
              /Shipping address, grouping, Where we send your order\. Street, edit/,
          },
        }[screenReader.name];
        const mounted = await mount({
          template: [
            h('input', { id: 'before', 'aria-label': 'Before' }),
            address(),
          ],
        });
        await screenReader.startFrom(
          mounted.container.querySelector<HTMLElement>('#before')!,
        );
        await screenReader.press('Tab');
        expect.soft(await screenReader.spoken()).toMatch(heard.entered);
      },
      { ...PHASE, needs: ['screenReader'] },
    );
  });
});
