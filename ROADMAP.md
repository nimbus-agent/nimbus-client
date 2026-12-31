# nimbus-client — Roadmap

`@nimbus-dev/client` — the typed JSON-RPC IPC wrapper every Nimbus client
consumes to talk to the local gateway.

How the repositories fit together is described at org level in
**[ECOSYSTEM.md](https://github.com/nimbus-agent/.github/blob/main/ECOSYSTEM.md)**
(`nimbus-agent/.github`) — a **live** document, not a closed record. What closed on
2026-07-24 was the *first* `Nimbus/docs/ecosystem-roadmap.md`, retired in
nimbus-agent/Nimbus#913; a different, live document has since taken that same path, so
cite it by date rather than by filename.

ECOSYSTEM.md's ownership table gives this file exactly one question: **which RPCs the
client exposes — the width of the client surface.** The order client surfaces get built
in is not ours — it lives in
[`Nimbus/docs/roadmap.md` § Client surfaces](https://github.com/nimbus-agent/Nimbus/blob/main/docs/roadmap.md#client-surfaces),
which absorbed it and says so, and ECOSYSTEM.md deliberately rules out a second
cross-surface roadmap.

## This repo's slice

- **Role:** the single typed seam over the gateway's JSON-RPC surface; the `packages/cli` and the VS Code extension consume it.
- **Released:** on npm as `@nimbus-dev/client`; see [Releases](https://github.com/nimbus-agent/nimbus-client/releases) for the current version.
- **Next here:** track the gateway's method surface as new namespaces land. In `agents.*`, the gateway serves **24** agent kinds plus `agents.whyPeek` (`AGENTS_RPC_HANDLERS` in `Nimbus/packages/gateway/src/ipc/agents-rpc.ts`) and since sdk 4.0.0 this client wraps all **18** in the sdk's `AGENT_NAMES` plus `agentsWhyPeek`; the six not in it are `security`, `supplyChain`, `accessReview`, `posture`, `securityIncident` and `depsUpdate`.
- **Planned width, not built (recorded 2026-11-12).** The gateway's roadmap now leads with Nimbus as the trust layer for agents ([§ Direction](https://github.com/nimbus-agent/Nimbus/blob/main/docs/roadmap.md#direction)). Two things follow for this package, and each waits on the gateway:
  - [x] **Resolve and per-item fetch.** Done 2026-12-06: `itemsResolveUrl`, `itemsResolveRef`, `itemsFetch` and `itemsReviews` wrap the gateway's `items.*` IPC (Nimbus 12.3.0); the editor extension is the first consumer.
  - [ ] **The approval surface the agent door needs.** [Phase 28](https://github.com/nimbus-agent/Nimbus/blob/main/docs/roadmap.md#phase-28--the-agent-door) shipped (AD1–AD8, closed 2026-11-26): the gateway serves `approvals.list`, `approvals.get`, `approvals.approve` and `approvals.decline` for writes outside agents propose. This client wraps the two reads (`approvalsList`, `approvalsGet`) but not `approve` or `decline`, so a client that answers those approvals still has no typed method; this row stays open until it does, and an `editor` connection is refused approvals by the gateway (I63), so the first consumer would be a `cli` or `ui` one.
