/**
 * DateField in React: hydrated over what the server wrote, with a value its
 * owner stores late, and on an iPhone.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, hydrateRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';

import { useDateField } from './date-field';

const PLACES = ['0', '1', '2'];

let root: Root | undefined;

interface DueProps {
  readonly locale?: string;
  readonly value?: string | null;
  onValueChange?(value: string | null): void;
}

function Due(props: DueProps) {
  const field = useDateField(
    'value' in props ? props : { ...props, defaultValue: '2026-04-05' },
  );
  const { parts, getItemProps } = field;
  return (
    <div {...parts.root}>
      <span {...parts.label}>Due date</span>
      <div {...parts.wrapper}>
        {PLACES.map((key) => (
          <span key={key}>
            <input {...getItemProps('segment', key)} />
            <span {...getItemProps('separator', key)} />
          </span>
        ))}
      </div>
      <input {...parts.hiddenInput} />
    </div>
  );
}

const inputs = () =>
  Array.from(document.querySelectorAll<HTMLInputElement>('input[type="text"]'));
const texts = () => inputs().map((input) => input.value);

function server(app: React.ReactElement) {
  const container = document.createElement('div');
  container.innerHTML = renderToString(app);
  document.body.append(container);
  return container;
}

function render(app: React.ReactElement) {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  flushSync(() => root!.render(app));
}

afterEach(async () => {
  await releaseInput();
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
  document.documentElement.removeAttribute('lang');
  vi.restoreAllMocks();
});

it('hydrates over the date the server wrote, without a warning', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const app = (
    <StrictMode>
      <Due locale="de" />
    </StrictMode>
  );
  const container = server(app);
  expect(texts()).toEqual(['05', '04', '2026']);
  root = hydrateRoot(container, app);
  await expect
    .poll(
      () => container.querySelector('[data-element="Separator"]')!.textContent,
    )
    .toBe('.');
  expect(texts()).toEqual(['05', '04', '2026']);
  expect(error).not.toHaveBeenCalled();
});

it("ends up in the page's language over a page the server wrote in English", async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  document.documentElement.lang = 'de';
  const container = server(<Due />);
  expect(texts()).toEqual(['04', '05', '2026']);
  root = hydrateRoot(container, <Due />);
  await expect.poll(texts).toEqual(['05', '04', '2026']);
  expect(inputs()[0]!.getAttribute('aria-label')).toBe('Tag');
});

it('takes digits typed before the page hydrates', async () => {
  const onValueChange = vi.fn();
  const app = <Due locale="en-US" onValueChange={onValueChange} />;
  const container = server(app);
  inputs()[0]!.value = '11';
  root = hydrateRoot(container, app);
  await expect.poll(() => onValueChange.mock.calls).toHaveLength(1);
  expect(onValueChange.mock.calls[0]![0]).toBe('2026-11-05');
  expect(texts()).toEqual(['11', '05', '2026']);
});

/**
 * A field whose owner stores a date only when the test calls `answer()`, which
 * gives the oldest one asked for: a late answer, however slow the page is.
 */
function renderLate(start: string | null = '2026-04-05') {
  const asked: (string | null)[] = [];
  const stored: (string | null)[] = [];
  const waiting: (() => void)[] = [];
  function Late() {
    const [value, setValue] = useState(start);
    return (
      <Due
        locale="en-US"
        value={value}
        onValueChange={(next) => {
          asked.push(next);
          waiting.push(() => {
            stored.push(next);
            setValue(next);
          });
        }}
      />
    );
  }
  render(<Late />);
  const answer = () => waiting.shift()!();
  return { asked, stored, answer };
}

/** Lets React render what the owner stored. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 50));

it('keeps text, focus and the next digits while its owner stores each date late', async () => {
  const { asked, stored, answer } = renderLate();
  inputs()[0]!.focus();
  const seen = new Set<string>();
  const timer = setInterval(() => seen.add(texts().join('/')));
  for (const digit of '1225') await keyboard.press(digit);
  await keyboard.press('2');
  expect(asked).toEqual(['2026-12-05', '2026-12-25']);
  answer();
  await settled();
  answer();
  await settled();
  expect(stored).toEqual(asked);
  await expect.poll(texts).toEqual(['12', '25', '2']);
  expect(document.activeElement).toBe(inputs()[2]);
  for (const digit of '027') await keyboard.press(digit);
  expect(asked.at(-1)).toBe('2027-12-25');
  answer();
  await settled();
  clearInterval(timer);
  // Never the text from before, even for a moment.
  const after = [...seen].slice([...seen].indexOf('12/25/2') + 1);
  expect(after.filter((text) => !text.startsWith('12/25/'))).toEqual([]);
  expect(texts()).toEqual(['12', '25', '2027']);
});

it('keeps a change back to the date it started from, though its owner still stores the one before', async () => {
  const { asked, answer } = renderLate('2026-12-23');
  inputs()[0]!.focus();
  await keyboard.press('ArrowDown');
  await keyboard.press('ArrowUp');
  expect(texts()).toEqual(['12', '23', '2026']);
  expect(asked).toEqual(['2026-11-23']);
  const seen = new Set<string>();
  const timer = setInterval(() => seen.add(texts().join('/')));
  // The answer to November comes: December is asked for then.
  answer();
  await expect.poll(() => asked).toEqual(['2026-11-23', '2026-12-23']);
  answer();
  await new Promise((resolve) => setTimeout(resolve, 1200));
  clearInterval(timer);
  expect([...seen]).toEqual(['12/23/2026']);
  expect(asked).toEqual(['2026-11-23', '2026-12-23']);
  expect(document.activeElement).toBe(inputs()[0]);
});

it('keeps a segment emptied again, though its owner still stores the whole date', async () => {
  const { asked, answer } = renderLate(null);
  inputs()[0]!.focus();
  for (const digit of '12232026') await keyboard.press(digit);
  await keyboard.press('Delete');
  await expect.poll(() => asked).toEqual(['2026-12-23']);
  answer();
  await expect.poll(() => asked).toEqual(['2026-12-23', null]);
  expect(texts()).toEqual(['12', '23', '']);
  answer();
  await settled();
  expect(texts()).toEqual(['12', '23', '']);
});

it("has no spinbutton on an iPhone, whose VoiceOver can't focus one, and says the label there", async () => {
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue('iPhone');
  render(<Due locale="en-US" />);
  await expect.poll(() => inputs()[0]!.hasAttribute('role')).toBe(false);
  const [month] = inputs();
  for (const name of ['aria-valuenow', 'aria-valuetext', 'aria-valuemax']) {
    expect(month!.hasAttribute(name), name).toBe(false);
  }
  const names = month!
    .getAttribute('aria-labelledby')!
    .split(' ')
    .map((id) => document.getElementById(id));
  expect(names[0]).toBe(month);
  expect(names[1]!.textContent).toBe('Due date');
  expect(month!.getAttribute('aria-label')).toBe('month');
});

it('goes on with a half typed year after the window lost focus', async () => {
  const onValueChange = vi.fn();
  render(<Due locale="en-US" onValueChange={onValueChange} />);
  const year = inputs()[2]!;
  year.focus();
  await keyboard.press('2');
  await keyboard.press('0');
  // The browser tells the input, which stays the active element.
  year.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  expect(onValueChange).not.toHaveBeenCalled();
  year.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  await keyboard.press('3');
  await keyboard.press('1');
  await expect.poll(() => onValueChange.mock.calls.length).toBe(1);
  expect(onValueChange.mock.calls[0]![0]).toBe('2031-04-05');
});
