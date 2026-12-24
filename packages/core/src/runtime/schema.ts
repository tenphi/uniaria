/**
 * The props schema of a definition (design decisions 1 and 9): one source for
 * the TypeScript props of every adapter, the element's attributes and
 * properties, and the events a component dispatches.
 *
 * - `prop(default)` — a plain value the consumer owns. `undefined` or `null`
 *   reads as the default.
 * - `bindable(default)` — a stateful value that is controlled when the
 *   consumer passes it and uncontrolled otherwise (`default<Name>` seeds it).
 *   Only `undefined` leaves it uncontrolled: `null` is a value, so a Select's
 *   `value: null` is controlled with nothing selected, as in React Aria.
 *   Changes are reported through the `<name>Change` event.
 * - `event<Detail>()` — something the component reports, such as `press`.
 *
 * Boolean props read as predicates: `is…` for states (`isDisabled`,
 * `isOpen`), `should…`, `has…` or `allows…` for behavior
 * (`shouldPreventFocusOnPress`). Derived names drop the prefix where HTML
 * would: a bindable `isOpen` is seeded by `defaultOpen` and reports
 * `openChange`, and element attributes drop `is` and `should`
 * (`isDisabled` → `disabled`, `shouldExcludeFromTabOrder` →
 * `exclude-from-tab-order`).
 *
 * Event names are camelCase (`pressStart`, `openChange`). Adapters derive the
 * rest: the DOM event is lowercase (`pressstart`), the callback prop is
 * `on` + the capitalized name (`onPressStart`).
 */

/** How an element attribute converts to a prop value. */
export type PropType = 'boolean' | 'string' | 'number' | 'json';

/**
 * Where a custom element reads a prop the consumer did not set: the tag name
 * of a part (Button's `elementType`), an attribute the consumer wrote on it
 * before the element upgraded (Button's `href`), or a live DOM property
 * (TextField's input `value`, which may hold text typed before upgrade). A
 * bindable adopts into its `default<Key>`, so it stays uncontrolled.
 */
export type PropAdoption =
  | { readonly part: string; readonly tag: true }
  | { readonly part: string; readonly attribute: string }
  | { readonly part: string; readonly property: string }
  | { readonly items: ItemsAdoption };

/**
 * A collection read from item parts in the markup (Listbox spec, Resolved
 * questions 3), read again whenever they change: one item per `item` part
 * in document order, `{ key, textValue }` from its `data-key` and its
 * `data-text-value` or text, and one per `section` part, `{ key, items }`,
 * holding the item parts inside it. A bindable reads only the keys, as its
 * `default<Key>`, until its value changes (TagField's value, from the
 * `data-key`s of its tags; TagField spec, Props).
 */
export interface ItemsAdoption {
  readonly item: string;
  readonly section?: string;
  /**
   * The attribute holding each item's level, from 1 (1 when it is missing),
   * for items written flat that nest (the Tree spec, Resolved questions 13):
   * an item deeper than the one before it is that item's child, in its
   * `items`, and one at the same level or shallower closes the items
   * between.
   */
  readonly level?: string;
  /**
   * More of each item read from its part's attributes, by attribute: the
   * field it sets, and its type, `text` for the attribute's value or
   * `boolean` for whether it is there. Splitter's panels read their sizes
   * this way (`data-min-size` → `minSize`).
   */
  readonly fields?: Readonly<Record<string, ItemField>>;
  /**
   * The part around the items another item opens, by that item's key: they
   * are its `field`, not items beside it (a command's page, CommandPalette
   * spec, Pages). Pages may nest, in the markup too.
   */
  readonly page?: { readonly part: string; readonly field: string };
  /** `false` leaves out `textValue`, for items with no text (panels). */
  readonly hasText?: boolean;
  /**
   * The item part whose text is the item's while it is rendered, such as a
   * tag's label (TagGroup spec, Adapter surface). `data-text-value` still
   * comes first.
   */
  readonly textPart?: string;
  /**
   * Item parts whose text the item's own leaves out, such as a tag's remove
   * button.
   */
  readonly textExcludes?: readonly string[];
}

/** One field an item reads from an attribute (`ItemsAdoption.fields`). */
export interface ItemField {
  readonly field: string;
  readonly type: 'text' | 'boolean';
}

export interface PropOptions {
  /**
   * The element attribute. Defaults to the key in kebab case, or
   * `default-<key>` for bindables; `false` makes it a property only.
   */
  readonly attribute?: string | false;
  /** Attribute conversion. Inferred from the default when it is not `undefined`. */
  readonly type?: PropType;
  readonly adopt?: PropAdoption;
  /**
   * The part whose id this prop sets (a `string | undefined` prop, such as
   * Field's `controlId`). The part's id is the one its element carries,
   * else this prop, else the generated one (root AGENTS.md → DOM, lifecycle
   * and SSR): the prop gives the id before the element is there, so
   * React's server HTML has it.
   */
  readonly idOf?: string;
  /**
   * `null` is a value of this prop ("no shortcut"), not its default as in
   * other plain props, and this attribute value stands for it: `'none'`
   * (ToastRegion spec, Props). Only `undefined` reads as the default.
   */
  readonly nullAttribute?: string;
}

export interface PropSpec<T> {
  readonly kind: 'prop';
  readonly defaultValue: T;
  readonly options: PropOptions;
}

export interface BindableOptions<
  Event extends string | undefined,
> extends PropOptions {
  /** The change event. Defaults to `<name>Change` (`isOpen` → `openChange`). */
  readonly event?: Event;
}

export interface BindableSpec<T, Event extends string | undefined = undefined> {
  readonly kind: 'bindable';
  readonly defaultValue: T;
  readonly event: Event;
  readonly options: PropOptions;
}

export interface EventSpec<Detail, HasDetails extends boolean = boolean> {
  readonly kind: 'event';
  /** Type-only: the detail the event carries. */
  readonly detail?: Detail;
  /**
   * Its callback also gets the change's details, as a bindable's does
   * (change details spec): a commit event such as Splitter's
   * `layoutCommit`. `ctx.emit()` passes them.
   */
  readonly hasDetails?: HasDetails;
  /**
   * An action event (change details spec, Action events): its callback
   * gets the action's details and may make it wait. `ctx.emit()` returns
   * the wait.
   */
  readonly isAction?: boolean;
}

/** An event declared `event<Detail>({ isAction: true })`. */
export interface ActionEventSpec<Detail> extends EventSpec<Detail, false> {
  readonly isAction: true;
}

export function prop<T>(
  defaultValue: T,
  options: PropOptions = {},
): PropSpec<T> {
  return { kind: 'prop', defaultValue, options };
}

// `NoInfer` keeps the schema's contextual type (`BindableSpec<any, any>`)
// from turning an omitted event into `any`.
export function bindable<T, const Event extends string | undefined = undefined>(
  defaultValue: T,
  options: BindableOptions<Event> = {},
): BindableSpec<T, NoInfer<Event>> {
  const { event, ...rest } = options;
  return {
    kind: 'bindable',
    defaultValue,
    event: event as Event,
    options: rest,
  };
}

export function event<Detail = void>(): EventSpec<Detail, false>;
export function event<Detail = void>(options: {
  readonly hasDetails: true;
}): EventSpec<Detail, true>;
export function event<Detail = void>(options: {
  readonly isAction: true;
}): ActionEventSpec<Detail>;
export function event<Detail = void>(options?: {
  readonly hasDetails?: boolean;
  readonly isAction?: boolean;
}): EventSpec<Detail> {
  if (options?.isAction) return { kind: 'event', isAction: true };
  return options?.hasDetails
    ? { kind: 'event', hasDetails: true }
    : { kind: 'event' };
}

// The schema holds specs of every value type.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyPropSpec = PropSpec<any> | BindableSpec<any, any>;
export type PropsSchema = Readonly<Record<string, AnyPropSpec>>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type EventsSchema = Readonly<Record<string, EventSpec<any>>>;

/** One prop as the adapters see it, resolved from the schema. */
export interface PropInfo {
  readonly key: string;
  /** Bindables only: the prop that seeds it (`isOpen` → `defaultOpen`). */
  readonly defaultKey?: string;
  readonly kind: 'prop' | 'bindable';
  readonly defaultValue: unknown;
  readonly type: PropType;
  /** The element attribute, or `false` for a property-only prop. */
  readonly attribute: string | false;
  readonly adopt?: PropAdoption;
  /** The part whose id the prop sets (`PropOptions.idOf`). */
  readonly idOf?: string;
  /** The attribute value that reads as `null` (`PropOptions.nullAttribute`). */
  readonly nullAttribute?: string;
  /** Bindables only: the camelCase change event. */
  readonly changeEvent?: string;
}

export interface ResolvedSchema {
  readonly props: readonly PropInfo[];
  /** Every event the component dispatches, change events included, camelCase. */
  readonly events: readonly string[];
}

export function capitalize<S extends string>(value: S): Capitalize<S> {
  return (value.charAt(0).toUpperCase() + value.slice(1)) as Capitalize<S>;
}

/** `isOpen` → `open`; names without a predicate prefix stay as they are. */
export type StateName<Key extends string> = Unprefixed<Key, 'is'>;

type Unprefixed<
  Key extends string,
  Prefix extends string,
> = Key extends `${Prefix}${infer Rest}`
  ? Rest extends ''
    ? Key
    : Rest extends Capitalize<Rest>
      ? Uncapitalize<Rest>
      : Key
  : Key;

function unprefixed(key: string, prefixes: readonly string[]): string {
  for (const prefix of prefixes) {
    const rest = key.slice(prefix.length);
    if (key.startsWith(prefix) && /^[A-Z]/.test(rest)) {
      return rest.charAt(0).toLowerCase() + rest.slice(1);
    }
  }
  return key;
}

/** The name a bindable's derived props use: `isOpen` → `open`. */
export function stateName(key: string): string {
  return unprefixed(key, ['is']);
}

export function kebabCase(value: string): string {
  return value.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

/** `pressStart` → `onPressStart`: the callback prop for an event. */
export function callbackName(event: string): string {
  return `on${capitalize(event)}`;
}

/** `pressStart` → `pressstart`: the DOM event an element dispatches. */
export function domEventName(event: string): string {
  return event.toLowerCase();
}

function inferType(spec: AnyPropSpec): PropType {
  if (spec.options.type) return spec.options.type;
  switch (typeof spec.defaultValue) {
    case 'boolean':
      return 'boolean';
    case 'number':
      return 'number';
    case 'string':
    case 'undefined':
      return 'string';
    default:
      return 'json';
  }
}

export function resolveSchema(
  props: PropsSchema,
  events: EventsSchema,
): ResolvedSchema {
  const infos: PropInfo[] = [];
  const names: string[] = [];
  for (const [key, spec] of Object.entries(props)) {
    const isBindable = spec.kind === 'bindable';
    const name = stateName(key);
    const changeEvent = isBindable
      ? ((spec.event as string | undefined) ?? `${name}Change`)
      : undefined;
    const attribute =
      spec.options.attribute ??
      (isBindable
        ? `default-${kebabCase(name)}`
        : kebabCase(unprefixed(key, ['is', 'should'])));
    infos.push({
      key,
      ...(isBindable ? { defaultKey: `default${capitalize(name)}` } : {}),
      kind: spec.kind,
      defaultValue: spec.defaultValue,
      type: inferType(spec),
      attribute,
      ...(spec.options.adopt ? { adopt: spec.options.adopt } : {}),
      ...(spec.options.idOf ? { idOf: spec.options.idOf } : {}),
      ...(spec.options.nullAttribute
        ? { nullAttribute: spec.options.nullAttribute }
        : {}),
      ...(changeEvent ? { changeEvent } : {}),
    });
    if (changeEvent) names.push(changeEvent);
  }
  names.push(...Object.keys(events));
  return { props: infos, events: names };
}
