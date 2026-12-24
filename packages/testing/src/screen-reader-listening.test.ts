import { EventEmitter } from 'node:events';

import { describe, expect, it } from 'vitest';

import {
  hearNvda,
  inOrder,
  listenToNvda,
  listenToVoiceOver,
} from './screen-reader-listening';

describe('hearNvda', () => {
  /** Guidepup's client: it emits what NVDA says from inside the class. */
  function nvda() {
    class Client extends EventEmitter {
      say(phrase: string) {
        this.emit('speak', phrase);
      }
    }
    const phrases: string[] = [];
    hearNvda(Client.prototype, (phrase) => phrases.push(phrase));
    return { client: new Client(), phrases };
  }

  it('hears every phrase, and Guidepup still gets it', () => {
    const { client, phrases } = nvda();
    const recorded: string[] = [];
    client.on('speak', (phrase: string) => recorded.push(phrase));
    client.say('Saved');
    client.say('');
    client.emit('cancel');
    expect(phrases).toEqual(['Saved']);
    expect(recorded).toEqual(['Saved', '']);
  });

  it('gives each phrase once, from the moment it listens', async () => {
    const { client, phrases } = nvda();
    client.say('before');
    const listening = listenToNvda(phrases);
    expect(await listening.heard()).toEqual([]);
    client.say('Message deleted');
    client.say('Undo available, press F8');
    expect(await listening.heard()).toEqual([
      'Message deleted',
      'Undo available, press F8',
    ]);
    expect(await listening.heard()).toEqual([]);
  });
});

describe('inOrder', () => {
  it('puts what was heard after a key between that key and the next', () => {
    const heard = [
      { at: 0, phrase: 'Saved' },
      { at: 1, phrase: 'New file, 1 of 6' },
      { at: 3, phrase: 'Print, 5 of 6' },
    ];
    const log = ['Search commands, edit', 'the focus, asked for', 'New folder'];
    expect(inOrder(log, 0, new Set([1]), heard)).toEqual([
      'Saved',
      'Search commands, edit',
      'New file, 1 of 6',
      'New folder',
      'Print, 5 of 6',
    ]);
  });

  it('leaves out what was given before', () => {
    expect(
      inOrder(['before'], 1, new Set(), [{ at: 1, phrase: 'New file' }]),
    ).toEqual(['New file']);
  });
});

describe('listenToVoiceOver', () => {
  it('leaves out what it said before', async () => {
    let last = 'Field edit text';
    const listening = listenToVoiceOver(
      {
        async capture(action) {
          await action();
          return { spokenPhrase: last };
        },
      },
      'Email. Field edit text',
    );
    expect(await listening.heard()).toEqual([]);
    last = 'Saved';
    expect(await listening.heard()).toEqual(['Saved']);
    expect(await listening.heard()).toEqual([]);
  });
});
