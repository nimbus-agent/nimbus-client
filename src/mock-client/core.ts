/**
 * The base of the mock's chain of domain classes, mirroring `../nimbus-client/core.ts`: the fixtures,
 * the declared kind and `close`. Each domain's doubles are in the file named after the client's.
 */

import type { DeclaredClientKind } from "../client-kind.js";
import type { MockClientFixtures } from "./fixtures.js";

let readFixtures: (client: MockCore) => MockClientFixtures;

/** The fixtures behind `client`. A function, not a member, so that no consumer can reach them. */
export function fixturesOf(client: MockCore): MockClientFixtures {
  return readFixtures(client);
}

export class MockCore {
  private readonly fixtures: MockClientFixtures;

  static {
    readFixtures = (client) => client.fixtures;
  }

  constructor(fixtures: MockClientFixtures = {}) {
    this.fixtures = fixtures;
  }

  get declaredKind(): DeclaredClientKind | undefined {
    return fixturesOf(this).declaredKind;
  }

  async close(): Promise<void> {
    /* noop */
  }
}
