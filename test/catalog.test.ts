import { describe, expect, test } from "bun:test";

import {
  type CatalogListResult,
  IpcResponseError,
  MockClient,
  type NimbusClientLike,
} from "../src/index.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

const builtin = {
  kind: "builtin",
  id: "calendar",
  displayName: "Calendar",
  description: "Read events",
  category: "calendar",
  signIn: "browser",
} as const;
const catalog: CatalogListResult = {
  agents: [
    {
      name: "schedule",
      method: "agents.schedule",
      displayName: "Schedule",
      category: "planning",
      description: "Plan the day",
      roles: ["manager"],
      visible: true,
      surfaces: { external: false, fleet: true },
      params: [
        { name: "days", kind: "number", label: "Days", required: false },
        {
          name: "team",
          kind: "string",
          label: "Team",
          required: false,
          oneOf: { group: "target", arm: "team", required: true, armRequired: true },
        },
      ],
    },
  ],
  connectors: [
    builtin,
    { kind: "extension", id: "ext", category: "extension", name: null, serviceId: null },
    { kind: "user-mcp", id: "local", category: "user-mcp", name: "Local\nserver" },
  ],
  suggestedConnectors: ["calendar"],
  visibility: { basis: "packs", packs: ["team"], notes: [] },
};

describe("catalogList", () => {
  test("reads the agent parameters and all three connector kinds without sending params", async () => {
    const ipc = new FakeIpc([catalog]);
    expect(await makeClient(ipc).catalogList()).toEqual(catalog);
    expect(ipc.calls).toEqual([{ method: "catalog.list", params: undefined }]);
  });

  test("rejects a built-in connector with no signIn", async () => {
    const { signIn: _, ...missing } = builtin;
    const ipc = new FakeIpc([{ ...catalog, connectors: [missing] }]);
    await expect(makeClient(ipc).catalogList()).rejects.toBeInstanceOf(IpcResponseError);
  });

  test("keeps a new sign-in flow and category without guessing which credentials to ask for", async () => {
    const future = { ...builtin, signIn: "device", category: "new" };
    const ipc = new FakeIpc([{ ...catalog, connectors: [future] }]);
    expect((await makeClient(ipc).catalogList()).connectors).toEqual([future]);
  });

  test("skips a new kind without losing the connectors it understands", async () => {
    const ipc = new FakeIpc([
      { ...catalog, connectors: [{ kind: "future" }, ...catalog.connectors] },
    ]);
    expect(await makeClient(ipc).catalogList()).toEqual(catalog);
  });

  test("an older gateway's method error stays distinguishable from an empty catalog", async () => {
    const error = Object.assign(new Error("Method not found"), { code: -32601 });
    const ipc = new FakeIpc([Promise.reject(error)]);
    await expect(makeClient(ipc).catalogList()).rejects.toBe(error);
  });

  test("rejects a missing visibility field and a malformed parameter choice", async () => {
    const [agent] = catalog.agents;
    const ipc = new FakeIpc([
      { ...catalog, visibility: { basis: "all", packs: [] } },
      { ...catalog, agents: [{ ...agent, params: [{ ...agent?.params[0], oneOf: {} }] }] },
    ]);
    const client = makeClient(ipc);
    await expect(client.catalogList()).rejects.toBeInstanceOf(IpcResponseError);
    await expect(client.catalogList()).rejects.toThrow(/group/);
  });

  test("the mock supports an empty catalog and a supplied fixture", async () => {
    const mock: NimbusClientLike = new MockClient({ catalogList: catalog });
    expect(await mock.catalogList()).toEqual(catalog);
    expect(await new MockClient().catalogList()).toEqual({
      agents: [],
      connectors: [],
      suggestedConnectors: [],
      visibility: { basis: "all", packs: [], notes: [] },
    });
  });
});
