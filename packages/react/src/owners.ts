/**
 * The React adapter's half for owners and inherited links (decision 11): the
 * `owner` prop, else React context during render (so the first render and
 * SSR have it), else the DOM after mount. It also answers whoever looks for
 * an owner in the DOM. Only the hooks of components that have either bundle
 * it (`Support`, #457).
 */

import type {
  AnyDefinition,
  Instance,
  LinkKey,
  OwnerLink,
} from '@uniaria/core';
import { isOwnerDefinition } from '@uniaria/core';
import { provideOnParts, requestOwner } from '@uniaria/core/dom';
import { useContext } from 'react';

import { OwnerContext, findOwner } from './owner';
import type { Internal, OwnerSupport } from './use-instance';
import { useIsomorphicLayoutEffect } from './use-instance';

/** What this render found no owner for, so the DOM is asked after mount. */
export interface WantedOwners {
  readonly owner: OwnerLink | undefined;
  readonly keys: readonly LinkKey[];
}

/** Links the owner and the inherited links React context has. */
function useContextOwners(
  internal: Internal<AnyDefinition>,
  props: object,
): WantedOwners {
  const { instance } = internal;
  const { definition } = instance;
  const scope = useContext(OwnerContext);
  const ownerLink = (definition as { owner?: OwnerLink }).owner;
  const contextOwner = ownerLink
    ? findOwner(scope, ownerLink.definition)
    : undefined;
  if (contextOwner) {
    instance.link(contextOwner);
    internal.isLinkedByContext = true;
  } else if (internal.isLinkedByContext) {
    instance.link(undefined);
    internal.isLinkedByContext = false;
  }
  const isLinkedByDom =
    ownerLink !== undefined &&
    contextOwner === undefined &&
    (props as { owner?: unknown }).owner === undefined;

  // Inherited links (a field's form) the same way, unless the key's prop
  // gives the instance, or `null` for none (Form spec, Runtime changes 1).
  const keysByDom: LinkKey[] = [];
  for (const key of (definition.links ?? []) as readonly LinkKey[]) {
    if (!key.isInherited) continue;
    const own = (props as Readonly<Record<string, unknown>>)[key.name];
    const found = own === undefined ? findOwner(scope, key) : undefined;
    if (found) {
      instance.link(found, key);
      (internal.keysLinkedByContext ??= new Set()).add(key);
    } else {
      if (internal.keysLinkedByContext?.delete(key)) {
        instance.link(undefined, key);
      }
      if (own === undefined) keysByDom.push(key);
    }
  }
  return { owner: isLinkedByDom ? ownerLink : undefined, keys: keysByDom };
}

/** Asks the DOM for the rest, once the parts are on the page. */
function useDomOwners(
  { instance }: Internal<AnyDefinition>,
  { owner, keys }: WantedOwners,
): void {
  const { definition } = instance;
  const names = keys.map((key) => key.name).join(' ');

  useIsomorphicLayoutEffect(() => {
    if (!owner) return;
    const element = definition.parts
      .map((part: string) => instance.element(part as never))
      .find(Boolean) as Element | undefined;
    if (!element) return;
    const forget = requestOwner(element, owner!.definition, (found) => {
      instance.link(found);
      instance.sync();
    });
    return () => {
      forget();
      instance.link(undefined);
      instance.sync();
    };
  }, [instance, owner !== undefined]);

  useIsomorphicLayoutEffect(() => {
    if (keys.length === 0) return;
    const element = definition.parts
      .map((part: string) => instance.element(part as never))
      .find(Boolean) as Element | undefined;
    if (!element) return;
    // Never this instance itself, which may provide the key it takes, as a
    // toolbar does.
    const forgets = keys.map((key) =>
      requestOwner(
        element,
        key,
        (target) => {
          instance.link(target, key);
          instance.sync();
        },
        undefined,
        instance,
      ),
    );
    return () => {
      for (const forget of forgets) forget();
      for (const key of keys) instance.link(undefined, key);
      instance.sync();
    };
    // By name: `keys` is a new array every render.
  }, [instance, names]);
}

export const ownerSupport: OwnerSupport = {
  useContextOwners,
  useDomOwners,
  // Custom elements and React components that find their owner through the
  // DOM ask on the part elements, as they change.
  provide: (instance: Instance) =>
    isOwnerDefinition(instance.definition)
      ? provideOnParts(instance)
      : undefined,
};
