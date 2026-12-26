/**
 * A CheckboxGroup whose checkboxes are all checked in their markup (#633):
 * the group takes them one by one, and tells who reads it once.
 */

import { renderToString } from 'react-dom/server';
import { createRoot, hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { StrictMode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import { useCheckbox } from './checkbox';
import { useCheckboxGroup, useCheckboxGroupState } from './checkbox-group';
import { OwnerProvider } from './owner';

const KEYS = Array.from({ length: 40 }, (_, index) => String(index));
let root: Root | undefined;
let renders = 0;

afterEach(() => {
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function Item({ value }: { readonly value: string }) {
  const { parts } = useCheckbox({ value });
  return <input {...parts.input} aria-label={value} defaultChecked />;
}

function Page() {
  const group = useCheckboxGroup();
  const value = useCheckboxGroupState(group, (state) => state.value);
  renders++;
  return (
    <OwnerProvider owner={group}>
      <div {...group.parts.root} aria-label="All">
        {KEYS.map((key) => (
          <Item key={key} value={key} />
        ))}
        <output>{value.length}</output>
      </div>
    </OwnerProvider>
  );
}

it.each([
  ['rendered', false],
  ['rendered in Strict Mode', true],
  ['hydrated', false],
] as const)(
  '%s, a reader has all of them after one more render',
  async (how, isStrict) => {
    const error = vi.spyOn(console, 'error');
    const app = isStrict ? (
      <StrictMode>
        <Page />
      </StrictMode>
    ) : (
      <Page />
    );
    const container = document.createElement('div');
    document.body.append(container);
    if (how === 'hydrated') {
      container.innerHTML = renderToString(app);
      expect(container.querySelectorAll('input[checked]')).toHaveLength(
        KEYS.length,
      );
    }
    renders = 0;
    if (how === 'hydrated') root = hydrateRoot(container, app);
    else {
      root = createRoot(container);
      root.render(app);
    }
    await expect
      .poll(() => container.querySelector('output')?.textContent)
      .toBe(String(KEYS.length));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(renders).toBeLessThanOrEqual(isStrict ? 6 : 3);
    expect(container.querySelectorAll('input:checked')).toHaveLength(
      KEYS.length,
    );
    expect(error).not.toHaveBeenCalled();
  },
);
