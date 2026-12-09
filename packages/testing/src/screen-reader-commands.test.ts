import { describe, expect, it } from 'vitest';
import type { BrowserCommandContext } from 'vitest/node';

import { plainError, screenReaderCommands } from './screen-reader-commands';

/** What Node throws for a timed-out `execFileSync`: it holds itself. */
function timedOut(): Error {
  const error = new Error('spawnSync /usr/bin/osascript ETIMEDOUT');
  return Object.assign(error, { code: 'ETIMEDOUT', error });
}

describe('plainError', () => {
  it('lists the causes in a plain error that holds nothing else', () => {
    const error = plainError(
      new Error('VoiceOver cannot be started', {
        cause: new Error('VoiceOver cannot be started', { cause: timedOut() }),
      }),
    );
    expect(error.message).toBe(
      'VoiceOver cannot be started\n' +
        'Caused by: VoiceOver cannot be started\n' +
        'Caused by: spawnSync /usr/bin/osascript ETIMEDOUT',
    );
    expect(error.cause).toBeUndefined();
    expect(Object.getOwnPropertyNames(error).sort()).toEqual([
      'message',
      'stack',
    ]);
  });

  it('stops at a cause met before', () => {
    const first = new Error('first');
    const second = new Error('second', { cause: first });
    first.cause = second;
    expect(plainError(first).message).toBe('first\nCaused by: second');
  });

  it('takes a thrown value that is not an error', () => {
    expect(plainError('gone').message).toBe('gone');
  });
});

describe('screenReaderCommands', () => {
  it('reject with plain errors', async () => {
    const context = {} as BrowserCommandContext;
    await expect(
      screenReaderCommands.uniScreenReaderSettle(context),
    ).rejects.toThrow('No screen reader is running');
  });
});
