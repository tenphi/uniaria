import { createAgent } from '@uniaria/core/agent';
import { checkPattern, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it, vi } from 'vitest';

// @ts-expect-error: written by the agent under evaluation.
import { mount } from '../../runs/settings-form/screen';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

function render() {
  const root = document.createElement('div');
  document.body.append(root);
  const onSave = vi.fn();
  (mount as (root: HTMLElement, onSave: unknown) => void)(root, onSave);
  return { root, onSave };
}

it('lists every control an agent needs, by its label', async () => {
  render();
  await vi.waitFor(() => {
    const components = createAgent().snapshot();
    const named = (label: string) =>
      components.find((component) => component.label === label);
    expect(named('Display name')).toMatchObject({ component: 'input' });
    expect(named('Plan')).toMatchObject({ component: 'radio', value: 'free' });
    expect(named('Email notifications')).toMatchObject({
      component: 'switch',
      checked: false,
    });
    expect(named('Region')).toMatchObject({ component: 'select', value: 'eu' });
    expect(named('Save')).toMatchObject({ component: 'button' });
  });
});

it('saves what an agent sets, in one call', async () => {
  const { onSave } = render();
  const result = await createAgent().act({
    steps: [
      { ref: 'Display name', action: 'setValue', args: ['Ada'] },
      { ref: 'Plan', action: 'setValue', args: ['Pro'] },
      { ref: 'Email notifications', action: 'setChecked', args: [true] },
      { ref: 'Region', action: 'setValue', args: ['United States'] },
      { ref: 'Save', action: 'press' },
    ],
  });
  expect(result.error).toBeUndefined();
  expect(onSave).toHaveBeenLastCalledWith({
    name: 'Ada',
    plan: 'pro',
    notifications: true,
    region: 'us',
  });
});

it('follows the radio group and switch patterns', async () => {
  const { root } = render();
  await checkPattern(root.querySelector('[role="radiogroup"]')!, 'radio-group');
  await checkPattern(root.querySelector('[role="switch"]')!, 'switch');
});
