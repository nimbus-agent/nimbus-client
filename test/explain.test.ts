import { describe, expect, test } from "bun:test";

import { validateAskExplainLast } from "../src/explain.ts";
import { MockClient } from "../src/mock-client.ts";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

type Rec = Record<string, unknown>;
const M = "ask.explainLast";

const probe = (): Rec => ({
  searchTerms: "deploy",
  primaryRetrieval: { vectorRanked: true, reason: null, partial: null, backfill: null, notes: [] },
  fallbackTermFired: "deploy",
  truncation: { shown: 1, total: 9, atLeast: true },
  pool: [
    {
      sourceId: "github:1",
      service: "github",
      indexedType: "pr",
      title: "Deploy pay",
      modifiedAt: 5,
      score: 0.4,
      matchScore: 0.3,
      recencyComponent: 0.1,
      servicePriorityComponent: 0,
      scoringFormula: "hybrid_rrf",
      pass: { kind: "quoted", query: "deploy" },
      outcome: "shown",
    },
    {
      sourceId: "github:2",
      service: "github",
      indexedType: "repo",
      title: "acme/pay",
      pass: { kind: "repo-slug", slug: "acme/pay" },
      outcome: "cut: over cap",
    },
  ],
  discardedTail: [{ service: "github", type: "pr", count: 3 }],
});

const base = (): Rec => ({
  askedAt: 1,
  durationMs: 2,
  question: "what shipped?",
  source: "local",
  persona: "default",
  modelRoute: { provider: "ollama", model: "x", isLocal: true, fallbackFrom: "y" },
  classifier: {
    called: true,
    intent: "ask",
    confidence: 0.9,
    entities: { a: "b" },
    destination: "d",
  },
  fallbackFromLocalRouter: { error: "down" },
  stepBudgetExhausted: { cap: 8, used: 8 },
});

const call = (): Rec => ({
  toolId: "searchLocalIndex",
  service: "nimbus",
  status: "ok",
  durationMs: 3,
  paramsJson: null,
  ranking: {
    totalMatches: 4,
    itemsInWindow: 2,
    sourceSummary: [{ service: "github", type: "pr", count: 2 }],
  },
});

const routes: Record<string, () => Rec> = {
  empty_index: () => ({ ...base(), route: "empty_index" }),
  local_context: () => ({ ...base(), route: "local_context", ...probe() }),
  agent_tools: () => ({
    ...base(),
    route: "agent_tools",
    toolCalls: [call()],
    localContextAlsoGiven: probe(),
  }),
  plan_dispatch: () => ({ ...base(), route: "plan_dispatch", plan: "p" }),
  failed: () => ({ ...base(), route: "failed", stage: "model", error: "e", plan: "p" }),
};

const read = (r: Rec): unknown => validateAskExplainLast(M, { record: r });

/** Every path to a present value, so each can be broken in turn. */
function paths(v: unknown, at: (string | number)[] = []): (string | number)[][] {
  if (typeof v !== "object" || v === null) return [at];
  const kids = Object.entries(v).flatMap(([k, x]) =>
    paths(x, [...at, Array.isArray(v) ? Number(k) : k]),
  );
  return at.length === 0 ? kids : [at, ...kids];
}

function broken(r: Rec, path: (string | number)[]): Rec {
  let cur = r;
  for (const k of path.slice(0, -1)) cur = cur[k] as Rec;
  cur[path[path.length - 1] as string] = Symbol("bad");
  return r;
}

describe("validateAskExplainLast", () => {
  for (const [name, make] of Object.entries(routes)) {
    test(`${name}: accepts the record unchanged`, () => {
      expect(read(make())).toEqual({ record: make() });
    });

    test(`${name}: refuses a mistyped value at every typed path`, () => {
      // The retrieval's `reason`, `partial` and `backfill` are passed through untyped.
      const untyped = new Set(["reason", "partial", "backfill"]);
      const all = paths(make()).filter((p) => !untyped.has(String(p[p.length - 1])));
      expect(all.length).toBeGreaterThan(15);
      for (const p of all) {
        const run = () => read(broken(make(), p));
        expect(run, p.join(".")).toThrow(IpcResponseError);
      }
    });
  }

  test("refuses a known route without its own fields", () => {
    for (const route of ["local_context", "agent_tools", "plan_dispatch", "failed"]) {
      expect(() => read({ ...base(), route }), route).toThrow(IpcResponseError);
    }
  });

  test("accepts the smallest record, an uncalled classifier and an older probe", () => {
    const small: Rec = {
      askedAt: 1,
      durationMs: 2,
      question: "q",
      source: "chatops",
      persona: "p",
      classifier: { called: false, reason: "chatops" },
      route: "empty_index",
    };
    expect(read(small)).toEqual({ record: small });
    const { primaryRetrieval: _r, fallbackTermFired: _f, ...older } = probe();
    const rec = { ...small, route: "local_context", ...older };
    expect(read(rec)).toEqual({ record: rec });
  });

  test("keeps the common fields of a route it does not know", () => {
    expect(read({ ...base(), route: "new_route", plan: 5 })).toEqual({
      record: { ...base(), route: "new_route" },
    });
  });

  test("answers no record with its reason", () => {
    const none = { record: null, reason: "no_ask_since_start" };
    expect(validateAskExplainLast(M, none)).toEqual(none);
    expect(() => validateAskExplainLast(M, { record: null })).toThrow(IpcResponseError);
    expect(() => validateAskExplainLast(M, {})).toThrow(IpcResponseError);
  });
});

test("askExplainLast sends null params", async () => {
  const ipc = new FakeIpc([{ record: null, reason: "no_ask_since_start" }]);
  expect(await makeClient(ipc).askExplainLast()).toEqual({
    record: null,
    reason: "no_ask_since_start",
  });
  expect(ipc.calls).toEqual([{ method: M, params: null }]);
});

test("the mock answers its default and its fixture", async () => {
  const none = { record: null, reason: "no_ask_since_start" };
  expect(await new MockClient().askExplainLast()).toEqual(none);
  const fixture = { record: null, reason: "other" };
  expect(await new MockClient({ askExplainLast: fixture }).askExplainLast()).toBe(fixture);
});

test("askExplainLast refuses a malformed reply", async () => {
  const c = makeClient(new FakeIpc([{ record: null }]));
  await expect(c.askExplainLast()).rejects.toThrow(IpcResponseError);
});
