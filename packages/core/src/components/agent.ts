/**
 * What the components' agent surfaces share (agent bridge spec, What a
 * definition declares, Components): a list's items from its collection, a
 * group's from the instances it owns, and the value a list reports, one key
 * or a list of them, as UI SDK's components report it.
 */

import type { ListCollection } from '../collections';
import type { AgentItem, AgentMember } from '../runtime';

/** A list's options as items: their keys and their text. */
export const collectionItems = (
  collection: ListCollection<unknown>,
): AgentItem[] =>
  collection.options.map((option) => ({
    value: option.key,
    label: option.textValue || option.key,
    isDisabled: option.isDisabled,
  }));

/** A group's members as items: each one's `value` and its label. */
export const memberItems = (members: readonly AgentMember[]): AgentItem[] =>
  members.flatMap((member) => {
    const { value } = member.props;
    if (value === undefined || value === null) return [];
    return [
      {
        value: String(value),
        label: member.label ?? String(value),
        isDisabled: member.isDisabled,
      },
    ];
  });

/** A list's value as agents see it: its one key, or every key while it holds many. */
export const listValue = (
  keys: readonly string[],
  isMultiple: boolean,
): string | readonly string[] | null => (isMultiple ? keys : (keys[0] ?? null));

/** A value a step set, as the keys a list holds. */
export const toKeys = (value: unknown): string[] =>
  value === null || value === undefined
    ? []
    : (Array.isArray(value) ? value : [value]).map(String);
