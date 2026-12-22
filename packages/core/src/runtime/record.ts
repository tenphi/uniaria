/**
 * Records whose values are computed when they are read, for what every
 * instance has one of per part: its ids and part props. A Button has five
 * parts and most render one, so a page of buttons would otherwise build
 * four parts out of five for nothing (#457).
 *
 * The getters are shared by every record of one list of names and find
 * their reader through a hidden property, so a record costs one small object.
 * They are the record's own properties, not a prototype's: a consumer
 * may spread the parts, take the rest of them, or list their names.
 */

const READ = Symbol('read');

type Reader<T> = (name: string) => T;

/** `recordOf()` by names: as many as there are lists of names. */
const makers = new Map<string, ReturnType<typeof recordOf>>();

/** `recordOf()`, made once for equal lists, for names an instance returns. */
export function sharedRecordOf(
  names: readonly string[],
): ReturnType<typeof recordOf> {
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
export function recordOf(
  names: readonly string[],
): <T>(read: Reader<T>) => Readonly<Record<string, T>> {
  const getters = names.map((name): PropertyDescriptor => ({
    enumerable: true,
    get(this: { [READ]: Reader<unknown> }) {
      return this[READ](name);
    },
  }));
  return (read) => {
    const record = Object.defineProperty({}, READ, { value: read });
    for (let index = 0; index < names.length; index++) {
      Object.defineProperty(record, names[index]!, getters[index]!);
    }
    return record;
  };
}
