import { agentTools as uiSdkTools } from '@ui-sdk/core/agent';
import uiSdkPackage from '@ui-sdk/core/package.json' with { type: 'json' };
import { describe, expect, it } from 'vitest';

import { agentTools } from './tools';

// The protocol is UI SDK's (agent bridge spec, Text is protocol too): the
// tools' names, schemas and descriptions equal those of the version the
// bridge pins, read from its package.
describe('agentTools', () => {
  it(`equals @ui-sdk/core ${uiSdkPackage.version}'s`, () => {
    const byName = (tools: readonly { name: string }[]) =>
      Object.fromEntries(tools.map((tool) => [tool.name, tool]));
    expect(byName(agentTools)).toEqual(byName(uiSdkTools));
  });
});
