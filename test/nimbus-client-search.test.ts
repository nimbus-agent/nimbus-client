// Index queries and ranked search through the client.

import { describe, expect, test } from "bun:test";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

describe("NimbusClient method dispatch", () => {
  test("queryItems forwards all filter params", async () => {
    const ipc = new FakeIpc([{ items: [], meta: { limit: 0, total: 0 } }]);
    await makeClient(ipc).queryItems({ services: ["github"], types: ["pr"], limit: 5 });
    expect(ipc.calls[0]).toMatchObject({ method: "index.queryItems" });
    const params = ipc.calls[0]?.params as Record<string, unknown>;
    expect(params["services"]).toEqual(["github"]);
  });

  test("searchRanked routes to index.searchRanked and returns the rows", async () => {
    // A RankedSearchItem is a NimbusItem plus ranking fields, so the base item
    // fields are required. They were absent while tests went untypechecked;
    // validateRankedItems casts, so only the compiler could have caught it.
    const row = {
      id: "x",
      service: "drive",
      itemType: "file",
      name: "x",
      score: 1,
      indexPrimaryKey: "pk-x",
      indexedType: "file",
    };
    const ipc = new FakeIpc([[row]]);
    const out = await makeClient(ipc).searchRanked({
      name: "plan",
      service: "drive",
      itemType: "file",
      limit: 5,
      semantic: false,
      contextChunks: 1,
    });
    expect(ipc.calls[0]?.method).toBe("index.searchRanked");
    expect(ipc.calls[0]?.params).toMatchObject({
      name: "plan",
      service: "drive",
      itemType: "file",
      limit: 5,
      semantic: false,
      contextChunks: 1,
    });
    expect(out).toEqual([row]);
  });

  describe("searchRankedWithRetrieval (nimbus-client#86)", () => {
    const row = {
      id: "x",
      service: "drive",
      itemType: "file",
      name: "x",
      score: 1,
      indexPrimaryKey: "pk-x",
      indexedType: "file",
    };

    test("sends envelope: true with the same params and returns items + retrieval + notes", async () => {
      const retrieval = {
        vectorRanked: false,
        reason: "timeout",
        partial: null,
        backfill: { done: 8400, total: 51600 },
      };
      const notes = ["semantic ranking unavailable (the query embedding timed out)"];
      const ipc = new FakeIpc([{ items: [row], retrieval, notes }]);
      const out = await makeClient(ipc).searchRankedWithRetrieval({ name: "plan", limit: 5 });
      expect(ipc.calls[0]?.method).toBe("index.searchRanked");
      expect(ipc.calls[0]?.params).toMatchObject({ name: "plan", limit: 5, envelope: true });
      expect(out).toEqual({ items: [row], retrieval, notes });
    });

    test("an older Gateway that ignores the flag answers a bare array: retrieval is unknown, not complete", async () => {
      const ipc = new FakeIpc([[row]]);
      const out = await makeClient(ipc).searchRankedWithRetrieval({ name: "plan" });
      expect(out).toEqual({ items: [row], retrieval: null, notes: [] });
    });

    test("an envelope that omits the optional retrieval fields and notes reads them as null and []", async () => {
      // Only `vectorRanked` is required. A Gateway that sends nothing else must
      // still have its results accepted, not the whole response rejected.
      const ipc = new FakeIpc([{ items: [row], retrieval: { vectorRanked: true } }]);
      const out = await makeClient(ipc).searchRankedWithRetrieval({ name: "plan" });
      expect(out).toEqual({
        items: [row],
        retrieval: { vectorRanked: true, reason: null, partial: null, backfill: null },
        notes: [],
      });
    });

    test("an unrecognised reason from a newer Gateway still validates", async () => {
      const retrieval = {
        vectorRanked: false,
        reason: "some_future_reason",
        partial: null,
        backfill: null,
      };
      const ipc = new FakeIpc([{ items: [], retrieval, notes: [] }]);
      const out = await makeClient(ipc).searchRankedWithRetrieval();
      expect(out.retrieval?.reason).toBe("some_future_reason");
    });

    test("a malformed envelope is rejected at the boundary", async () => {
      const bad = [
        { items: [row], retrieval: { vectorRanked: "yes" }, notes: [] },
        {
          items: [row],
          retrieval: { vectorRanked: true, backfill: { done: "1", total: 2 } },
          notes: [],
        },
        { items: [row], retrieval: { vectorRanked: true }, notes: [42] },
        { items: "not-an-array", retrieval: { vectorRanked: true }, notes: [] },
      ];
      for (const response of bad) {
        const ipc = new FakeIpc([response]);
        await expect(makeClient(ipc).searchRankedWithRetrieval()).rejects.toBeInstanceOf(
          IpcResponseError,
        );
      }
    });

    test("searchRanked itself is unchanged: it never sends the envelope flag", async () => {
      const ipc = new FakeIpc([[row]]);
      await makeClient(ipc).searchRanked({ name: "plan" });
      expect(ipc.calls[0]?.params).not.toHaveProperty("envelope");
    });
  });

  test("searchRanked tolerates being called with no params", async () => {
    const ipc = new FakeIpc([[]]);
    const out = await makeClient(ipc).searchRanked();
    expect(ipc.calls[0]?.method).toBe("index.searchRanked");
    expect(out).toEqual([]);
  });
});

describe("queryItems result validation", () => {
  test("returns the gateway's camelCase item verbatim", async () => {
    const ipc = new FakeIpc([
      {
        items: [
          {
            id: "run-1",
            indexPrimaryKey: "github:run-1",
            service: "github",
            itemType: "ci_run",
            name: "nightly build",
            modifiedAt: 1_700_000_000_000,
            createdAt: 1_600_000_000_000,
            url: "https://example.test/r/1",
            mimeType: "application/json",
            sizeBytes: 12,
            parentId: "github:wf-9",
          },
        ],
        meta: { limit: 50, total: 1 },
      },
    ]);

    const { items, meta } = await makeClient(ipc).queryItems({ limit: 50 });

    expect(items[0]).toEqual({
      id: "run-1",
      indexPrimaryKey: "github:run-1",
      service: "github",
      itemType: "ci_run",
      name: "nightly build",
      mimeType: "application/json",
      sizeBytes: 12,
      createdAt: 1_600_000_000_000,
      modifiedAt: 1_700_000_000_000,
      url: "https://example.test/r/1",
      parentId: "github:wf-9",
    });
    expect(meta).toEqual({ limit: 50, total: 1 });
  });

  test("omits optional fields the item does not carry", async () => {
    const ipc = new FakeIpc([
      {
        items: [{ id: "x1", indexPrimaryKey: "x:x1", service: "x", itemType: "file", name: "n" }],
        meta: { limit: 1, total: 1 },
      },
    ]);
    const { items } = await makeClient(ipc).queryItems({});
    expect(items[0]).toEqual({
      id: "x1",
      indexPrimaryKey: "x:x1",
      service: "x",
      itemType: "file",
      name: "n",
    });
  });

  test("preserves an item type this client version does not know", async () => {
    const ipc = new FakeIpc([
      {
        items: [
          { id: "x1", indexPrimaryKey: "x:x1", service: "x", itemType: "dora_metric", name: "n" },
        ],
        meta: { limit: 1, total: 1 },
      },
    ]);
    const { items } = await makeClient(ipc).queryItems({});
    expect(items[0]?.itemType).toBe("dora_metric");
  });

  test("throws IpcResponseError when items is not an array", async () => {
    const ipc = new FakeIpc([{ items: "nope", meta: { limit: 0, total: 0 } }]);
    await expect(makeClient(ipc).queryItems({})).rejects.toBeInstanceOf(IpcResponseError);
  });

  test("throws IpcResponseError when indexPrimaryKey is missing", async () => {
    const ipc = new FakeIpc([
      {
        items: [{ id: "x1", service: "x", itemType: "file", name: "n" }],
        meta: { limit: 1, total: 1 },
      },
    ]);
    await expect(makeClient(ipc).queryItems({})).rejects.toBeInstanceOf(IpcResponseError);
  });

  test("throws IpcResponseError on a snake_case row from an old gateway", async () => {
    // Version skew: client 0.6.0 against a pre-Task-2 gateway. Failing loudly
    // is intended — the alternative is silently undefined fields.
    const ipc = new FakeIpc([
      {
        items: [{ id: "github:run-1", service: "github", type: "ci_run", title: "nightly" }],
        meta: { limit: 1, total: 1 },
      },
    ]);
    await expect(makeClient(ipc).queryItems({})).rejects.toBeInstanceOf(IpcResponseError);
  });
});
