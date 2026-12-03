/**
 * The benchmark page: the UniAria screen at any `?screen=`, with the agent
 * bridge on `window.__agent` and its tools on `window.__agentTools` when the
 * URL has `?agent`, as UI SDK's harness expects.
 */

import { agentTools, createAgent } from '@uniaria/core/agent';

import { mount } from './screen';

const params = new URLSearchParams(location.search);
if (params.has('agent')) {
  Object.assign(window, { __agent: createAgent(), __agentTools: agentTools });
}

const label = params.get('label');
if (label) {
  const banner = document.createElement('div');
  banner.className = 'banner';
  // Hidden from the accessibility tree, so no agent reads which run it is in.
  banner.setAttribute('aria-hidden', 'true');
  banner.textContent = label;
  document.body.prepend(banner);
}

mount(document.getElementById('root')!);
document.body.dataset.mounted = '';
