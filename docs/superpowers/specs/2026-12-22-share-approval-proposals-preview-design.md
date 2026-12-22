# Share approval and proposals without storing — client design

**Date:** 2026-12-22. **Gateway:** Nimbus#2483 (merged a38250a, after v12.12.0, so in the next Gateway release).

## Why

Owner rulings of 2026-12-21:

- An editor may answer a share consent, but only for a share **its own connection** started.
- `incident.proposals` gets a `store: false` mode, so an editor can show proposals without writing.

The Gateway now enforces both. This client types them so the VS Code extension can build:

- a share create flow whose consent prompt it answers itself;
- proposals in the Incidents record tab.

Until now this client left both `share.approvalRespond` and the `share.approvalRequest` notification untyped (`src/share.ts` header), because the Gateway had no kind gate on the answer. That gate now exists.

## What the Gateway does now (Nimbus#2483)

**`share.create`**

- Served only to `cli`, `ui` and `editor` connections. Any other kind is refused with `-32000` and a message starting `ERR_SHARE_FORBIDDEN_CLIENT`. An undeclared connection (`unknown`) is refused too.
- A file sink's `path` must be absolute on the Gateway's machine. Otherwise the call fails with `-32602` (`ERR_INVALID_PARAMS: sink.path must be an absolute path`). This covers a relative path, a drive-relative `C:x`, a driveless `\x`, and a Windows device or verbatim path other than `\\?\X:\`.

**`share.prune`**

- Served to `cli` and `ui` connections. Otherwise `ERR_SHARE_FORBIDDEN_CLIENT`.

**`share.approvalRequest`** (notification)

- Sent only to the connection whose `share.create` raised it.
- A `federation.shareForward`, or a create raised by a `ui` connection, sends it to every `cli` connection instead.
- Params:

  ```
  { requestId: string, sessionId: string, kind: string, preview: unknown,
    redactionSet: string[], sink: string, destination: string | null, contentHash?: string }
  ```

- `destination` is the file path, the http host or the peer id. It is `null` for a file sink with no path.
- `contentHash` is present on a forward only.
- The request is denied at once if it reached no connection, or if the connection that raised it disconnects. It is denied after 120 s with no answer.

**`share.approvalRespond { requestId, approved }`**

- Returns `{ matched: boolean }`.
- `cli` and `ui` may answer any request. `editor` may answer only a request its own connection raised.
- An answer the caller may not give reads `{ matched: false }`, the same as an unknown id.
- Any other kind is refused with `ERR_SHARE_FORBIDDEN_CLIENT`.
- `approved` must be exactly `true` to approve.

**`incident.proposals { id, revive?, store? }`**

- `store` must be a boolean (`-32602` otherwise).
- An `editor` connection never stores. `cli` and `ui` store unless they pass `store: false`.
- When nothing is stored, the result adds `derived`: the drafts storing would record, each `{ id, kind, toolId, input, confidence, evidence }`.
- In a stored listing, a `proposed` proposal past its expiry reads `expired`.
- An older Gateway refuses the `store` key with `-32602`.

## Design

### Share (`src/share.ts`, `nimbus-client.ts`, `mock-client.ts`)

**New method:**

```ts
shareApprovalRespond(params: { requestId: string; approved: boolean }): Promise<{ matched: boolean }>
```

- The wire object is exactly `{ requestId, approved }`.
- The result is validated (`matched` boolean).

**New subscription:**

```ts
subscribeShareApprovalRequest(handler: (req: ShareApprovalRequest) => void): { dispose(): void }
```

- It listens on `share.approvalRequest`.
- `ShareApprovalRequest` mirrors the params above. `preview` is kept as `unknown`, and unknown keys pass through.
- A malformed notification is dropped, which is the `subscribeHitl` posture. Malformed means:
  - a non-object or an array;
  - an absent `destination` key (see below);
  - a missing or non-string `requestId`, `sessionId`, `kind` or `sink`;
  - a non-string-array `redactionSet`;
  - a `destination` that is neither a string nor `null`;
  - a `contentHash` that is present but not a string.
- **An absent `destination` key drops the request (review ruling).** Only a pre-#2483 Gateway omits it, and that Gateway broadcast every request to every connection and let any connection answer it. Dropping it means an editor on such a Gateway never sees, and so never answers, a request that may not be its own. Its own `shareCreate` then waits out the 120 s prompt and resolves `rejected`, which is what it did before. `contentHash` absent is kept absent (no `undefined` key); `contentHash: null` drops the request.
- `kind` and `sink` use the open unions `ShareRecord` uses.

**Header JSDoc:**

- Rewrite to list the kind gates, the absolute-path rule and the routing.
- Move `share.approvalRespond` and `share.approvalRequest` from "not typed" to typed.
- Say plainly that an editor should answer only a request it can tie to a create it started. That means matching `sessionId`, `kind` and `sink` while its `shareCreate` is in flight, and `destination` only where the editor knows it (the file path it sent, or the peer id). It cannot know an http sink's host, which is config-pinned on the Gateway. The request id is not known until the notification arrives. A #2483 Gateway enforces ownership as well, but a consumer should not rely on that alone.
- **Timeout trap:** the client's default request timeout is 30 s and the consent window is 120 s. `shareCreate` called without `timeoutMs` above 120,000 rejects at 30 s while the prompt is still open, and an approval after that still signs, persists and delivers. Both the `shareCreate` and `subscribeShareApprovalRequest` JSDoc say so.
- Update the method JSDoc in `nimbus-client.ts` too: `shareCreate` (no longer "no declared kind is needed"), `sharePrune` (cli/ui), `incidentProposals` (an editor never writes on #2483).
- Named types, exported from `src/index.ts` and added to `NimbusClientLike`: `ShareApprovalRequest`, `ShareApprovalRespondParams`, `ShareApprovalRespondResult`, `IncidentDerivedProposal`. `validateShareApprovalRespond` keeps unknown keys, like every `validateShare*`.

**Mock client:**

- A `shareApprovalRespond` fixture, defaulting to `{ matched: true }`.
- `MockClient`'s `subscribe*` methods are all no-ops today, so `subscribeShareApprovalRequest` keeps a handler set and `emitShareApprovalRequest(req)` is a `MockClient`-only helper (not on `NimbusClientLike`) that iterates a snapshot of the set.

### Proposals (`src/incident.ts`)

- `IncidentProposalsParams.store?: boolean`.
  - The JSDoc says an editor connection never stores, whatever it sends (`store: true` is silently not honoured).
  - It says an older Gateway refuses the key with `-32602`, and that `-32602` also means a not-found, ambiguous or malformed id, so it is no version signal. An editor need not send `store` at all: on #2483 it never stores, and on an older Gateway the key would be refused. `derived` in the result says nothing was stored.
- `IncidentProposalsResult.derived?: IncidentDerivedProposal[]`, present exactly when the Gateway stored nothing.
  - `IncidentDerivedProposal = { id; kind; toolId; input: unknown; confidence: number | null; evidence: IncidentProposalEvidence | null }`.
  - Evidence is validated with the existing `evidence()` helper.
  - Unknown keys pass through. `derived` absent stays absent; `derived: []` is kept.
  - The Gateway's derived entry carries no `reversibility`, though the draft has one. Typing what is sent; asking the Gateway to add it is a follow-up (an Incidents tab would want the reversibility badge).
- The wire params add `store` only when given.
- The namespace header's "`incidentProposals` is NOT a pure read" paragraph gains:
  - `store: false` reads without writing;
  - from an editor the call never writes, on a Gateway with Nimbus#2483;
  - on an older Gateway an editor's call stores but does not revive.

### Versioning

- This is a minor feature: `feat:`. release-please cuts 0.28.0.
- The Gateway capability ships in the release after v12.12.0, and the JSDoc names Nimbus#2483 rather than a version.

## Not in scope

- `share.replay`/`verify` changes.
- Typing `federation.shareForward`.
- The kind gate on `federation.shareForward`, which is a Gateway follow-up.

## Tests

`bun test`, in `test/share.test.ts`, `test/incident.test.ts` and `test/mock-client.test.ts`.

**Wire params:**

- `shareApprovalRespond` sends exactly `{ requestId, approved }`.
- `incidentProposals` sends `store` only when given.

**Validation:**

- The `matched` result.
- `derived` absent vs present.
- A derived entry with null evidence.
- A malformed derived entry throws `IpcResponseError`; `derived: null` or `{}` throws.
- `validateShareApprovalRespond`: true, false, unknown keys kept; `null`, `{}`, `{ matched: "true" }` throw.
- `incidentProposals` wire: `store: true`, `store: false`, absent omitted, `{ id, revive: false, store: false }`.

**Subscription:**

- A well-formed request reaches the handler with unknown keys kept.
- Each malformed case is dropped: array params, `redactionSet: [1]`, `contentHash: null`, absent `destination`.
- `contentHash` absent leaves no key.
- `dispose` stops delivery; disposing one subscriber leaves another active.

**Mock:** emit and respond.

## Review

Antigravity reviewed this design on 2026-12-22. Every finding was applied:

- An absent `destination` drops the request, rather than reading `null`.
- Matching is by `sessionId`, `kind` and `sink`, plus `destination` where it is known.
- `store` advice: an editor need not send it.
- Derived entries carry no reversibility (a Gateway follow-up).
- Method JSDoc and the timeout trap, named types and exports, the tests listed, open unions, and a mock-only emit helper.

There is no separate plan: the change is typing only, and the steps follow the existing `share`/`incident` patterns.
