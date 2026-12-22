/**
 * The props a component passes to a definition it composes, each computed
 * only when the composed definition reads it.
 *
 * `ctx.use()` runs its `props` function on every prop read (root AGENTS.md,
 * Behavior lives in definitions). A function that builds the whole object
 * computes every prop to read one, and nesting multiplies it: Combobox
 * around Autocomplete around Listbox read the consumer's props hundreds of
 * thousands of times for one `connect()`. One object of getters keeps every
 * read fresh and costs one read.
 */

/** The names of the plain props, which read as functions; not the bindables. */
type PlainProp<P> = {
  [K in keyof P]: P[K] extends () => unknown ? K : never;
}[keyof P];

type Passed<P, K extends keyof P> = {
  readonly [N in K]: P[N] extends () => infer V ? V : never;
};

/**
 * The `props` argument of `ctx.use()`: `names` of `props` under the same
 * names, and `own`. `own` is made once, so whatever can change in it is a
 * getter (`get value() { return value.get(); }`), a `let` of `setup()`
 * included.
 */
export function passProps<P, K extends PlainProp<P>, O extends object>(
  props: P,
  names: readonly K[],
  own: O,
): () => Passed<P, K> & O {
  for (const name of names) {
    Object.defineProperty(own, name, {
      enumerable: true,
      get: props[name] as () => unknown,
    });
  }
  return () => own as Passed<P, K> & O;
}
