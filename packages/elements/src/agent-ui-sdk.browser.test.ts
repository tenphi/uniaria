/**
 * The agent bridge against UI SDK's own, at the version it pins (agent
 * bridge spec, Testing): one settings page built with `@ui-sdk/web`'s
 * elements and with UniAria's, read and operated by each library's
 * `createAgent`, gives the same snapshot and the same `act` results, field
 * by field. Each library keeps its own page registry, so both pages share
 * the document and each agent sees only its own.
 *
 * Refs are counters each library numbers its own way, so entries are
 * matched by label and refs left out. Two differences are on purpose: a
 * UniAria Select lists its items without opening, since its items are
 * data, and has no search query, which UI SDK's select offers.
 */

import '@ui-sdk/web/button';
import '@ui-sdk/web/checkbox';
import '@ui-sdk/web/field';
import '@ui-sdk/web/input';
import '@ui-sdk/web/radio';
import '@ui-sdk/web/select';
import '@ui-sdk/web/switch';

import './button';
import './checkbox';
import './radio';
import './radio-group';
import './select';
import './switch';
import './text-field';

import { createAgent as createUiSdkAgent } from '@ui-sdk/core/agent';
import { createAgent } from '@uniaria/core/agent';
import type { AgentComponent, AgentStep } from '@uniaria/core/agent';
import { afterAll, beforeAll, expect, it } from 'vitest';

// UI SDK's agent hears components as they're made, so it comes first.
const uiSdk = createUiSdkAgent();

const UI_SDK_PAGE = `
  <ui-field name="name">
    <ui-field-label>Display name</ui-field-label>
    <ui-input><input value="Initech" /></ui-input>
  </ui-field>
  <label>Auto renew <ui-switch default-checked><ui-switch-thumb></ui-switch-thumb></ui-switch></label>
  <ui-select placeholder="Pick a region">
    <ui-select-label>Region</ui-select-label>
    <ui-select-trigger><button><ui-select-value></ui-select-value></button></ui-select-trigger>
    <ui-select-content>
      <ui-select-item value="fra">Frankfurt</ui-select-item>
      <ui-select-item value="iad">Virginia</ui-select-item>
    </ui-select-content>
  </ui-select>
  <label><ui-checkbox><ui-checkbox-indicator></ui-checkbox-indicator></ui-checkbox> Weekly digest</label>
  <ui-field>
    <ui-field-label>Visibility</ui-field-label>
    <ui-radio-group default-value="private">
      <label><ui-radio value="private"><ui-radio-indicator></ui-radio-indicator></ui-radio> Private</label>
      <label><ui-radio value="public"><ui-radio-indicator></ui-radio-indicator></ui-radio> Public</label>
    </ui-radio-group>
  </ui-field>
  <ui-button><button>Save</button></ui-button>`;

const UNIARIA_PAGE = `
  <uni-text-field>
    <div data-uni="text-field">
      <label data-element="Label">Display name</label>
      <input data-element="Input" value="Initech" />
    </div>
  </uni-text-field>
  <uni-switch default-selected>
    <label data-uni="switch">
      <input data-element="Input" type="checkbox" />
      <span data-element="Label">Auto renew</span>
    </label>
  </uni-switch>
  <uni-select placeholder="Pick a region">
    <div data-uni="select">
      <span data-element="Label">Region</span>
      <button data-element="Trigger"><span data-element="Value"></span></button>
      <div data-element="Popover">
        <div data-element="List">
          <div data-element="Option" data-key="fra">Frankfurt</div>
          <div data-element="Option" data-key="iad">Virginia</div>
        </div>
      </div>
    </div>
  </uni-select>
  <uni-checkbox>
    <label data-uni="checkbox">
      <input data-element="Input" type="checkbox" />
      <span data-element="Label">Weekly digest</span>
    </label>
  </uni-checkbox>
  <uni-radio-group>
    <div data-uni="radio-group">
      <span data-element="Label">Visibility</span>
      <uni-radio value="private">
        <label data-uni="radio">
          <input data-element="Input" type="radio" checked />
          <span data-element="Label">Private</span>
        </label>
      </uni-radio>
      <uni-radio value="public">
        <label data-uni="radio">
          <input data-element="Input" type="radio" />
          <span data-element="Label">Public</span>
        </label>
      </uni-radio>
    </div>
  </uni-radio-group>
  <uni-button><button data-uni="button">Save</button></uni-button>`;

type Entry = Record<string, unknown>;

/** A snapshot by label, without refs and the differences on purpose. */
function byLabel(entries: readonly Entry[], side: 'ui-sdk' | 'uniaria') {
  const out: Record<string, Entry> = {};
  for (const entry of entries) {
    const { ref: _ref, ...rest } = entry;
    if (rest.component === 'select') {
      if (side === 'uniaria') delete rest.items;
      else {
        delete rest.query;
        rest.actions = (rest.actions as string[]).filter(
          (action) => action !== 'setQuery',
        );
      }
    }
    out[String(rest.label)] = rest;
  }
  return out;
}

interface ActResult {
  readonly ok: boolean;
  readonly error?: { readonly step: number; readonly message: string };
  readonly steps: readonly {
    readonly step: number;
    readonly changes?: unknown;
  }[];
  readonly values: Readonly<Record<string, unknown>>;
  readonly appeared: readonly unknown[];
}

/** An `act` result without refs: in step results, value keys and messages. */
function withoutRefs(result: ActResult) {
  return {
    ok: result.ok,
    error: result.error && {
      step: result.error.step,
      message: result.error.message.replace(/\bc\d+\b/g, 'ref'),
    },
    steps: result.steps.map(({ step, changes }) => ({ step, changes })),
    values: Object.fromEntries(
      Object.entries(result.values).map(([key, value]) => [
        key.replace(/^c\d+ /, ''),
        value,
      ]),
    ),
    appeared: result.appeared,
  };
}

let pages: HTMLElement[] = [];
beforeAll(async () => {
  pages = [UI_SDK_PAGE, UNIARIA_PAGE].map((html) => {
    const page = document.createElement('div');
    page.innerHTML = html;
    document.body.append(page);
    return page;
  });
  // Elements read their markup as they connect, and radios their group.
  for (let frame = 0; frame < 2; frame++) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
});
afterAll(() => {
  for (const page of pages) page.remove();
});

it(`snapshots the page as @ui-sdk/core does`, () => {
  const uniaria = createAgent();
  expect(byLabel(uniaria.snapshot() as AgentComponent[], 'uniaria')).toEqual(
    byLabel(uiSdk.snapshot() as Entry[], 'ui-sdk'),
  );
});

it('acts on it, and reports what changed, as @ui-sdk/core does', async () => {
  const uniaria = createAgent();
  const steps: AgentStep[] = [
    { ref: 'Display name', action: 'setValue', args: ['Acme'] },
    { ref: 'Auto renew', action: 'setChecked', args: [false] },
    { ref: 'Region', action: 'setValue', args: ['Frankfurt'] },
    { ref: 'Visibility', action: 'setValue', args: ['Public'] },
    { ref: 'Weekly digest', action: 'setChecked', args: [true] },
  ];
  const ours = withoutRefs((await uniaria.act({ steps })) as ActResult);
  expect(ours.ok).toBe(true);
  expect(ours).toEqual(withoutRefs((await uiSdk.act({ steps })) as ActResult));
});

it('fails a step as @ui-sdk/core does, with the same message', async () => {
  const uniaria = createAgent();
  for (const step of [
    { ref: 'Nothing here', action: 'press' },
    { ref: 'Region', action: 'setValue', args: ['Mars'] },
  ] satisfies AgentStep[]) {
    const ours = withoutRefs(
      (await uniaria.act({ steps: [step] })) as ActResult,
    );
    expect(ours.ok).toBe(false);
    expect(ours).toEqual(
      withoutRefs((await uiSdk.act({ steps: [step] })) as ActResult),
    );
  }
});
