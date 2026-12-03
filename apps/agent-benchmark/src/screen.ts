/**
 * The project settings screen of UI SDK's agent benchmark, built with
 * UniAria's custom elements: the same fields, labels and save as the other
 * screens (`./settings`), each written the way UniAria's docs show. A
 * member's menu is a popover of buttons, and the tabs and the accordion are
 * the app's own definitions (`./places`).
 *
 * The screen's layout follows UI SDK's `benchmarks/agent/src/screens`
 * (https://github.com/vercel-labs/ui). Copyright Vercel, Inc. Licensed under
 * the Apache License, Version 2.0: https://www.apache.org/licenses/LICENSE-2.0
 */

import '@uniaria/elements/button';
import '@uniaria/elements/dialog';
import '@uniaria/elements/popover';
import '@uniaria/elements/select';
import '@uniaria/elements/switch';
import '@uniaria/elements/text-field';

import './places';
import type { Member } from './settings';
import { channels, initialSettings, save, visibilities } from './settings';

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);

const memberRow = (member: Member) => `
  <li class="row" data-member="${member.id}">
    <span class="name">${escape(member.name)}</span>
    <span class="role">${member.role === 'admin' ? 'Admin' : 'Member'}</span>
    <uni-popover>
      <button class="button" data-uni-part="popover-trigger" aria-label="Actions for ${escape(member.name)}">⋯</button>
      <div class="popup" data-uni="popover">
        <button class="item" data-action="role">${member.role === 'admin' ? 'Make member' : 'Make admin'}</button>
        <button class="item" data-action="remove">Remove</button>
      </div>
    </uni-popover>
  </li>`;

const channelSection = (channel: (typeof channels)[number]) => `
  <bench-collapsible>
    <div data-uni="collapsible">
      <h3><button class="button" data-element="Trigger">${channel.label}</button></h3>
      <div class="screen" data-element="Panel">
        ${channel.notifications
          .map(
            (item) => `
          <uni-switch data-channel="${channel.value}" data-item="${item.value}" ${item.on ? 'default-selected' : ''}>
            <label class="choice" data-uni="switch">
              <input data-element="Input" type="checkbox" />
              <span data-element="Label">${item.label}</span>
            </label>
          </uni-switch>`,
          )
          .join('')}
      </div>
    </div>
  </bench-collapsible>`;

export function mount(root: HTMLElement): void {
  const settings = initialSettings();
  root.innerHTML = `
    <main class="screen">
      <h1>Project settings</h1>
      <bench-tabs id="tabs" default-value="general">
        <div data-uni="tabs">
          <div class="row" data-element="List">
            <button data-element="Tab" data-key="general">General</button>
            <button data-element="Tab" data-key="members">Members</button>
            <button data-element="Tab" data-key="notifications">Notifications</button>
          </div>
          <div class="screen" data-element="Panel" data-key="general">
            <uni-text-field id="name">
              <div class="field" data-uni="text-field">
                <label data-element="Label">Project name</label>
                <input data-element="Input" value="${settings.name}" />
              </div>
            </uni-text-field>
            <uni-select id="visibility">
              <div class="field" data-uni="select">
                <span data-element="Label">Visibility</span>
                <button class="trigger" data-element="Trigger"><span data-element="Value"></span></button>
                <div class="popup" data-element="Popover">
                  <div data-element="List">
                    ${visibilities
                      .map(
                        (item) =>
                          `<div class="item" data-element="Option" data-key="${item.value}">${item.label}</div>`,
                      )
                      .join('')}
                  </div>
                </div>
              </div>
            </uni-select>
          </div>
          <div data-element="Panel" data-key="members">
            <ul class="members">${settings.members.map(memberRow).join('')}</ul>
          </div>
          <div data-element="Panel" data-key="notifications">
            ${channels.map(channelSection).join('')}
          </div>
        </div>
      </bench-tabs>

      <uni-dialog id="confirm">
        <dialog class="dialog" data-uni="dialog" role="alertdialog">
          <h2 data-element="Title"></h2>
          <p data-element="Description">They lose access to this project right away.</p>
          <div class="row">
            <button class="button" data-element="Close">Cancel</button>
            <button class="button" id="remove">Remove</button>
          </div>
        </dialog>
      </uni-dialog>

      <uni-button id="save">
        <button class="button" data-uni="button">Save settings</button>
      </uni-button>
    </main>`;

  const tabsHost = root.querySelector('#tabs') as HTMLElement & {
    items: readonly { value: string; label: string }[];
  };
  tabsHost.items = [
    { value: 'general', label: 'General' },
    { value: 'members', label: 'Members' },
    { value: 'notifications', label: 'Notifications' },
  ];
  const select = root.querySelector('#visibility') as HTMLElement & {
    items: readonly { key: string; textValue: string }[];
    defaultValue: readonly string[];
  };
  select.items = visibilities.map(({ value, label }) => ({
    key: value,
    textValue: label,
  }));
  select.defaultValue = [settings.visibility];

  root.querySelector('#name')!.addEventListener('valuechange', (event) => {
    settings.name = (event as CustomEvent<string>).detail;
  });
  select.addEventListener('valuechange', (event) => {
    settings.visibility = (event as CustomEvent<string[]>).detail[0] ?? '';
  });
  for (const host of root.querySelectorAll<HTMLElement>('uni-switch')) {
    host.addEventListener('selectedchange', (event) => {
      const channel = host.dataset.channel as 'email' | 'slack';
      settings[channel][host.dataset.item!] = (
        event as CustomEvent<boolean>
      ).detail;
    });
  }

  // A member's menu: change the role, or ask before removing them.
  const confirm = root.querySelector('#confirm') as HTMLElement & {
    open(): void;
    close(): void;
  };
  let removing: Member | null = null;
  root.querySelector('.members')!.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLElement>(
      '[data-action]',
    );
    if (!button) return;
    const row = button.closest<HTMLElement>('[data-member]')!;
    const member = settings.members.find(
      (each) => each.id === row.dataset.member,
    )!;
    (row.querySelector('uni-popover') as unknown as { close(): void }).close();
    if (button.dataset.action === 'role') {
      member.role = member.role === 'admin' ? 'member' : 'admin';
      row.querySelector('.role')!.textContent =
        member.role === 'admin' ? 'Admin' : 'Member';
      button.textContent =
        member.role === 'admin' ? 'Make member' : 'Make admin';
      return;
    }
    removing = member;
    confirm.querySelector('[data-element="Title"]')!.textContent =
      `Remove ${member.name}?`;
    confirm.open();
  });
  root.querySelector('#remove')!.addEventListener('click', () => {
    if (removing) {
      const gone = removing;
      settings.members = settings.members.filter(
        (member) => member.id !== gone.id,
      );
      root.querySelector(`[data-member="${gone.id}"]`)?.remove();
    }
    removing = null;
    confirm.close();
  });

  root
    .querySelector('#save button')!
    .addEventListener('click', () => save(settings));
}
