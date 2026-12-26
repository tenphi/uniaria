/**
 * The DOM-free runtime: store, props schema (`prop`, `bindable`, `event`),
 * `defineBehavior` and the instance every adapter drives. Compiled without
 * the DOM lib (`tsconfig.core.json`).
 */

export { createStore } from './store';
export type { Store } from './store';
export {
  bindable,
  callbackName,
  capitalize,
  domEventName,
  event,
  kebabCase,
  prop,
} from './schema';
export type {
  ActionEventSpec,
  AnyPropSpec,
  BindableOptions,
  BindableSpec,
  EventSpec,
  EventsSchema,
  ItemField,
  ItemsAdoption,
  PropAdoption,
  PropInfo,
  PropOptions,
  PropSpec,
  PropType,
  PropsSchema,
  ResolvedSchema,
} from './schema';
export {
  answers,
  defineBehavior,
  isOwnerDefinition,
  itemId,
  linkTarget,
  partElement,
  partMarker,
} from './define';
export type {
  ActionsOf,
  AnyDefinition,
  ApiOf,
  Bindable,
  BindableKeyOf,
  BindableSource,
  Cell,
  BehaviorConfig,
  ComposeOptions,
  Composed,
  ConnectedParts,
  Definition,
  EmitResult,
  Env,
  InputProps,
  ItemPartHandler,
  ItemPartOf,
  BaseStyle,
  ItemPartProps,
  KeyedPartProps,
  LinkKey,
  LinkOf,
  Linkable,
  Linked,
  NoState,
  Owned,
  OwnerLink,
  PartHandler,
  PartOf,
  PartProps,
  PropReaders,
  PropsOf,
  ResetOptions,
  SetupContext,
  StateOf,
  StateOptions,
  ViewContext,
} from './define';
export type {
  AgentActionSpec,
  AgentArg,
  AgentItem,
  AgentMember,
  AgentSurface,
} from './agent';
export { popupResult } from './action';
export type { ActionDetails } from './action';
export { createChangeDetails, withChangeSource } from './change';
export type {
  ChangeDetails,
  ChangeOptions,
  ChangeReason,
  ChangeSource,
} from './change';
export { createInstance, partRecord } from './instance';
export type { Instance, InstanceOptions } from './instance';
