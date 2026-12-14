import { describe, expect, test } from "bun:test";
import { AGENT_KIND, type AgentBrief, BRIEF_GUARDS } from "@nimbus-dev/sdk";

import { SUPPORTED_AGENT_NAMES, type SupportedAgentName } from "../src/agents.ts";
import { MockClient, type MockClientFixtures } from "../src/mock-client.ts";
import type { NimbusClientLike } from "../src/nimbus-client.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";
import golden from "./fixtures/agent-briefs.json" with { type: "json" };

/**
 * Proves every `agentsX` method dispatches to its OWN agent, on both the real
 * client and `MockClient`.
 *
 * This is the one mistake the type system cannot be relied on to catch in
 * isolation: `runAgent<A>(agent, params)` is generic, and several agents share a
 * parameter shape — `ghost` and `conflicts` are both `{ file, namespace?,
 * namespaces? }`. So `agentsGhost` delegating to `runAgent("conflicts", …)`
 * type-checks at the call site; only the `implements NimbusClientLike` clause
 * catches it, and only because the brief types differ structurally.
 *
 * Briefs come from the conformance fixture rather than being written here, so
 * these assertions run against payloads real gateway code emitted.
 */

const fixtures = golden as Record<
  SupportedAgentName,
  { sessionId: string; brief: string; findings: AgentBrief }
>;

/** Minimal valid params per agent, matching the gateway's own validators. */
const PARAMS = {
  expert: { topicOrFile: "src/x.ts" },
  impact: { fileOrPrUrl: "src/x.ts" },
  catchup: {},
  ghost: { file: "src/x.ts" },
  conflicts: { file: "src/x.ts" },
  huddle: {},
  janitor: { resourceRef: "repo:acme/x#branch/wip" },
  preflight: { ref: "HEAD", namespace: "payments" },
  why: { ref: "src/x.ts:42" },
  ownership: { path: "src/x.ts" },
  decisions: { sinceMs: 86_400_000, minConfidence: 0.5, explain: true, limit: 10 },
  glossary: { term: "SLO", limit: 5 },
  changelog: { sinceMs: 86_400_000, service: "payments" },
  premortem: { epicRef: "PAY-1", services: ["payments"] },
  oncall: { incidentId: "pagerduty:P1", sinceMs: 3_600_000 },
  standup: { sinceMs: 86_400_000 },
  negotiate: { sinceMs: 86_400_000, personId: "person_1" },
  excellence: { team: "@acme/payments", windowDays: 14 },
} as const;

/** Invoke each public method by name, so a mis-wired delegation shows up here. */
const CALL: Record<SupportedAgentName, (c: NimbusClientLike) => Promise<AgentBrief>> = {
  expert: (c) => c.agentsExpert(PARAMS.expert),
  impact: (c) => c.agentsImpact(PARAMS.impact),
  catchup: (c) => c.agentsCatchup(PARAMS.catchup),
  ghost: (c) => c.agentsGhost(PARAMS.ghost),
  conflicts: (c) => c.agentsConflicts(PARAMS.conflicts),
  huddle: (c) => c.agentsHuddle(PARAMS.huddle),
  janitor: (c) => c.agentsJanitor(PARAMS.janitor),
  preflight: (c) => c.agentsPreflight(PARAMS.preflight),
  why: (c) => c.agentsWhy(PARAMS.why),
  ownership: (c) => c.agentsOwnership(PARAMS.ownership),
  decisions: (c) => c.agentsDecisions(PARAMS.decisions),
  glossary: (c) => c.agentsGlossary(PARAMS.glossary),
  changelog: (c) => c.agentsChangelog(PARAMS.changelog),
  premortem: (c) =>
    c.agentsPremortem({ ...PARAMS.premortem, services: [...PARAMS.premortem.services] }),
  oncall: (c) => c.agentsOncall(PARAMS.oncall),
  standup: (c) => c.agentsStandup(PARAMS.standup),
  negotiate: (c) => c.agentsNegotiate(PARAMS.negotiate),
  excellence: (c) => c.agentsExcellence(PARAMS.excellence),
};

describe("every agentsX method dispatches to its own agent", () => {
  for (const agent of SUPPORTED_AGENT_NAMES) {
    describe(agent, () => {
      test("calls agents.<name> and resolves that agent's brief", async () => {
        const sessionId = `sess-${agent}`;
        const ipc = new FakeIpc([{ sessionId }]);
        const client = makeClient(ipc);

        const pending = CALL[agent](client);
        // Emitted before the RPC response is observed, so it lands in the buffer —
        // the same path the correlator tests cover.
        ipc.emit(`${agent}.briefReady`, { ...fixtures[agent], sessionId });

        const findings = await pending;

        // The params reach the wire exactly as passed: nothing renamed, dropped or defaulted.
        expect(ipc.calls).toEqual([{ method: `agents.${agent}`, params: PARAMS[agent] }]);
        expect(findings.kind).toBe(AGENT_KIND[agent]);
        // What resolved is the fixture's brief, which the SDK guard accepted on the way in.
        expect(BRIEF_GUARDS[agent](findings)).toBe(true);
        expect(findings).toEqual(fixtures[agent].findings);
      });

      test("a brief from a DIFFERENT agent is not accepted", async () => {
        const other = agent === "expert" ? "impact" : "expert";
        const sessionId = `sess-${agent}`;
        const ipc = new FakeIpc([{ sessionId }]);
        const client = makeClient(ipc);

        const pending = CALL[agent](client);
        // Right session, wrong agent's payload: the guard must reject it, so the
        // call times out rather than resolving with another agent's brief.
        ipc.emit(`${agent}.briefReady`, { ...fixtures[other], sessionId });
        ipc.emit(`${agent}.briefError`, { sessionId, error: "guard rejected the payload" });

        await expect(pending).rejects.toThrow("guard rejected the payload");
      });

      test("MockClient returns the fixture configured for that agent", async () => {
        const mock = new MockClient({ agentBriefs: { [agent]: fixtures[agent].findings } });
        const findings = await CALL[agent](mock);
        expect(findings.kind).toBe(AGENT_KIND[agent]);
      });

      test("MockClient rejects naming the agent whose fixture is missing", async () => {
        const mock = new MockClient({});
        await expect(CALL[agent](mock)).rejects.toThrow(`agentBriefs.${agent}`);
      });
    });
  }

  test("MockClient's own methods take the same timeout options as NimbusClient", async () => {
    // Typed as the concrete class, not NimbusClientLike: `implements` does not give a concrete
    // method the interface's optional parameter, so a missing `_o` only shows up here (typecheck).
    const mock: MockClient = new MockClient({
      agentBriefs: Object.fromEntries(
        SUPPORTED_AGENT_NAMES.map((a) => [a, fixtures[a].findings]),
      ) as NonNullable<MockClientFixtures["agentBriefs"]>,
    });
    const o = { timeoutMs: 1_000 };
    const withOptions: Record<SupportedAgentName, () => Promise<AgentBrief>> = {
      expert: () => mock.agentsExpert(PARAMS.expert, o),
      impact: () => mock.agentsImpact(PARAMS.impact, o),
      catchup: () => mock.agentsCatchup(PARAMS.catchup, o),
      ghost: () => mock.agentsGhost(PARAMS.ghost, o),
      conflicts: () => mock.agentsConflicts(PARAMS.conflicts, o),
      huddle: () => mock.agentsHuddle(PARAMS.huddle, o),
      janitor: () => mock.agentsJanitor(PARAMS.janitor, o),
      preflight: () => mock.agentsPreflight(PARAMS.preflight, o),
      why: () => mock.agentsWhy(PARAMS.why, o),
      ownership: () => mock.agentsOwnership(PARAMS.ownership, o),
      decisions: () => mock.agentsDecisions(PARAMS.decisions, o),
      glossary: () => mock.agentsGlossary(PARAMS.glossary, o),
      changelog: () => mock.agentsChangelog(PARAMS.changelog, o),
      premortem: () =>
        mock.agentsPremortem({ ...PARAMS.premortem, services: [...PARAMS.premortem.services] }, o),
      oncall: () => mock.agentsOncall(PARAMS.oncall, o),
      standup: () => mock.agentsStandup(PARAMS.standup, o),
      negotiate: () => mock.agentsNegotiate(PARAMS.negotiate, o),
      excellence: () => mock.agentsExcellence(PARAMS.excellence, o),
    };
    for (const agent of SUPPORTED_AGENT_NAMES) {
      expect((await withOptions[agent]()).kind).toBe(AGENT_KIND[agent]);
    }
  });

  test("the agents whose params are optional send {} when called with none", async () => {
    // These agents are callable with no argument at all. An omitted argument must reach the wire
    // as {}, exactly what a caller passing {} sends: `IPCClient.call` drops an undefined `params`
    // member entirely, and `standup`, `oncall`, `negotiate` and `excellence` refuse a missing
    // payload outright.
    const noArg = {
      catchup: (c: NimbusClientLike) => c.agentsCatchup(),
      huddle: (c: NimbusClientLike) => c.agentsHuddle(),
      ownership: (c: NimbusClientLike) => c.agentsOwnership(),
      decisions: (c: NimbusClientLike) => c.agentsDecisions(),
      glossary: (c: NimbusClientLike) => c.agentsGlossary(),
      changelog: (c: NimbusClientLike) => c.agentsChangelog(),
      oncall: (c: NimbusClientLike) => c.agentsOncall(),
      standup: (c: NimbusClientLike) => c.agentsStandup(),
      negotiate: (c: NimbusClientLike) => c.agentsNegotiate(),
      excellence: (c: NimbusClientLike) => c.agentsExcellence(),
    } as const;
    for (const agent of Object.keys(noArg) as (keyof typeof noArg)[]) {
      const sessionId = `sess-${agent}-noarg`;
      const ipc = new FakeIpc([{ sessionId }]);
      const pending = noArg[agent](makeClient(ipc));
      ipc.emit(`${agent}.briefReady`, { ...fixtures[agent], sessionId });

      expect((await pending).kind).toBe(AGENT_KIND[agent]);
      expect(ipc.calls).toEqual([{ method: `agents.${agent}`, params: {} }]);
    }
  });

  test("MockClient.subscribeAgentBrief is an inert disposable", () => {
    const sub = new MockClient({}).subscribeAgentBrief("expert", () => {
      throw new Error("mock must never invoke the handler");
    });
    expect(() => sub.dispose()).not.toThrow();
  });
});
