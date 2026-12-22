/**
 * The Vue adapter's half for owners and inherited links (decision 11): the
 * `owner` prop, else the nearest provided owner during setup (so the first
 * render and the server HTML have it), else the DOM after mount. It also
 * provides the component as an owner, to its descendants and to whoever
 * looks for one in the DOM. Only the composables of components that need
 * either bundle it (`Support`, #457).
 */

import type { AnyDefinition, LinkKey, OwnerLink } from '@uniaria/core';
import { isOwnerDefinition } from '@uniaria/core';
import type { PartProvision } from '@uniaria/core/dom';
import { provideOnParts, requestOwner } from '@uniaria/core/dom';

import { findOwner, injectScope, provideScope } from './owner';
import type { Internal, OwnerLookups, OwnerSupport } from './use-instance';

function setupOwners({ instance }: Internal<AnyDefinition>): OwnerLookups {
  const { definition } = instance;
  const scope = injectScope();
  const ownerLink = (definition as { owner?: OwnerLink }).owner;
  const scopeOwner = ownerLink
    ? findOwner(scope, ownerLink.definition)
    : undefined;
  if (scopeOwner) instance.link(scopeOwner);
  // Inherited links (a field's form) the same way, unless the key's prop
  // gives the instance, or `null` for none (Form spec, Runtime changes 1).
  const inherited = ((definition.links ?? []) as readonly LinkKey[]).filter(
    (key) => key.isInherited,
  );
  const keysInScope = new Set<LinkKey>();
  for (const key of inherited) {
    const found = findOwner(scope, key);
    if (found) {
      keysInScope.add(key);
      instance.link(found, key);
    }
  }
  provideScope(instance, scope);

  let isRunning = false;
  /** The owner provided on its part elements while started. */
  let provision: PartProvision | undefined;
  let lookup: (() => void) | null = null;
  /** Inherited links looked up in the DOM, by key. */
  const keyLookups = new Map<LinkKey, () => void>();
  /** Looks up the inherited links neither a prop nor a provide gives. */
  const updateKeyLookups = () => {
    const props = instance.getProps() as Readonly<Record<string, unknown>>;
    const element = definition.parts
      .map((part: string) => instance.element(part as never))
      .find(Boolean) as Element | undefined;
    for (const key of inherited) {
      const isWanted =
        isRunning &&
        element !== undefined &&
        !keysInScope.has(key) &&
        props[key.name] === undefined;
      if (isWanted === keyLookups.has(key)) continue;
      if (!isWanted) {
        keyLookups.get(key)!();
        keyLookups.delete(key);
        continue;
      }
      // Never this instance itself, which may provide the key it takes, as
      // a toolbar does.
      const forget = requestOwner(
        element,
        key,
        (target) => {
          instance.link(target, key);
          instance.sync();
        },
        undefined,
        instance,
      );
      keyLookups.set(key, () => {
        forget();
        instance.link(undefined, key);
        instance.sync();
      });
    }
  };
  const isLinkedByDom = () =>
    ownerLink !== undefined &&
    scopeOwner === undefined &&
    (instance.getProps() as { owner?: unknown }).owner === undefined;
  // Looks for the owner through the DOM while neither the `owner` prop nor
  // a provided owner gives one.
  const updateLookup = () => {
    if (isLinkedByDom() === (lookup !== null)) return;
    if (lookup) {
      lookup();
      lookup = null;
      return;
    }
    const element = definition.parts
      .map((part: string) => instance.element(part as never))
      .find(Boolean) as Element | undefined;
    if (!element) return;
    const forget = requestOwner(element, ownerLink!.definition, (owner) => {
      instance.link(owner);
      instance.sync();
    });
    lookup = () => {
      forget();
      instance.link(undefined);
      instance.sync();
    };
  };
  const updateLookups = () => {
    if (isRunning) updateLookup();
    updateKeyLookups();
  };

  return {
    start() {
      // Custom elements and components that find their owner through the DOM
      // ask on the part elements, as they change.
      if (isOwnerDefinition(definition)) provision = provideOnParts(instance);
      provision?.update();
      isRunning = true;
      updateLookups();
    },
    update: updateLookups,
    updateParts: () => provision?.update(),
    stop() {
      isRunning = false;
      lookup?.();
      lookup = null;
      updateKeyLookups();
      provision?.stop();
      provision = undefined;
    },
  };
}

export const ownerSupport: OwnerSupport = { setupOwners };
