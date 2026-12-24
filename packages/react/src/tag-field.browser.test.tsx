/**
 * TagField in React, its tags rendered from its state as its docs page
 * does (TagField spec, Public state): the component selects `tags` with
 * `useTagFieldState`, so it renders again when a tag comes or goes, and
 * never as the user types, moves between the tags or gets a refusal. The
 * conformance suite renders its tags from the template; these render them
 * from the state.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { useTagField, useTagFieldState } from './tag-field';

let renders = 0;

interface RecipientsProps {
  readonly value?: readonly string[];
  readonly defaultValue?: readonly string[];
  readonly onValueChange?: (value: readonly string[]) => void;
}

function Recipients(props: RecipientsProps) {
  const field = useTagField(props);
  const tags = useTagFieldState(field, (state) => state.tags);
  renders++;
  return (
    <div {...field.parts.root}>
      <label {...field.parts.label}>Recipients</label>
      <div {...field.parts.wrapper}>
        <input {...field.parts.input} />
      </div>
      <div {...field.parts.tagList}>
        {tags.map((tag) => (
          <div key={tag.key} {...field.getItemProps('tag', tag.key)}>
            <div {...field.getItemProps('tagCell', tag.key)}>
              <span {...field.getItemProps('tagLabel', tag.key)}>
                {tag.textValue}
              </span>
              <button {...field.getItemProps('tagRemove', tag.key)}>×</button>
            </div>
          </div>
        ))}
      </div>
      <p {...field.parts.error}>
        <span {...field.parts.errorText} />
      </p>
    </div>
  );
}

/** With suggestions, a clear button and an empty create option. */
function Labels(props: { readonly isOpenAtStart?: boolean }) {
  const field = useTagField({
    hasSuggestions: true,
    allowsCustomValue: true,
    items: [{ key: 'bug', textValue: 'Bug' }],
    ...(props.isOpenAtStart
      ? { defaultOpen: true, defaultInputValue: 'Docs' }
      : {}),
  });
  renders++;
  return (
    <div {...field.parts.root}>
      <label {...field.parts.label}>Labels</label>
      <div {...field.parts.wrapper}>
        <input {...field.parts.input} />
        <button {...field.parts.clear}>×</button>
      </div>
      <div {...field.parts.tagList} />
      <div {...field.parts.popover}>
        <div {...field.parts.list}>
          <div {...field.getItemProps('option', 'bug')}>Bug</div>
          <div {...field.parts.create} />
        </div>
      </div>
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

const input = (container: HTMLElement) =>
  container.querySelector<HTMLInputElement>('[data-element="Input"]')!;

/** The tag showing `text`. React renders no `data-key`: the key is React's. */
const tag = (container: HTMLElement, text: string) =>
  [...container.querySelectorAll<HTMLElement>('[data-element="Tag"]')].find(
    (row) =>
      row.querySelector('[data-element="TagLabel"]')?.textContent === text,
  )!;

/** The texts of the tags rendered now, in order. */
const tagTexts = (container: HTMLElement) =>
  [...container.querySelectorAll('[data-element="TagLabel"]')].map(
    (label) => label.textContent,
  );

async function type(text: string): Promise<void> {
  for (const character of text) await keyboard.press(character);
}

describe('TagField in React', () => {
  it('renders a tag once it is added, and nothing while typing', async () => {
    const changes: (readonly string[])[] = [];
    const container = render(
      <Recipients
        defaultValue={['Ana']}
        onValueChange={(value) => changes.push(value)}
      />,
    );
    expect(tagTexts(container)).toEqual(['Ana']);
    renders = 0;
    input(container).focus();
    await type('Bo');
    await expect.poll(() => input(container).value).toBe('Bo');
    expect(renders).toBe(0);

    await keyboard.press('Enter');
    await expect.poll(() => tagTexts(container)).toEqual(['Ana', 'Bo']);
    expect(changes).toEqual([['Ana', 'Bo']]);
    expect(input(container).value).toBe('');
    expect(renders).toBeGreaterThan(0);
    // UniAria wrote the new tag's props as React rendered it.
    expect(tag(container, 'Bo').getAttribute('role')).toBe('row');
    expect(
      container
        .querySelector('[data-element="TagList"]')!
        .hasAttribute('hidden'),
    ).toBe(false);
  });

  it('moves between the tags and shows a refusal without rendering', async () => {
    const container = render(<Recipients defaultValue={['Ana', 'Bo']} />);
    renders = 0;
    input(container).focus();
    await keyboard.press('Backspace');
    await expect.poll(() => document.activeElement).toBe(tag(container, 'Bo'));
    await keyboard.press('ArrowLeft');
    await expect.poll(() => document.activeElement).toBe(tag(container, 'Ana'));
    expect(tag(container, 'Ana').hasAttribute('data-focus-visible')).toBe(true);
    await keyboard.press('Escape');
    await expect.poll(() => document.activeElement).toBe(input(container));

    // A duplicate is refused: the binder writes the error, React renders
    // nothing.
    await type('Ana');
    await keyboard.press('Enter');
    const error = container.querySelector('[data-element="Error"]')!;
    await expect.poll(() => error.hasAttribute('hidden')).toBe(false);
    expect(error.textContent).toBe('"Ana" is already added');
    expect(input(container).getAttribute('aria-invalid')).toBe('true');
    expect(tagTexts(container)).toEqual(['Ana', 'Bo']);
    expect(renders).toBe(0);
  });

  it('removes tags with Delete and the remove button, then focuses the input', async () => {
    const changes: (readonly string[])[] = [];
    const container = render(
      <Recipients
        defaultValue={['Ana', 'Bo', 'Cara']}
        onValueChange={(value) => changes.push(value)}
      />,
    );
    await pointer.click(
      tag(container, 'Ana').querySelector<HTMLElement>(
        '[data-element="TagRemove"]',
      )!,
    );
    await expect.poll(() => tagTexts(container)).toEqual(['Bo', 'Cara']);

    input(container).focus();
    await keyboard.press('Backspace');
    await expect
      .poll(() => document.activeElement)
      .toBe(tag(container, 'Cara'));
    await keyboard.press('Delete');
    await expect.poll(() => tagTexts(container)).toEqual(['Bo']);
    // No next tag: the previous one takes focus.
    await expect.poll(() => document.activeElement).toBe(tag(container, 'Bo'));
    await keyboard.press('Delete');
    await expect.poll(() => tagTexts(container)).toEqual([]);
    // No tag left: focus falls back to the input.
    await expect.poll(() => document.activeElement).toBe(input(container));
    expect(
      container
        .querySelector('[data-element="TagList"]')!
        .hasAttribute('hidden'),
    ).toBe(true);
    expect(changes).toEqual([['Bo', 'Cara'], ['Bo'], []]);
  });

  it('takes the text out once a controlled value comes back', async () => {
    function Controlled() {
      const [value, setValue] = useState<readonly string[]>([]);
      return <Recipients value={value} onValueChange={setValue} />;
    }
    const container = render(<Controlled />);
    input(container).focus();
    await type('Ana,Bo');
    await expect.poll(() => tagTexts(container)).toEqual(['Ana']);
    expect(input(container).value).toBe('Bo');
    await keyboard.press('Enter');
    await expect.poll(() => tagTexts(container)).toEqual(['Ana', 'Bo']);
    expect(input(container).value).toBe('');
  });

  it('the clear button and the create option follow the text without rendering', async () => {
    const container = render(<Labels />);
    const part = (name: string) =>
      container.querySelector<HTMLElement>(`[data-element="${name}"]`)!;
    const before = renders;
    input(container).focus();
    await type('Docs');
    await expect
      .poll(() => part('Create').getAttribute('aria-label'))
      .toBe('Add "Docs"');
    expect(part('Clear').hidden).toBe(false);
    await keyboard.press('ArrowDown');
    await keyboard.press('Enter');
    await expect.poll(() => part('Create').hidden).toBe(true);
    await pointer.click(part('Clear'));
    await expect.poll(() => part('Clear').hidden).toBe(true);
    expect(renders).toBe(before);
  });

  it('a list open from the start counts the create option without announcing it', async () => {
    const container = render(<Labels isOpenAtStart />);
    await expect
      .poll(() => container.querySelector(':popover-open'))
      .not.toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 200));
    const announcer = document.querySelector('[data-uni-live-announcer]');
    expect(announcer?.textContent ?? '').toBe('');
  });
});
