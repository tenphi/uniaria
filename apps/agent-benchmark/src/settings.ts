/**
 * The settings every screen of the benchmark renders, and how a screen
 * reports a save, which the harness scores (UI SDK's
 * `benchmarks/agent/src/settings.ts`, kept as it is so the task and the
 * check are the same).
 *
 * Adapted from UI SDK (https://github.com/vercel-labs/ui),
 * benchmarks/agent/src/settings.ts. Copyright Vercel, Inc. Licensed under
 * the Apache License, Version 2.0: https://www.apache.org/licenses/LICENSE-2.0
 */

export const visibilities = [
  { value: 'private', label: 'Private' },
  { value: 'internal', label: 'Internal' },
  { value: 'public', label: 'Public' },
];

export interface Member {
  readonly id: string;
  readonly name: string;
  role: 'admin' | 'member';
}

const members: Member[] = [
  'Ada Okafor',
  'Ben Carter',
  'Chloé Martin',
  'Daniel Kim',
  'Elena Rossi',
  'Farah Haddad',
  'Gabriel Silva',
  'Hana Sato',
  'Ivan Petrov',
  'Julia Novak',
  'Kofi Mensah',
  'Lena Fischer',
  'Mateo García',
  'Nadia Ali',
  'Oscar Lindqvist',
  'Priya Shah',
  'Quinn Murphy',
  'Rafael Costa',
  'Sofia Andersson',
  'Tom Becker',
  'Uma Iyer',
  'Victor Dubois',
  'Wen Li',
  'Yusuf Demir',
].map((name, index) => ({
  id: name.toLowerCase().replace(/[^a-z]+/g, '-'),
  name,
  role: index === 0 ? 'admin' : 'member',
}));

export const channels = [
  {
    value: 'email' as const,
    label: 'Email',
    notifications: [
      { value: 'deploy-failures', label: 'Deploy failures', on: false },
      { value: 'weekly-digest', label: 'Weekly digest', on: true },
      { value: 'mentions', label: 'Mentions', on: true },
    ],
  },
  {
    value: 'slack' as const,
    label: 'Slack',
    notifications: [
      { value: 'deploy-failures', label: 'Deploy failures', on: true },
      { value: 'new-members', label: 'New members', on: false },
    ],
  },
];

export interface Settings {
  name: string;
  visibility: string;
  members: Member[];
  email: Record<string, boolean>;
  slack: Record<string, boolean>;
}

const switches = (channel: (typeof channels)[number]) =>
  Object.fromEntries(
    channel.notifications.map((item) => [item.value, item.on]),
  );

export function initialSettings(): Settings {
  return {
    name: 'Apollo',
    visibility: 'private',
    members: members.map((member) => ({ ...member })),
    email: switches(channels[0]!),
    slack: switches(channels[1]!),
  };
}

/** Every screen reports a save here, and the harness scores what it finds. */
export function save(settings: Settings): void {
  const page = window as unknown as { __saved?: Settings[] };
  page.__saved ??= [];
  page.__saved.push(JSON.parse(JSON.stringify(settings)) as Settings);
}
