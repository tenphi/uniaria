import { describe, expect, it } from 'vitest';

import { fixture } from './tools.fixture';
import { agentTools } from './tools';

// The protocol is UI SDK's (agent bridge spec, Text is protocol too): the
// tools' names, schemas and descriptions equal the pinned version's.
describe('agentTools', () => {
  it(`equals @ui-sdk/core ${fixture.version}'s`, () => {
    const byName = (tools: readonly { name: string }[]) =>
      Object.fromEntries(tools.map((tool) => [tool.name, tool]));
    expect(byName(agentTools)).toEqual(byName(fixture.tools));
  });
});
