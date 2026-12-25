/**
 * Going up the page across shadow roots, from an element that left the page:
 * a link's own `host` is a string, not a shadow root's (#632).
 */

import { afterEach, describe, expect, it } from 'vitest';

import { composedClosest, composedContains } from '../agent/marks';
import { localeOf, watchDirection } from './locale';
import { dialogsAround } from './modal-dialogs';
import { containsDeep, hostOf, parentAcross, rootsAround } from './shadow';

afterEach(() => document.body.replaceChildren());

function link(): HTMLAnchorElement {
  const element = document.createElement('a');
  element.href = 'https://example.com/';
  element.innerHTML = '<b>Icon</b>';
  return element;
}

describe('a link that left the page', () => {
  it.each(['the link', 'an element in it'])('has no host, from %s', (from) => {
    const removed = link();
    const node = from === 'the link' ? removed : removed.firstElementChild!;
    expect(removed.host).toBe('example.com');
    expect(hostOf(node)).toBe(null);
    expect(parentAcross(removed)).toBe(null);
    expect(containsDeep(document.body, node)).toBe(false);
    expect(containsDeep(removed, node)).toBe(true);
    expect(rootsAround(node)).toEqual([removed]);
  });

  it('has no language, direction, dialog or mark around it', () => {
    const removed = link();
    expect(localeOf(removed)).toBe(navigator.language);
    watchDirection(removed, () => undefined)();
    expect(dialogsAround(removed)).toEqual([]);
    expect(composedClosest(removed, 'main')).toBe(null);
    expect(composedContains(document.body, removed)).toBe(false);
  });
});

it('hostOf is the host of the shadow root around a node', () => {
  const host = document.createElement('div');
  document.body.append(host);
  const inner = link();
  host.attachShadow({ mode: 'closed' }).append(inner);
  expect(hostOf(inner.firstElementChild!)).toBe(host);
  expect(hostOf(host)).toBe(null);
  expect(containsDeep(document.body, inner)).toBe(true);
});
