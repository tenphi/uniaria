import { EventEmitter } from 'node:events';

import { describe, expect, it } from 'vitest';

import {
  hearNvda,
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
