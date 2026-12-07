/**
 * What a definition tells the agent bridge about itself (agent bridge spec,
 * `../agent/spec.md`, What a definition declares): the kind agents see, the
 * state it reports under the protocol's names, the actions it takes and its
 * items. It is data: nothing reads it unless `@uniaria/core/agent` is
 * imported, and the runtime only checks its shape.
 *
 * Every action runs through the same `api` function a person's input calls,
 * so validation, form values and change callbacks run as they do for a
 * person.
 */

/** Kinds the bridge checks and converts a step's arguments to. */
export type AgentArg = 'boolean' | 'number' | 'text' | 'item' | 'items';

/** An item as the protocol shows it: its key and its text. */
export interface AgentItem {
  readonly value: string;
  readonly label: string;
  /** Refused as a value; not in the protocol's JSON. */
  readonly isDisabled?: boolean;
}

/**
 * An instance this one owns, such as a radio group's radio, as the bridge
 * reads it: its props, its public state, its label and whether a person can
 * change it now.
 */
export interface AgentMember {
  readonly props: Readonly<Record<string, unknown>>;
  readonly state: unknown;
  readonly label: string | undefined;
  readonly isDisabled: boolean;
}

/** One action a definition takes, under the protocol's name. */
export interface AgentActionSpec<Api> {
  /** Kinds the bridge checks and converts the arguments to before `run`. */
  readonly args?: readonly AgentArg[];
  /**
   * Changes state through the same `api` function a person's input calls.
   * `false` says the change didn't take.
   */
  run(api: Api, args: readonly unknown[]): unknown;
  /**
   * Whether it takes the action now, as TagGroup takes `remove` only while
   * tags can be removed. Left out, always. An action it doesn't take now is
   * neither listed nor run.
   */
  isShown?(api: Api): boolean;
}

export interface AgentSurface<State = unknown, Api = unknown> {
  /**
   * The kind agents see in `component`, UI SDK's name for the widget. The
   * definition's name by default.
   */
  readonly kind?: string | ((state: State, api: Api) => string);
  /**
   * What the snapshot reports, by the protocol's key: `checked`, `open`,
   * `min`. `api` reads what the public state doesn't hold. A reader that
   * returns `undefined` leaves its key out.
   */
  readonly state?: Readonly<
    Record<string, (state: State, api: Api) => unknown>
  >;
  /** The actions it takes, by the protocol's name: `setValue`, `setOpen`. */
  readonly actions?: Readonly<Record<string, AgentActionSpec<Api>>>;
  /**
   * Its items as `{ value, label }`, from its data, never its elements; a
   * group's from the instances it owns.
   */
  readonly items?: (
    api: Api,
    members: readonly AgentMember[],
  ) => readonly AgentItem[];
  /** The part whose accessible name labels it, when it isn't the default. */
  readonly labelPart?: string;
  /** A closed list: a value must be one of its items. */
  readonly isClosed?: boolean;
  /** It hides other components, as tabs do, and a step may open it. */
  readonly reveals?: boolean;
  /** Its value is never shown, as a password's isn't. */
  readonly isSecret?: boolean;
  /** Whether it is listed now: a field only while it has errors. */
  readonly isShown?: (state: State) => boolean;
}
