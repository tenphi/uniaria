import { afterEach, describe, expect, it } from 'vitest';

import { bindDragPreview } from './drag-preview';
import type { DragPreview } from './drag-preview';
import { UNI_HOST } from './parts';

const previews: DragPreview[] = [];
afterEach(() => {
  for (const preview of previews.splice(0)) preview.remove();
  document.body.replaceChildren();
});

function item(html: string, style = '') {
  const element = document.createElement('div');
  element.setAttribute(
    'style',
    `position: absolute; left: 30px; top: 40px; width: 100px; height: 30px; padding: 4px; color: rgb(10, 20, 30); ${style}`,
  );
  element.innerHTML = html;
  document.body.append(element);
  return element;
}

function bind(element: HTMLElement, from = { x: 50, y: 50 }) {
  const preview = bindDragPreview(element, from);
  previews.push(preview);
  return preview;
}

describe('bindDragPreview', () => {
  it('shows a copy at the element, above the page, and moves it with the pointer', () => {
    const element = item('<span>Milk</span>');
    element.id = 'milk';
    element.tabIndex = 0;
    const preview = bind(element);
    const copy = preview.element;
    expect(copy).not.toBe(element);
    expect(copy.isConnected).toBe(true);
    expect(copy.textContent).toBe('Milk');
    expect(copy.hasAttribute('data-drag-preview')).toBe(true);
    expect(copy.getAttribute('aria-hidden')).toBe('true');
    expect(copy.inert).toBe(true);
    expect(copy.hasAttribute('id')).toBe(false);
    expect(copy.hasAttribute('tabindex')).toBe(false);
    expect(copy.style.pointerEvents).toBe('none');
    expect(copy.matches(':popover-open')).toBe(true);
    const box = copy.getBoundingClientRect();
    const at = element.getBoundingClientRect();
    expect([box.left, box.top, box.width, box.height]).toEqual([
      at.left,
      at.top,
      at.width,
      at.height,
    ]);
    // It keeps the look it would lose away from its ancestors.
    expect(getComputedStyle(copy).color).toBe('rgb(10, 20, 30)');
    expect(getComputedStyle(copy).paddingLeft).toBe('4px');
    preview.move(70, 45);
    const moved = copy.getBoundingClientRect();
    expect(moved.left - box.left).toBe(20);
    expect(moved.top - box.top).toBe(-5);
    // Hit testing passes through it to what's under it.
    expect(document.elementFromPoint(moved.left + 10, moved.top + 10)).not.toBe(
      copy,
    );
    preview.remove();
    expect(copy.isConnected).toBe(false);
    expect(element.isConnected).toBe(true);
  });

  it('drops ids and leaves radio groups and named details', () => {
    const element = item(
      '<label id="label">A</label><input type="radio" name="plan" value="a" checked id="radio"><details name="faq" open></details>',
    );
    const radio = element.querySelector('input')!;
    bind(element);
    expect(radio.checked).toBe(true);
    const copy = previews[0]!.element;
    expect(copy.querySelectorAll('[id]')).toHaveLength(0);
    expect(copy.querySelector('input')!.hasAttribute('name')).toBe(false);
    expect(copy.querySelector('details')!.hasAttribute('name')).toBe(false);
    expect(element.querySelector('details')!.open).toBe(true);
  });

  it('keeps the fields in it out of a form they name', () => {
    const form = document.createElement('form');
    form.id = 'signup';
    document.body.append(form);
    const element = item(
      '<input name="email" form="signup" value="milk@example.com">',
    );
    bind(element);
    expect(form.elements).toHaveLength(1);
    expect([...new FormData(form).keys()]).toEqual(['email']);
  });

  it('keeps the list marker and the wrapping a list item has', () => {
    const list = document.createElement('ul');
    list.setAttribute('style', 'list-style: none; white-space: nowrap');
    const element = document.createElement('li');
    element.textContent = 'Milk';
    list.append(element);
    document.body.append(list);
    const copy = bind(element).element;
    expect(getComputedStyle(copy).listStyleType).toBe('none');
    expect(getComputedStyle(copy).whiteSpace).toBe('nowrap');
  });

  it('turns UniAria elements inside it into plain ones, which never connect', () => {
    let connected = 0;
    const name = `uni-preview-probe-${Math.random().toString(36).slice(2)}`;
    customElements.define(
      name,
      class extends HTMLElement {
        static readonly [UNI_HOST] = true;
        connectedCallback() {
          connected++;
        }
      },
    );
    const element = item(
      `<${name} data-uni="probe" style="display: block"><b>Inner</b></${name}>`,
    );
    expect(connected).toBe(1);
    const preview = bind(element);
    expect(connected).toBe(1);
    const plain = preview.element.querySelector('[data-uni="probe"]')!;
    expect(plain.localName).toBe('div');
    expect(plain.textContent).toBe('Inner');
    expect((plain as HTMLElement).style.display).toBe('block');
    expect(preview.element.querySelector(name)).toBeNull();
  });

  it('turns the element itself into a plain one when it is a UniAria element', () => {
    const name = `uni-preview-host-${Math.random().toString(36).slice(2)}`;
    customElements.define(
      name,
      class extends HTMLElement {
        static readonly [UNI_HOST] = true;
      },
    );
    const host = document.createElement(name);
    host.setAttribute('style', 'display: block; width: 80px; height: 20px');
    host.textContent = 'Host';
    document.body.append(host);
    const preview = bind(host);
    expect(preview.element.localName).toBe('div');
    expect(preview.element.textContent).toBe('Host');
    expect(preview.element.hasAttribute('data-drag-preview')).toBe(true);
  });

  it('keeps other custom elements, which render in the copy as they do in the page', () => {
    // An icon from another library that renders into its shadow root.
    const name = `x-preview-icon-${Math.random().toString(36).slice(2)}`;
    customElements.define(
      name,
      class extends HTMLElement {
        connectedCallback() {
          if (this.shadowRoot) return;
          this.attachShadow({ mode: 'open' }).textContent = 'ICON';
        }
      },
    );
    const element = item(`Row <${name}></${name}>`);
    const preview = bind(element);
    const icon = preview.element.querySelector(name);
    expect(icon).not.toBeNull();
    expect(icon!.shadowRoot?.textContent).toBe('ICON');
  });

  it('goes into the shadow root its element is in', () => {
    const outer = document.createElement('div');
    document.body.append(outer);
    const root = outer.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = '.row { font-weight: 700; }';
    const element = document.createElement('div');
    element.className = 'row';
    element.textContent = 'Row';
    root.append(style, element);
    const preview = bind(element);
    expect(preview.element.getRootNode()).toBe(root);
    expect(getComputedStyle(preview.element).fontWeight).toBe('700');
  });
});
