import type { Instance } from '@uniaria/core';
import { checkbox } from '@uniaria/core/checkbox';
import { checkboxGroup } from '@uniaria/core/checkbox-group';
import { radio } from '@uniaria/core/radio';
import { radioGroup } from '@uniaria/core/radio-group';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';

import { OwnerProvider } from './owner';
import { useBehavior } from './use-behavior';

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

function Option(props: {
  readonly value: string;
  readonly owner?: Instance<typeof checkboxGroup>;
}) {
  const ui = useBehavior(checkbox, {
    value: props.value,
    owner: props.owner,
    labelElementType: 'span',
  });
  return (
    <label {...ui.parts.root}>
      <input {...ui.parts.input} />
      <span {...ui.parts.label}>{props.value}</span>
    </label>
  );
}

function Group(props: {
  readonly defaultValue: readonly string[];
  readonly hasProvider?: boolean;
  readonly onValueChange?: (value: readonly string[]) => void;
  readonly children: ReactNode;
}) {
  const ui = useBehavior(checkboxGroup, {
    defaultValue: props.defaultValue,
    onValueChange: props.onValueChange,
  });
  return (
    <div {...ui.parts.root}>
      <span {...ui.parts.label}>Notify</span>
      {props.hasProvider === false ? (
        props.children
      ) : (
        <OwnerProvider owner={ui}>{props.children}</OwnerProvider>
      )}
    </div>
  );
}

const inputs = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('input'));

describe('owners in React', () => {
  it('links through OwnerProvider from the first render, server HTML included', () => {
    const tree = (
      <Group defaultValue={['sms']}>
        <Option value="email" />
        <Option value="sms" />
      </Group>
    );
    const html = renderToString(tree);
    expect(html.match(/checked=""/g)).toHaveLength(1);
    expect(html).toMatch(/<input[^>]*checked=""[^>]*value="sms"/);

    const container = render(tree);
    expect(inputs(container).map((input) => input.checked)).toEqual([
      false,
      true,
    ]);
    expect(container.querySelector('[role="group"]')).not.toBeNull();
  });

  it('changes the group value from a checkbox, without re-rendering for it', async () => {
    const seen: (readonly string[])[] = [];
    const container = render(
      <Group defaultValue={['sms']} onValueChange={(value) => seen.push(value)}>
        <Option value="email" />
        <Option value="sms" />
      </Group>,
    );
    const [email, sms] = inputs(container);
    await pointer.click(email!);
    await pointer.click(sms!);
    expect(seen).toEqual([['sms', 'email'], ['email']]);
    expect(inputs(container).map((input) => input.checked)).toEqual([
      true,
      false,
    ]);
  });

  it('links through the owner prop without a provider', () => {
    let group: Instance<typeof checkboxGroup> | undefined;
    function Apart() {
      const ui = useBehavior(checkboxGroup, { defaultValue: ['email'] });
      group = ui.instance;
      return <div {...ui.parts.root} />;
    }
    render(<Apart />);
    const container = render(<Option value="email" owner={group} />);
    expect(inputs(container)[0]!.checked).toBe(true);
  });

  it('links through the DOM when there is no provider', () => {
    const container = render(
      <Group defaultValue={['sms']} hasProvider={false}>
        <Option value="email" />
        <Option value="sms" />
      </Group>,
    );
    expect(inputs(container).map((input) => input.checked)).toEqual([
      false,
      true,
    ]);
  });

  it('links through the DOM to a root rendered after mount', async () => {
    let show: (isShown: boolean) => void = () => undefined;
    function LateGroup(props: { readonly children: ReactNode }) {
      const [isShown, setShown] = useState(false);
      show = setShown;
      const ui = useBehavior(checkboxGroup, { defaultValue: ['sms'] });
      return isShown ? (
        <div {...ui.parts.root}>
          <span {...ui.parts.label}>Notify</span>
          {props.children}
        </div>
      ) : (
        <p>Loading</p>
      );
    }
    const container = render(
      <LateGroup>
        <Option value="email" />
        <Option value="sms" />
      </LateGroup>,
    );
    flushSync(() => show(true));
    await expect
      .poll(() => inputs(container).map((input) => input.checked))
      .toEqual([false, true]);
  });
});

function Radio(props: {
  readonly value: string;
  readonly owner?: Instance<typeof radioGroup>;
}) {
  const ui = useBehavior(radio, {
    value: props.value,
    owner: props.owner,
    labelElementType: 'span',
  });
  return (
    <label {...ui.parts.root}>
      <input {...ui.parts.input} />
      <span {...ui.parts.label}>{props.value}</span>
    </label>
  );
}

describe('radios outside their group’s root', () => {
  it('take the arrow keys once each, portalled or linked by the owner prop', async () => {
    const elsewhere = document.createElement('div');
    let group: Instance<typeof radioGroup> | undefined;
    function Plan() {
      const ui = useBehavior(radioGroup, { defaultValue: 'free' });
      group = ui.instance;
      return (
        <div {...ui.parts.root}>
          <OwnerProvider owner={ui}>
            <Radio value="free" />
            {/* React bubbles its keys to the root too. */}
            {createPortal(<Radio value="pro" />, elsewhere)}
          </OwnerProvider>
        </div>
      );
    }
    render(<Plan />);
    document.body.append(elsewhere);
    const container = render(<Radio value="team" owner={group} />);
    const free = document.querySelector<HTMLInputElement>('[value="free"]')!;
    const pro = elsewhere.querySelector('input')!;
    const team = inputs(container)[0]!;

    free.focus();
    await keyboard.press('ArrowDown');
    expect(document.activeElement).toBe(pro);
    await keyboard.press('ArrowDown');
    expect(document.activeElement).toBe(team);
    await keyboard.press('ArrowDown');
    expect(document.activeElement).toBe(free);
    await keyboard.press('ArrowUp');
    expect(document.activeElement).toBe(team);
    expect(group!.getState().value).toBe('team');
  });
});
