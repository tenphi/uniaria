/**
 * Records whose values are computed when they are read, for what every
 * instance has one of per part or event type. A Button has five parts and
 * most render one, so a page of buttons would otherwise build four parts out
 * of five for nothing (#457).
 *
 * The getters are shared by every record of one list of names and find
 * their reader through a hidden property, so a record costs one small object.
 * They are the record's own properties where code outside may spread it,
 * take the rest of it or list its names (`recordOf`): React's parts, a
 * part's handlers. Defining them takes most of the time a record costs, so
 * one that is only read by name has them on its prototype (`viewOf`): the
 * ids, and `connect()`'s parts.
 */

const READ = Symbol('read');
const BATCHED = Symbol('batched');

type Reader<T> = (name: string) => T;
type RecordMaker = <T>(read: Reader<T>) => Readonly<Record<string, T>>;

/** Handlers as the runtime sees them: an item's also get its key. */
type Handlers = Readonly<
  Record<string, ((event: never, key: string) => void) | undefined>
>;

const gettersOf = (names: readonly string[]) =>
  names.map((name): PropertyDescriptor => ({
    enumerable: true,
    get(this: { [READ]: Reader<unknown> }) {
      return this[READ](name);
    },
  }));

/** `recordOf()` by names: as many as there are lists of names. */
const makers = new Map<string, RecordMaker>();

/** `recordOf()`, made once for equal lists, for names an instance returns. */
export function sharedRecordOf(names: readonly string[]): RecordMaker {
  const id = names.join();
  let maker = makers.get(id);
  if (!maker) makers.set(id, (maker = recordOf(names)));
  return maker;
}

/**
 * Makes records with these names. Each reads a value through the `read` it
 * was made with, every time: a reader that is slow, or whose value should
 * keep its identity, caches it.
 */
export function recordOf(names: readonly string[]): RecordMaker {
  const getters = gettersOf(names);
  return (read) => {
    const record = Object.defineProperty({}, READ, { value: read });
    for (let index = 0; index < names.length; index++) {
      Object.defineProperty(record, names[index]!, getters[index]!);
    }
    return record;
  };
}

/** `recordOf()` for records only read by name: they have no own names. */
export function viewOf(names: readonly string[]): RecordMaker {
  const getters = gettersOf(names);
  const prototype = {};
  names.forEach((name, index) =>
    Object.defineProperty(prototype, name, getters[index]!),
  );
  return (read) => {
    const record = Object.create(prototype);
    record[READ] = read;
    return record;
  };
}

/**
 * Makes handlers for these event types that are read from `read()` as an
 * event comes, each run in a batch, as the runtime runs every handler: so it
 * takes them as they are (`isBatched`).
 */
export function handlersOf(
  types: readonly string[],
): (read: () => Handlers, batch: (run: () => void) => void) => Handlers {
  const maker = recordOf(types);
  return (read, batch) =>
    Object.defineProperty(
      maker(
        (type) => (event: never, key: string) =>
          batch(() => read()[type]?.(event, key)),
      ),
      BATCHED,
      { value: true },
    );
}

/** Whether `handlersOf()` made them. */
export const isBatched = (handlers: object): boolean => BATCHED in handlers;
