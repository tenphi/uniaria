/**
 * A definition outside UniAria composing Field with public API only: the
 * custom components guide's spice level (`docs/guide/custom-components.md`, A
 * field of your own), labelled by Field and bound to a Form by its name
 * through `setValue` and Field's state.
 */

import { defineBehavior, prop } from '@uniaria/core';
import { mergeHandlers } from '@uniaria/core/dom';
import type { DomPartProps } from '@uniaria/core/dom';
import { field } from '@uniaria/core/field';
import { form, formLink } from '@uniaria/core/form';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { StrictMode } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { OwnerProvider } from './owner';
import { useBehavior } from './use-behavior';

// The guide's code, as written there.
const MAX = 5;

const spiceLevel = defineBehavior({
  name: 'spice-level',
  parts: ['root', 'label', 'chillies', 'description', 'error', 'errorText'],
  links: [formLink],
  props: {
    name: prop<string | undefined>(undefined, { type: 'string' }),
    isRequired: prop(false),
  },
  setup(ctx) {
    const { props } = ctx;
    const labelling = ctx.use(
      field,
      () => ({
        name: props.name(),
        isRequired: props.isRequired(),
        labelElementType: 'span',
      }),
      { parts: { control: 'chillies' }, links: [formLink] },
    );
    const chillies = () => {
      const value = labelling.state().value;
      return typeof value === 'number' ? value : 0;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const next = {
        ArrowUp: Math.min(chillies() + 1, MAX),
        ArrowDown: Math.max(chillies() - 1, 1),
        Home: 1,
        End: MAX,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      labelling.actions.setValue(next);
    };
    return { labelling, chillies, onKeyDown };
  },
  expose: ({ api }) => api.labelling.state(),
  connect: ({ api }) => {
    const { control, ...parts } = api.labelling.connect();
    const own = control as DomPartProps;
    const count = api.chillies();
    return {
      ...parts,
      chillies: {
        ...own,
        attrs: {
          ...own.attrs,
          role: 'spinbutton',
          tabindex: '0',
          'aria-valuemin': '1',
          'aria-valuemax': String(MAX),
          'aria-valuenow': count ? String(count) : undefined,
          'aria-valuetext': count
            ? `${count} of ${MAX} chillies`
            : 'Not chosen',
        },
        style: { '--chillies': String(count) },
        on: mergeHandlers(own.on ?? {}, { keydown: api.onKeyDown }),
      },
    };
  },
});

function SpiceLevel(props: { name?: string; isRequired?: boolean }) {
  const ui = useBehavior(spiceLevel, props);
  return (
    <div {...ui.parts.root}>
      <span {...ui.parts.label}>How spicy?</span>
      <div {...ui.parts.chillies} />
      <p {...ui.parts.error}>
        <span {...ui.parts.errorText} />
      </p>
    </div>
  );
}

let root: Root | undefined;

function render(node: ReactNode): HTMLElement {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  flushSync(() => root!.render(<StrictMode>{node}</StrictMode>));
  return container;
}

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
});

const q = (container: HTMLElement, selector: string) =>
  container.querySelector<HTMLElement>(selector)!;

describe('a definition composing Field', () => {
  it('outside a form: labelled, and the keys set the value', async () => {
    const container = render(<SpiceLevel />);
    const chillies = q(container, '[data-element="Chillies"]');
    const label = q(container, '[data-element="Label"]');
    expect(chillies.getAttribute('aria-labelledby')).toBe(label.id);
    expect(label.hasAttribute('for')).toBe(false);
    expect(chillies.getAttribute('aria-valuetext')).toBe('Not chosen');
    chillies.focus();
    await keyboard.press('ArrowUp');
    await keyboard.press('ArrowUp');
    await expect.poll(() => chillies.getAttribute('aria-valuenow')).toBe('2');
    await keyboard.press('End');
    await expect.poll(() => chillies.getAttribute('aria-valuenow')).toBe('5');
    expect(chillies.style.getPropertyValue('--chillies')).toBe('5');
  });

  it('in a form: required, bound by name, submitted', async () => {
    const submitted: unknown[] = [];
    function Survey() {
      const survey = useBehavior(form, {
        handleSubmit: (values) => {
          submitted.push(values);
        },
      });
      return (
        <OwnerProvider owner={survey}>
          <form {...survey.parts.root} noValidate>
            <SpiceLevel name="spice" isRequired />
            <button type="submit">Send</button>
          </form>
        </OwnerProvider>
      );
    }
    const container = render(<Survey />);
    const chillies = q(container, '[data-element="Chillies"]');
    const error = q(container, '[data-element="Error"]');
    expect(chillies.getAttribute('aria-required')).toBe('true');
    expect(error.hidden).toBe(true);
    await pointer.click(q(container, 'button'));
    await expect.poll(() => error.hidden).toBe(false);
    expect(chillies.getAttribute('aria-invalid')).toBe('true');
    expect(q(container, '[data-element="ErrorText"]').textContent).not.toBe('');
    expect(submitted).toEqual([]);
    chillies.focus();
    await keyboard.press('ArrowUp');
    await keyboard.press('ArrowUp');
    await keyboard.press('ArrowUp');
    await expect.poll(() => chillies.getAttribute('aria-valuenow')).toBe('3');
    await pointer.click(q(container, 'button'));
    await expect.poll(() => submitted).toEqual([{ spice: 3 }]);
    expect(error.hidden).toBe(true);
  });
});
