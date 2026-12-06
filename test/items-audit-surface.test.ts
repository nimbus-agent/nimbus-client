import { describe, expect, test } from "bun:test";

import type { EgressAppended } from "../src/egress-feed.ts";
import { MockClient } from "../src/mock-client.ts";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

// Nimbus Phase 8.5: items.resolve / items.fetch / items.reviews, audit.consentHistory, the
// egress.appended gateway event, the index.queryItems cursor and the index.searchRanked window.

const candidate = { id: "github:1", service: "github", type: "pr", title: "Fix", url: null };

describe("itemsResolveUrl", () => {
  test("sends items.resolve { url } and reads a hit", async () => {
    const ipc = new FakeIpc([
      {
        found: true,
        item: { ...candidate, url: "https://x", modified_at: 5, branch: "main" },
        matchKind: "query_stripped",
      },
    ]);
    const out = await makeClient(ipc).itemsResolveUrl("https://x?y=1");
    expect(ipc.calls[0]).toEqual({ method: "items.resolve", params: { url: "https://x?y=1" } });
    expect(out).toEqual({
      found: true,
      item: { ...candidate, url: "https://x", modified_at: 5, branch: "main" },
      matchKind: "query_stripped",
    });
  });

  test("reads every miss: not indexed, unresolvable, and ambiguous with its candidates", async () => {
    const ipc = new FakeIpc([
      { found: false, reason: "not_indexed", service: null, fetchable: true },
      { found: false, reason: "unresolvable_url", service: null, fetchable: false },
      {
        found: false,
        reason: "ambiguous",
        service: "github",
        fetchable: false,
        candidates: [candidate],
        truncated: false,
      },
    ]);
    const c = makeClient(ipc);
    expect(await c.itemsResolveUrl("a")).toEqual({
      found: false,
      reason: "not_indexed",
      service: null,
      fetchable: true,
    });
    expect((await c.itemsResolveUrl("b")).found).toBe(false);
    const amb = await c.itemsResolveUrl("c");
    expect(amb.found === false && amb.reason === "ambiguous" ? amb.candidates : null).toEqual([
      candidate,
    ]);
  });

  test("an unknown reason or match kind is an IpcResponseError", async () => {
    const ipc = new FakeIpc([
      { found: false, reason: "gone", service: null, fetchable: false },
      { found: true, item: { ...candidate, modified_at: 1 }, matchKind: "fuzzy" },
    ]);
    const c = makeClient(ipc);
    await expect(c.itemsResolveUrl("a")).rejects.toBeInstanceOf(IpcResponseError);
    await expect(c.itemsResolveUrl("b")).rejects.toBeInstanceOf(IpcResponseError);
  });
});

describe("itemsResolveRef", () => {
  test("sends the branch form as given and reads the match and candidates", async () => {
    const pr = { ...candidate, modified_at: 9, branch: "feat", number: 7, state: "open" };
    const ipc = new FakeIpc([{ found: true, match: pr, candidates: [pr] }]);
    const out = await makeClient(ipc).itemsResolveRef({
      branch: "feat",
      repo: "o/r",
      service: "github",
    });
    expect(ipc.calls[0]).toEqual({
      method: "items.resolve",
      params: { branch: "feat", repo: "o/r", service: "github" },
    });
    expect(out).toEqual({ found: true, match: pr, candidates: [pr] });
  });

  test("a CI run carries no number or state, and a miss is { found: false }", async () => {
    const run = { ...candidate, type: "ci_run", modified_at: 3 };
    const ipc = new FakeIpc([{ found: true, match: run, candidates: [run] }, { found: false }]);
    const c = makeClient(ipc);
    const hit = await c.itemsResolveRef({ branch: "main", repo: "o/r", type: "ci_run" });
    expect(hit.found ? hit.match : null).toEqual(run);
    expect(await c.itemsResolveRef({ number: 4, service: "github", repo: "o/r" })).toEqual({
      found: false,
    });
    expect(ipc.calls[1]?.params).toEqual({ number: 4, service: "github", repo: "o/r" });
  });
});

describe("itemsFetch", () => {
  test("sends items.fetch { url } and reads each outcome", async () => {
    const outcomes = [
      { status: "indexed", itemId: "github:1" },
      { status: "not_found", reason: "unauthorized" },
      { status: "unsupported_url" },
      { status: "no_targeted_fetch", service: "jira" },
      { status: "not_configured", service: "github" },
      { status: "not_configured" },
      { status: "rate_limited" },
    ];
    const ipc = new FakeIpc([...outcomes]);
    const c = makeClient(ipc);
    for (const expected of outcomes) {
      expect(await c.itemsFetch("https://x")).toEqual(expected as never);
    }
    expect(ipc.calls[0]).toEqual({ method: "items.fetch", params: { url: "https://x" } });
  });

  test("an unknown status or miss reason is an IpcResponseError", async () => {
    const ipc = new FakeIpc([{ status: "queued" }, { status: "not_found", reason: "weird" }]);
    const c = makeClient(ipc);
    await expect(c.itemsFetch("a")).rejects.toBeInstanceOf(IpcResponseError);
    await expect(c.itemsFetch("b")).rejects.toBeInstanceOf(IpcResponseError);
  });
});

describe("itemsReviews", () => {
  const entry = {
    id: "github:r1",
    authorId: "u1",
    authorName: "Ann",
    state: "approved",
    kind: null,
    path: null,
    line: null,
    inReplyTo: null,
    body: "LGTM",
    url: null,
    modifiedAt: 10,
  };

  test("sends items.reviews { id } and reads both lists", async () => {
    const found = {
      found: true,
      pr: { id: "github:1", service: "github", title: "Fix", url: "https://x" },
      reviews: [entry],
      reviewsTruncated: false,
      comments: [{ ...entry, id: "github:c1", state: null, kind: "line", path: "a.ts", line: 3 }],
      truncated: true,
    };
    const ipc = new FakeIpc([found, { found: false }]);
    const c = makeClient(ipc);
    expect(await c.itemsReviews("github:1")).toEqual(found as never);
    expect(ipc.calls[0]).toEqual({ method: "items.reviews", params: { id: "github:1" } });
    expect(await c.itemsReviews("github:2")).toEqual({ found: false });
  });

  test("a malformed entry is an IpcResponseError", async () => {
    const ipc = new FakeIpc([
      {
        found: true,
        pr: { id: "p", service: "github", title: "t", url: null },
        reviews: [{ ...entry, line: "3" }],
        reviewsTruncated: false,
        comments: [],
        truncated: false,
      },
    ]);
    await expect(makeClient(ipc).itemsReviews("p")).rejects.toBeInstanceOf(IpcResponseError);
  });
});

describe("auditConsentHistory", () => {
  test("sends only the given params and reads a page", async () => {
    const ipc = new FakeIpc([
      {
        decisions: [
          {
            auditId: 9,
            actionType: "github.pr.merge",
            decision: "approved",
            answerSource: "human",
            timestamp: 100,
          },
          {
            auditId: 8,
            actionType: "x",
            decision: "standing_approved",
            answerSource: null,
            timestamp: 90,
          },
        ],
        hasMore: true,
        nextCursor: { id: 8 },
      },
    ]);
    const out = await makeClient(ipc).auditConsentHistory({
      cursor: { id: 10 },
      limit: 2,
      decision: "approved",
    });
    expect(ipc.calls[0]?.method).toBe("audit.consentHistory");
    // undefined keys vanish on the wire (JSON), so the gateway's unknown-key check never sees them.
    expect(JSON.parse(JSON.stringify(ipc.calls[0]?.params))).toEqual({
      cursor: { id: 10 },
      limit: 2,
      decision: "approved",
    });
    expect(out.hasMore).toBe(true);
    expect(out.nextCursor).toEqual({ id: 8 });
    expect(out.decisions.map((d) => d.answerSource)).toEqual(["human", null]);
  });

  test("an answer source this client does not know reads as null", async () => {
    const ipc = new FakeIpc([
      {
        decisions: [
          {
            auditId: 1,
            actionType: "x",
            decision: "rejected",
            answerSource: "future",
            timestamp: 1,
          },
        ],
        hasMore: false,
        nextCursor: null,
      },
    ]);
    expect((await makeClient(ipc).auditConsentHistory()).decisions[0]?.answerSource).toBeNull();
  });

  test("a cursor that disagrees with hasMore, or an unknown decision, is an IpcResponseError", async () => {
    const ipc = new FakeIpc([
      { decisions: [], hasMore: true, nextCursor: null },
      {
        decisions: [
          { auditId: 1, actionType: "x", decision: "maybe", answerSource: null, timestamp: 1 },
        ],
        hasMore: false,
        nextCursor: null,
      },
    ]);
    const c = makeClient(ipc);
    await expect(c.auditConsentHistory()).rejects.toBeInstanceOf(IpcResponseError);
    await expect(c.auditConsentHistory()).rejects.toBeInstanceOf(IpcResponseError);
  });
});

describe("subscribeEgressAppended", () => {
  test("delivers egress.appended and ignores other gateway events and malformed ones", () => {
    const ipc = new FakeIpc();
    const seen: EgressAppended[] = [];
    const sub = makeClient(ipc).subscribeEgressAppended((ev) => seen.push(ev));
    ipc.emit("gateway.event", { kind: "sync.completed", ts: 1, payload: {} });
    for (const bad of [
      null,
      { kind: "egress.appended", ts: 1, payload: null },
      { kind: "egress.appended", ts: 1, payload: { headId: "3", rowCount: 3 } },
      { kind: "egress.appended", ts: 1, payload: { headId: -1, rowCount: 3 } },
      { kind: "egress.appended", ts: "now", payload: { headId: 3, rowCount: 3 } },
    ]) {
      ipc.emit("gateway.event", bad);
    }
    ipc.emit("gateway.event", {
      kind: "egress.appended",
      ts: 7,
      payload: { headId: 3, rowCount: 40 },
    });
    expect(seen).toEqual([{ headId: 3, rowCount: 40, ts: 7 }]);
    sub.dispose();
    ipc.emit("gateway.event", {
      kind: "egress.appended",
      ts: 8,
      payload: { headId: 4, rowCount: 41 },
    });
    expect(seen).toHaveLength(1);
  });
});

describe("queryItems cursor", () => {
  const item = {
    id: "1",
    indexPrimaryKey: "github:1",
    service: "github",
    itemType: "pr",
    name: "n",
  };

  test("sends the cursor and reads hasMore and nextCursor", async () => {
    const next = { modifiedAt: 5, indexPrimaryKey: "github:1" };
    const ipc = new FakeIpc([
      { items: [item], meta: { limit: 1, total: 1 }, hasMore: true, nextCursor: next },
    ]);
    const out = await makeClient(ipc).queryItems({
      limit: 1,
      cursor: { modifiedAt: 9, indexPrimaryKey: "github:2" },
    });
    expect(ipc.calls[0]?.params).toMatchObject({
      cursor: {
        modifiedAt: 9,
        indexPrimaryKey: "github:2",
      },
    });
    expect(out.hasMore).toBe(true);
    expect(out.nextCursor).toEqual(next);
  });

  test("an older gateway's page has neither field", async () => {
    const ipc = new FakeIpc([{ items: [], meta: { limit: 50, total: 0 } }]);
    const out = await makeClient(ipc).queryItems({});
    expect("hasMore" in out).toBe(false);
    expect("nextCursor" in out).toBe(false);
  });

  test("hasMore without a cursor is an IpcResponseError", async () => {
    const ipc = new FakeIpc([
      { items: [], meta: { limit: 1, total: 0 }, hasMore: true, nextCursor: null },
    ]);
    await expect(makeClient(ipc).queryItems({})).rejects.toBeInstanceOf(IpcResponseError);
  });
});

describe("searchRanked window", () => {
  const hit = (id: string, modifiedAt?: number) => ({
    id,
    service: "github",
    itemType: "pr",
    name: id,
    score: 1,
    indexPrimaryKey: `github:${id}`,
    indexedType: "pr",
    ...(modifiedAt === undefined ? {} : { modifiedAt }),
  });

  test("sends sinceMs and untilMs, from both methods", async () => {
    const ipc = new FakeIpc([[], { items: [], retrieval: { vectorRanked: true }, notes: [] }]);
    const c = makeClient(ipc);
    await c.searchRanked({ name: "x", sinceMs: 10, untilMs: 20 });
    await c.searchRankedWithRetrieval({ sinceMs: 10 });
    expect(ipc.calls[0]?.params).toMatchObject({ sinceMs: 10, untilMs: 20 });
    expect(ipc.calls[1]?.params).toMatchObject({ sinceMs: 10, envelope: true });
  });

  test("drops hits outside the window, as an older gateway that ignores it would return them", async () => {
    const answer = [hit("early", 5), hit("in", 15), hit("late", 25), hit("undated")];
    const ipc = new FakeIpc([
      answer,
      { items: answer, retrieval: { vectorRanked: true }, notes: [] },
      answer,
    ]);
    const c = makeClient(ipc);
    expect((await c.searchRanked({ sinceMs: 10, untilMs: 20 })).map((i) => i.id)).toEqual(["in"]);
    const env = await c.searchRankedWithRetrieval({ sinceMs: 10 });
    expect(env.items.map((i) => i.id)).toEqual(["in", "late"]);
    // No window: nothing is dropped, undated hits included.
    expect(await c.searchRanked({})).toHaveLength(4);
  });
});

describe("MockClient defaults", () => {
  test("every new member answers a sensible empty value", async () => {
    const m = new MockClient();
    expect(await m.auditConsentHistory()).toEqual({
      decisions: [],
      hasMore: false,
      nextCursor: null,
    });
    expect((await m.itemsResolveUrl("x")).found).toBe(false);
    expect(await m.itemsResolveRef({ number: 1, service: "github", repo: "o/r" })).toEqual({
      found: false,
    });
    expect(await m.itemsFetch("x")).toEqual({ status: "unsupported_url" });
    expect(await m.itemsReviews("x")).toEqual({ found: false });
    m.subscribeEgressAppended(() => undefined).dispose();
  });
});
