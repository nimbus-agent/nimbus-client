# Part 2 client width — design

**Status:** design, 2026-12-14. **Owner rulings:** 2026-12-14 (recorded below).
**Repos:** `nimbus-sdk` (one PR), `nimbus-client` (several PRs), and one `Nimbus` PR
confined to `scripts/gen-agent-brief-fixtures.ts` (see D7). Extension work is out of scope.

## Why

`nimbus-vscode`'s roadmap Part 2 is every surface the gateway already serves to an
`editor` connection but this client does not type. The owner wants the whole width
typed first — SDK and client — so the extension's phases never wait on a publish.
Several PRs and several releases are fine; finishing the client/SDK side before any
extension work is the goal.

## Authority and pin

- The gateway is the authority for every name, param and result shape. Pin:
  `nimbus-agent/Nimbus` at `34e802369` (`packages/gateway` **12.7.4**), the version the
  local test gateway runs. Every type is transcribed field-for-field from that tree,
  citing the source file in the type's JSDoc, as SDK #279 did for glossary/decisions/
  ownership.
- Each method is also **probed against a live 12.7.4 gateway** before its validator is
  written, so a field the source suggests but the wire omits (or the reverse) is found
  before release — the failure mode of 0.24.0, which dropped `rawMeta`.
- **Probe output is never committed.** A live index holds the owner's mail, documents
  and code. Test fixtures are hand-written synthetic values in the probed *shape*.

## Scope

Every Client ask in `nimbus-vscode/docs/ROADMAP.md` § *Client asks*, Phases 5–8 and
*Later*:

| Group | Methods |
| --- | --- |
| Phase 5 | `services.list`, `services.show`, `flags.list`, `flags.show`; agents `ownership`, `decisions`, `glossary`, `changelog` |
| Phase 6 | `prreview.run`, `security.scan` + `security.scanCancel` + its three events, `iac.driftLatest`; agent `premortem`; the `risk` field of `deploy.preflight` |
| Phase 7 | `oncall.now`, `oncall.handoff`, `incident.list`, `incident.get`, `incident.timeline`, `incident.findings`, `incident.proposals`; agent `oncall` |
| Phase 8 | `people.get`, `briefing.latest`, `briefing.list`, `briefing.get`, `briefing.status`, `tour.plan`; agents `standup`, `negotiate`, `excellence` |
| Later | `approvals.list`, `approvals.get`, `registry.list`, `registry.search`, `registry.info`, `standing.list`, `standing.show`, `standing.fires`, `standing.suggestions`, `memory.list`, `tribal.list`, `cost.why`, `share.create`, `share.list`, `share.inbox`, `share.get`, `share.pubkey`, `share.verify`, `share.replay`, `share.prune` |
| Cross-cutting | a per-call timeout; brief `synthesis` surfaced; SDK `^2.3.0` → the D1 major; two `deploy.preflight` gaps the client rejects today |

### Excluded (owner ruling 2026-12-14)

- **`share.approvalRespond`** — answers an outbound-publish consent. The gateway forbids
  it over LAN but has no connection-kind gate, so any local connection (editor, mcp,
  undeclared) could approve a publish. Not typed. The `share.approvalRequest`
  notification is not typed either: without the answer it has no use here.
- **`standing.pause` / `standing.revoke`** — same gap (no kind gate on a write).
- **`standing.dismissSuggestion`** — the same missing gate (`standing-rpc.ts:373-380`).
- All go to one gateway issue asking for a `cli`/`ui` gate, prepared here and filed only
  after the owner approves it.
- **`commandLine` from a connector status** — the gateway returns it from no RPC
  (verified at the pin). It is a gateway ask, not a client one; the extension's roadmap
  row moves to its *Gateway asks*.

## Decisions

### D1. SDK first: six brief types (one SDK PR, a major)

`changelog`, `standup`, `oncall`, `excellence`, `negotiate` and `premortem` get the full
treatment the SDK's rule demands for a place on `AGENT_NAMES` — leaf types, a composite
brief type, a `BRIEF_GUARDS` entry, an `AGENT_KIND` row and guard fixtures — following
#279's shape. Widening `AgentName` breaks exhaustive `Record<AgentName, …>` consumers, so
it ships as `feat(agents)!` (a major), as #279 did. Python/Go surfaces: whatever #279
touched for parity, this PR touches; nothing more.

`premortem` joins despite writing: its JSDoc in both repos says it writes paused
`watcher` rows and tombstones (and `repropose` deletes tombstones). The SDK comment that
explains its absence is rewritten to say why it is now present. The client types the
gateway's surface; whether a surface may write is the gateway's call, and the extension
labels it.

### D2. Client catch-up PR

- **SDK range** moves from `^2.3.0` to the D1 major, crossing 3.0.0 too (its one break:
  the desktop distribution-channel marker, which this client does not use — verified
  when the bump is made). The **floor** in `scripts/check-package-identity.test.ts`
  rises only in the first PR that uses an API newer than the floor (the first agent
  promotion), with its reason beside it, per `CLAUDE.md`. The bump makes
  `agents-conformance.test.ts`'s list of not-yet-implemented `AGENT_NAMES` grow by the
  six D1 names; this PR updates that expected list.
- **Per-call timeout.** `IPCClient.call(method, params, opts?: { timeoutMs?: number })`;
  `timeoutMs` overrides the connection's `requestTimeoutMs` for that call (`0` disables,
  as at connection level). The timeout error keeps its exact `IPC request timed out`
  prefix (`ProvingIPCClient` matches on it). **`ProvingIPCClient.call` must forward
  `opts`** — `NimbusClient.open()` builds a `ProvingIPCClient`, and an override that
  drops an optional argument type-checks — and a test proves the forward. `FakeIpc`
  records `opts`. Exposed as an optional `{ timeoutMs }` on `agentInvoke`, on
  `askStream` (added to `AskStreamOptions`; bounds only the start acknowledgement —
  tokens are notifications and stay untimed), and on the new methods that wait on a
  model, a consent or an outbound fetch: `shareCreate`, `shareVerify`, `shareReplay`,
  `registrySearch`, `registryInfo`, `tourPlan`. The `agentsX` brief methods keep their
  `timeoutMs` as one budget for ack + completion (the ack gets the budget, the brief
  wait gets what remains); `0` means no timeout on either, never an immediate
  `AgentTimeoutError`.
- **`deploy.preflight`.** Two fixes. (a) `PREFLIGHT_GAP_VALUES` accepts four values and
  throws on any other; the pin has six (`unknown_service`, `ci_not_evaluable` added), so
  today the client throws on `ci_not_evaluable`, which the gateway does emit for a
  service bound to a CI provider it cannot judge. (`unknown_service` is declared but not
  emitted over IPC at 12.7.4: the live probe showed the gateway refuses a service
  configured nowhere with a `-32602` JSON-RPC error before any result exists.) It becomes the six
  known values plus an unknown value tolerated (kept as its string), per
  `nimbus-client-boundaries` § 2. (b) `risk` (`level`, `why`, `factors[]`, `advisory`,
  `fail_at`, `verdict_escalated`) is added, optional, validated. The validator is
  converted to D3's pass-through form at the same time.
- **Brief `synthesis`.** The SDK already types it (`SynthesisProvenance`,
  `BriefReadyPayload.synthesis`). `parseBriefReady` stops dropping it:
  `AgentBriefEvent` (what `subscribeAgentBrief` delivers) gains `synthesis?`, validated
  on its real discriminant — a record whose `attempted` is a boolean — and otherwise
  passed through (the SDK union is `{ attempted: false; reason }` |
  `{ attempted: true; used: true; model; remote; persona? }` |
  `{ attempted: true; used: false; reason; … }`). A malformed `synthesis` is dropped
  (key absent), never a reason to drop the brief. The `agentsX` methods
  keep returning the brief alone — changing them to an envelope would break every
  consumer and `MockClient` for a field only a provenance UI needs.

### D3. Validators pass unknown keys through

New validators check every field this client documents and **return the object with
unknown keys intact**, the rule `nimbus-client-boundaries` § 2 states; copying only named
fields is what silently dropped `risk` and `rawMeta`. Required and missing or mistyped →
`IpcResponseError`. Optional and **present but mistyped → `IpcResponseError`** too (as
`validateWorkflowRun`'s `status` does), not the silent drop of the older `optStr` /
`optNum` helpers. A closed enum tolerates an unknown member (kept as its string, typed
`Known | (string & {})`). Nested documented objects get the same treatment; nested
unknown keys pass through. Existing validators are not rewritten wholesale — only
`validateDeployPreflight` (D2) is converted. Exception, deliberate: `tribal.list` drops
`representativeVec` (raw embeddings — large, unused), by building a copy, never mutating
the wire object.

### D4. Long-running scan as a handle

The gateway mints `jobId` server-side and may finish the scan before the `{ jobId }`
reply is read (`runSecurityScan` runs inside `Promise.try`), so this is the
`ask-stream.ts` shape, not `workflow-stream.ts`'s. `securityScan(params, { onProgress? })`
returns `Promise<SecurityScanHandle>` =
`{ jobId, done: Promise<SecurityScanOutcome>, cancel(): Promise<boolean> }`:

- Handlers for `security.scanProgress` / `scanDone` / `scanError` are registered
  **before** the `security.scan` call and buffer events until `jobId` is known, then
  replay those matching it and drop the rest (events are broadcast).
- `ipc.onClose` is registered too: a gateway that dies before the final event rejects
  `done` rather than hanging. Every handler is removed when `done` settles, and if the
  `security.scan` call itself fails.
- `scanDone` is `{ jobId, durationMs, ...result }`; `scanError` is
  `{ jobId, code: number, message: string }` and rejects `done` with a new exported
  `SecurityScanError` carrying `code`.
- `cancel()` calls `security.scanCancel` and returns its `cancelled` boolean. The
  outcome is marked `cancelled: true` **only** when the gateway answered
  `cancelled: true` — a cancel that lost the race to completion (`false`) leaves the
  outcome unmarked.
- The runtime lives in its own covered module (`src/security-scan.ts`); the
  type-only `stream-events.ts` is invisible to coverage.

### D5. Writes, outbound and kind requirements are stated, not hidden

Every method that writes state or reaches outward says so in its JSDoc and in the
README row: `agentsPremortem` (watcher rows, tombstones), `incidentProposals` (stores
proposal rows; from a `cli` connection it also **revives** denied/expired proposals
unless `revive: false`), `approvalsList` / `approvalsGet` (expire due proposals, audit
row), `securityScan` (audit row), `sharePubkey` (creates the keypair on first call),
`sharePrune` (deletes expired shares), `shareCreate` (signs, persists, delivers — a
`file` sink writes to the given path; waits on the owner's consent; **resolves**
`{ status: "rejected" }` on denial rather than throwing, like `connectorAddMcp`, and
`delivered` is present only for a `peer` sink), `shareVerify` (reads a local path or
fetches a URL), `shareReplay` (credentialed connector reads), `registrySearch` /
`registryInfo` (outbound fetches), `tourPlan` (may run `git config`).

Methods that refuse an undeclared connection say so, as the existing ones do ("needs a
connection opened with `kind`"): `prreviewRun`, the five `incident*`, `approvalsList` /
`approvalsGet`, `memoryList`, `costWhy`.

Non-uniform shapes are typed as the wire has them, not normalised: `people.get` returns
`null` bare (not `{ person: null }`); `cost.why` is a union on `empty`; `incident.get`
is `{ record: null, reason, triggerItemId? } | { record }`; `registry.info` has a
`reportOnly` short-circuit shape.

### D6. Naming

`<namespace><Method>` in camelCase, as today: `servicesList`, `iacDriftLatest`,
`incidentTimeline`, `briefingLatest`, `shareCreate`, `agentsChangelog`, … Param and
result types are `<Name>Params` / `<Name>Result`. Every method is on
`NimbusClientLike`, `NimbusClient` and `MockClient` (the compiler enforces the trio),
with a README row and a test per validator (accept, reject each required field and each
mistyped optional, pass unknown keys through).

New code goes in per-namespace modules (as `items.ts`, `consent-history.ts`,
`egress-feed.ts` do) using `validate.ts`'s exported readers, not into the 2,200-line
`nimbus-client.ts` and 1,400-line `validate.ts`. Every new public type, and the six new
SDK brief types, is re-exported from `src/index.ts`, so the extension never needs a
direct SDK dependency.

`MockClient`: non-agent methods get defaults, each covered in
`test/mock-client-defaults.test.ts` (Sonar's 80 % new-code gate). The new `agents*`
methods **reject without a fixture**, as the existing nine do — the mock never invents a
brief shape.

**Agent promotion** follows `nimbus-client-boundaries` § 4: regenerate
`test/fixtures/agent-briefs.json` with Nimbus's `scripts/gen-agent-brief-fixtures.ts`
(never hand-edit it) and remove each promoted agent from `agents-conformance.test.ts`'s
not-yet-implemented list.

### D7. PRs and releases

Agent methods need the D1 SDK; nothing else does. So the client's agent work is
gathered into one last PR, and everything before it builds on the published `^2.3.0`
and never waits on the SDK release:

1. **nimbus-sdk:** D1 → SDK `4.0.0` (owner merges and publishes).
2. **nimbus-client, catch-up:** D2 *except* the SDK bump (timeout, preflight, synthesis
   — `SynthesisProvenance` is already in 2.3.0).
3. **nimbus-client, non-agent methods**, one PR per group: Phase 5, Phase 6 (with the
   scan handle), Phase 7, Phase 8, Later. → release `0.25.0` (any `feat` on `0.x` is a
   minor under `bump-minor-pre-major`).
4. **Nimbus, fixture generator** (`scripts/` only, no gateway behaviour): the client
   may not hand-edit `test/fixtures/agent-briefs.json`, and the generator lists only
   the nine agents the client has and runs on an empty in-memory DB, where `oncall`,
   `standup` and `premortem` reject. This PR adds the nine names to `PARAMS` and seeds
   what each needs (an active incident, a resolvable person, an epic). Nimbus's own
   shape-snapshot test keeps passing.
5. **nimbus-client, agents:** the SDK bump to `^4.0.0` (and the floor, since this PR
   first uses its API), then all nine promotions — `ownership`, `decisions`,
   `glossary`, `changelog`, `premortem`, `oncall`, `standup`, `negotiate`,
   `excellence` — with the fixture regenerated. Opened after the SDK is on npm; before
   that it is tested with `bun run verify:sdk`. → release `0.26.0`.

Each PR stacks on the previous one in its repo; none is merged by the agent. The
`nimbus-vscode` pin moves in its own PR later, with the extension work.

## Testing

- Unit: per validator, per method's wire call (method name and params through
  `_fake-ipc.ts`), the scan handle's event filtering, cancel and teardown, the per-call
  timeout overriding and disabling.
- Live: a throwaway probe script (never committed) connects with `kind: "editor"` — the
  kind the consumer declares, and the one several methods require — calls each method
  against the local 12.7.4 gateway, and runs its validator on the real reply. Probes of
  writing methods are limited to ones whose write is harmless on the owner's gateway
  (no `share.create` delivery, no `incident.proposals` from `cli`, no `premortem
  repropose`); those are checked against the source only, and the PR says so. Every method must validate
  its live reply, or the spec records why it could not be exercised (e.g. no incidents
  in the index).
- Repo gates: `build`, `typecheck`, `lint`, `test` in both repos; the SDK's
  `api:surface` and conformance guards.

## Risks

- **Synthetic fixtures can drift from the wire.** Mitigated by the live probe per method
  and by passing unknown keys through.
- **Broadcast events.** Briefs and scan events reach every client; correlation by
  `sessionId` / `jobId` is mandatory, as `runAgent` already does.
- **A newer gateway.** The pin is 12.7.4; anything newer must be re-checked, not assumed.
