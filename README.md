# @nimbus-dev/client

## What this is

MIT-licensed JSON-RPC IPC client for the Nimbus Gateway (`nimbus start`). Published to npm as **`@nimbus-dev/client`**: **`import`** loads `dist/index.js` (ESM); **`require`** loads `dist/index.cjs` (bundled CommonJS).

## Install

```bash
npm install @nimbus-dev/client
```

Run `bun run build` in this package before publishing (`prepublishOnly` does this automatically).

## Quickstart

```typescript
import { NimbusClient, IPCClient, discoverSocketPath } from "@nimbus-dev/client";

// Resolves the running gateway's endpoint: the `gateway.json` state file first,
// then NIMBUS_GATEWAY_SOCKET, then the platform default (`\\.\pipe\nimbus-gateway` on Windows,
// `$TMPDIR/nimbus-gateway.sock` on macOS, `$XDG_RUNTIME_DIR/nimbus-gateway.sock`
// on Linux; see "Socket location" below when those variables are unset).
const { socketPath } = await discoverSocketPath();

const client = await NimbusClient.open({
  socketPath,
  requestTimeoutMs: 30_000, // optional; per-request timeout, 0 disables. Default 30s.
});
const out = await client.queryItems({ services: ["github"], limit: 10 });
await client.close();
```

To take precedence over both `gateway.json` and `NIMBUS_GATEWAY_SOCKET`, pass an
explicit override:

```typescript
const { socketPath } = await discoverSocketPath({ override: "/tmp/nimbus-gateway.sock" });
```

### Socket location

`getNimbusPaths()` reads two optional environment variables on every platform.
`NIMBUS_GATEWAY_SOCKET` sets the fallback socket path (or Windows named pipe)
used when discovery finds no valid state file. `NIMBUS_CONFIG_DIR` changes only
`configDir`. The data directory containing `gateway.json`, logs, extensions and
socket path keep their usual locations. Empty values are ignored.

When `XDG_RUNTIME_DIR` (Linux) or `TMPDIR` (macOS) is unset or empty, the gateway listens in a
private folder instead of the shared temp folder: `<os.tmpdir()>/nimbus-<uid>/nimbus-gateway.sock`
on Linux, `/tmp/nimbus-<uid>/nimbus-gateway.sock` on macOS (`<uid>` is the effective uid). A
gateway with Nimbus's IPC secrets S5 change creates that folder with mode `0700`; an older gateway
still listens in the shared temp folder. Another local user could create the folder first, so
before every connect and reconnect `IPCClient` checks the folder of any socket path whose folder is
named exactly `nimbus-<uid>`, wherever it is and whichever way the path was chosen (the default,
`NIMBUS_GATEWAY_SOCKET`, `gateway.json`, or an override). Deciding by the name means the check holds even when this process
and the gateway see different temp folders. A relative path is resolved against the working
directory, and on macOS the name compares case-insensitively. The folder must be a real folder (not
a symbolic link), owned by this process's effective uid, with mode `0700`.

The folder checked is the one the dial actually reaches: a link earlier in the path followed by
`..` is resolved the way the operating system resolves it. Among the ways `connect()` can fail:

- **`SocketDirUnsafeError`** — the folder exists but is not private. The message names the folder
  and the fix.
- **The usual dial errors** — for example `ENOENT` when the socket path is not found (no gateway is
  listening there), or `EACCES` when the socket is not accessible. These are the same errors as
  without the check.

The same rules are exported for tools that dial on their own: `socketFolderToCheck(path, platform,
euid)` names the folder to check (or `undefined`), `checkPrivateSocketDir(dir, euid)` says why it
is not private, and `assertSocketDirSafe(path, { platform, euid })` throws `SocketDirUnsafeError`.

A socket in a folder with any other name is not checked: `XDG_RUNTIME_DIR`, a set `TMPDIR`, or
anywhere else you point it.

From 0.22.0, `getNimbusPaths().socketPath` names that folder. An app on an earlier version that
dials `getNimbusPaths().socketPath` directly, instead of `discoverSocketPath()`, misses a current
gateway on such a machine. `discoverSocketPath()` keeps working, because it reads the running
gateway's `gateway.json` first.

`NimbusClient` and `MockClient` both implement `NimbusClientLike`, so you can type
against the interface and swap the in-memory `MockClient` into unit tests when no
Gateway process is available.

### What's exposed

`NimbusClientLike` (see [`docs/api-surface.txt`](./docs/api-surface.txt) for every exported name)
covers these gateway namespaces:

| Namespace | Methods | Notes |
| --- | --- | --- |
| Ask / agents | `agentInvoke`, the first nine briefs (`agentsExpert`, `agentsImpact`, `agentsCatchup`, `agentsGhost`, `agentsConflicts`, `agentsHuddle`, `agentsJanitor`, `agentsPreflight`, `agentsWhy`) + `agentsWhyPeek` | `agentInvoke` and `askStream` take a per-call `timeoutMs` that overrides the connection's `requestTimeoutMs` (`0` disables it); on `askStream` it bounds only the start acknowledgement, never the tokens. The `agentsX` briefs take `{ timeoutMs }` (default 30 s) as one budget for the `agents.<name>` acknowledgement and the brief together: running out at either stage rejects with `AgentTimeoutError`, and an acknowledgement that times out under an explicit budget does so with an empty `sessionId`. `0` or a non-finite value disables the budget (never an immediate timeout); a value above 2147483647 ms is capped there. |
| More briefs | `agentsOwnership`, `agentsDecisions`, `agentsGlossary`, `agentsChangelog`, `agentsPremortem`, `agentsOncall`, `agentsStandup`, `agentsNegotiate`, `agentsExcellence` | The same brief contract and `{ timeoutMs }` budget as the nine above; each resolves its SDK brief type (`OwnershipBrief`, …, re-exported here). Every parameter object is optional except `agentsPremortem`'s, and an omitted one is sent as `{}`. No declared kind is needed. **`agentsPremortem` writes:** each watcher it proposes is stored as a paused `watcher` row plus a tombstone, with no consent prompt, and `repropose: true` first **deletes** that epic's tombstones so declined watchers are proposed again. **`agentsStandup` and `agentsNegotiate` (on every call, `personId` or not), and `agentsOncall` called without `incidentId` or `service`, may run `git config user.email`** (a local subprocess) to resolve who the local owner is, unless `[user] mePersonId` is set; `agentsStandup` and `agentsOncall` refuse when no indexed person matches, where `agentsNegotiate` reports it as a gap in the brief. `agentsOncall` without `incidentId` or `service` is refused on an `mcp`, `push`, `http` or `chatops` connection; on any connection, no active incident, an unknown `incidentId` (an index item id such as `pagerduty:…`) or an unresolved owner is a refusal. `agentsExcellence` refuses a `service` that is not declared in `nimbus.toml`. `agentsNegotiate`'s `sinceMs` reaches 365 days, `agentsDecisions`' has no upper bound, and every other `sinceMs` 90 days. |
| Index & search | `queryItems`, `searchRanked`, `searchRankedWithRetrieval`, `querySql` | |
| Items | `itemsResolveUrl`, `itemsResolveRef`, `itemsFetch`, `itemsReviews` | The namespace is refused over the LAN. |
| Sessions | `getSessionTranscript`, `sessionAppend`, `sessionRecall`, `sessionList`, `sessionClear`, `sessionSetTitle`, `sessionSetPinned` | `getSessionTranscript`, `sessionSetTitle` and `sessionSetPinned` are refused over the LAN. |
| Connection | `declaredKind` | |
| Audit | `auditList`, `auditVerify`, `auditGetSummary`, `auditToolCalls`, `auditConsentHistory` | The namespace is refused over the LAN. |
| Egress | `egressHead`, `egressList`, `egressVerify`, `egressProveWindow`, `subscribeEgressAppended` | |
| Catalog | `catalogList` | Read agents, suggested connectors and each built-in connector’s sign-in flow. Clean extension and user MCP names before printing them to a terminal. |
| Connectors | `connectorListStatus`, `connectorStatus`, `connectorHealthHistory`, `connectorPause`, `connectorResume`, `connectorSetInterval`, `connectorSetConfig`, `connectorSync`, `connectorAuth`, `connectorAddMcp`, `connectorRemove`, `connectorReindex` | `connectorAddMcp` and `connectorAuth` are refused over the LAN. |
| Workflows | `workflowList`, `workflowSave`, `workflowDelete`, `workflowListRuns`, `workflowRun`, `workflowCancel`, `workflowScheduleList` | `workflowScheduleList` is a read: every scheduled workflow with its next and last fire and any run waiting for the owner. Setting or clearing a schedule is not typed. `workflowRun` and `workflowRunStream` ignore `requestTimeoutMs`: they end when the run does, when the connection is lost, or after `workflowCancel`. |
| Metrics & deploy | `metricsDora`, `deployPreflight` | |
| Consent | `consentRespond` | |
| Diagnostics | `gatewayPing`, `diagGetVersion`, `diagSnapshot`, `indexMetrics`, `adminStatus` | |
| Services | `servicesList`, `servicesShow` | Read-only, from the local index. `servicesShow` resolves `{ service: null }` for an unknown id. The namespace is refused over the LAN. |
| Flags | `flagsList`, `flagsShow` | Read-only, from the local index. `flagsList` carries an optional `note` when the named service binds no flags; `flagsShow` resolves `{ flag: null }` for an unknown key. An unknown `service` or an ambiguous bare key is refused. The namespace is refused over the LAN. |
| PR pre-review | `prreviewRun` | Read-only, from the local index; no model is reached. Needs a connection opened with `kind` (`cli`, `ui` or `editor`): any other is refused with `ERR_PREREVIEW_FORBIDDEN_CLIENT`. `{ url }` reviews an indexed PR and refuses a URL that is not one. `{ draft }` (gateway 12.14.0 or later) reviews a local branch before its PR is indexed, from its repository, changed files and line counts; a repository with no indexed PR is refused with `data.code` `PREREVIEW_REPO_NOT_INDEXED`. The namespace is refused over the LAN. |
| IaC drift | `iacDriftLatest` | Read-only: the stored latest finding per approved Terraform workdir; runs no check. Needs a connection opened with `kind` (`cli`, `ui` or `editor`): any other is refused with `ERR_IAC_DRIFT_OWNER_ONLY`. A demo gateway refuses with `ERR_IAC_DRIFT_UNAVAILABLE`. The namespace is refused over the LAN. |
| People | `peopleGet`, `peopleSearch` | Read-only, from the local index; no model or connector is reached. `peopleGet` resolves a bare `null` (not a wrapper object) when no person has the id. `peopleSearch` matches part of a name, e-mail or service handle, ordered by id; a blank query lists people. |
| Dependencies | `depsAuditHistory` | One package's version history per repository, from merged dependency-bot pull requests and the local manifest, each version with the incidents opened near it. Gateway 12.12.0 or later. Read-only, from the local index: no model is reached and nothing is written. Needs a connection opened with `kind` (`cli`, `ui` or `editor`): any other is refused with `ERR_DEPS_FORBIDDEN_CLIENT`. An unknown or ambiguous `service` is refused (`-32602`). Read `gaps`, the two truncation flags and each version's `incidentsKnown` before calling a history complete. The namespace is refused over the LAN. |
| Briefing | `briefingLatest`, `briefingList`, `briefingGet`, `briefingStatus`, `subscribeBriefingReady` | Read-only, from the briefing store: no model is reached, nothing is composed or written, and `briefing.runNow` (CLI only) is not exposed. `briefingLatest` resolves `{ run: null }` before any run succeeded; `briefingList` omits the Markdown and takes `limit` 1 to 100; `briefingGet` for an unknown id is refused (`ERR_BRIEFING_NOT_FOUND`), not answered `null`. The namespace is refused over the LAN. |
| Approvals | `approvalsList`, `approvalsGet`, `subscribeApprovalsChanged` | The owner's queue of action proposals from MCP agents. Both need a connection opened with `kind` (`cli`, `ui` or `editor`): any other is refused with `ERR_CAPTURE_FORBIDDEN_CLIENT`. **Both write:** before reading, the gateway expires every proposal whose time has run out and writes an audit row for each one. No model is reached and nothing is run; approving and declining are not exposed. The namespace is refused over the LAN. `subscribeApprovalsChanged` hears `approvals.changed` — the waiting count and the earliest expiry, never a proposal's text — sent after each change only to `cli`, `ui` and `editor` connections (Gateway 12.14.0 or later; keep a slow poll for an older one); re-read with `approvalsList`. |
| Registry | `registryList`, `registrySearch`, `registryInfo` | Read-only views of the extension registries; nothing is installed and no model is reached. `registryList` reads the gateway's own database and fetches nothing (the built-in public registry is not listed). **`registrySearch` and `registryInfo` make outbound fetches** of the registries' signed indexes (`registryInfo` also the newest manifest and, unless `liveness: false`, a liveness file; `registrySearch` reaches the built-in public registry only with `includeBuiltin`): they are recorded in the egress ledger, refused under the air gap, and each takes an optional `{ timeoutMs }` as a second argument (`0` disables the timeout). `registryInfo` with `reportOnly: true` reads only the index and resolves `{ registry, id, reportUrl }`; otherwise the full entry (tell the arms apart with `"versions" in r`). The namespace is refused over the LAN. |
| Share | `shareCreate`, `shareList`, `shareInbox`, `shareGet`, `sharePubkey`, `shareVerify`, `shareReplay`, `sharePrune`, `shareApprovalRespond`, `subscribeShareApprovalRequest` | Signed shares of a session, and the inbox of shares received from federation peers. Since Nimbus#2483 `shareCreate` needs a declared kind (`cli`, `ui` or `editor`) and `sharePrune` `cli` or `ui`; any other is refused with `ERR_SHARE_FORBIDDEN_CLIENT`. The reads need none. **`shareCreate` writes and delivers:** it redacts the session's transcript (or tool-call recipe), waits on the owner's consent, then signs and persists the share and hands it to the sink — a `file` sink writes it to the given path on the gateway's machine (absolute, since Nimbus#2483), an `http` sink POSTs it to the config-pinned `[share.http_sink]` URL, a `peer` sink sends it to a federation peer. A denied or unanswered consent **resolves** `{ status: "rejected" }` rather than throwing, and `delivered` is present only for a `peer` sink. The sink runs after consent, signing and persisting: an unconfigured `http` sink (`ERR_SHARE_HTTP_SINK_UNCONFIGURED`) or a failed POST or file write throws with the share already stored, so an error from `shareCreate` does not mean nothing was created — check `shareList` before retrying. `expiresMs` of `0` or less means no expiry. **`shareVerify` reaches outward:** `input` is a URL the gateway fetches or a local path it reads (`bytesB64` sends the bytes instead). **`shareReplay` runs credentialed connector reads:** it re-runs the share's read-only tool calls against the owner's connectors (at most 256), after loading the share as `shareVerify` does, and refuses an unverified share unless `allowUnsigned`. **`sharePrune` deletes** the expired share records. **`sharePubkey` creates** the signing keypair in the Vault on its first call. `shareList`, `shareInbox` and `shareGet` are reads (`shareGet` resolves `{ share: null }` for an unknown hash). `shareInbox` rows are peer data that no RPC deletes, so a row that fails validation is reported in `invalid` (`{ id, error, raw }`, always present) instead of failing the call, never dropped. `shareReplay`'s `report.sourceSessionId` comes from the share file and is `null` when not a string. `shareCreate`, `shareVerify` and `shareReplay` take an optional `{ timeoutMs }` as a second argument (`0` disables the timeout). `shareCreate` and `sharePrune` are refused over the LAN. **The consent comes to the caller:** since Nimbus#2483 the gateway sends `share.approvalRequest` only to the connection whose `shareCreate` raised it (a federation forward or a desktop create goes to `cli` connections), so a caller subscribes with `subscribeShareApprovalRequest`, matches the request to its create (`sessionId`, `kind`, `sink`, and `destination` where known), and answers with `shareApprovalRespond` — **approving lets the share be signed and delivered**. An `editor` may answer only its own connection's requests (`{ matched: false }` otherwise). Pass `shareCreate` a `timeoutMs` above 120,000 (the consent window) or `0`: at the default 30 s it gives up while the prompt is open, and a later approval still delivers. A request with no `destination` (a pre-#2483 gateway, which broadcast every request) is dropped. |
| Explain | `askExplainLast` | What the newest question any app on this gateway asked was answered from: the route, the items given to the model and those cut, the tools called, the model. Kept in the gateway's memory only, so `{ record: null, reason }` after a restart. Read-only; no model is reached and no declared kind is needed. It holds the owner's question word for word. Refused over the LAN. |
| Watchers | `watcherList`, `watcherHistory` | The owner's watchers and when each fired. Read-only, from the local database; no model is reached and no declared kind is needed. Rows keep the gateway's stored snake_case names. `watcherHistory` throws a `RangeError`, sending nothing, for a `limit` outside 1 to 500. Creating, deleting, pausing and resuming are not typed. Refused over the LAN. |
| Standing approvals | `standingList`, `standingShow`, `standingFires`, `standingSuggestions` | Read-only, from the local database: no model or connector is reached, nothing is written, and no declared kind is needed. Creating, resuming, pausing and revoking rules and dismissing suggestions are not exposed. `standingShow` and `standingFires({ id })` refuse a malformed id (`ERR_STANDING_BAD_ID`) or an unknown one (`ERR_STANDING_NOT_FOUND`); a fire whose audit row is missing carries `audit: null`. The namespace is refused over the LAN. |
| Cost | `costWhy` | Why a product's or service's cost moved: the period (`<N>d` 1 to 400, `week` or `month`; default `14d`) against the same number of days before it, per currency, with the deploys, flag changes and owners of up to three of its services. Resolves a union on `empty`: with no cost line in either period, only the two windows (`empty: true`). Needs a connection opened with `kind` (`cli`, `ui` or `editor`): any other is refused with `ERR_COST_FORBIDDEN_CLIENT`. Reads the local index only: no network, no model, nothing written. An unknown target is refused, naming the known products and services. The namespace is refused over the LAN. |
| Memory | `memoryList` | The owner's long-term episodic memories (summaries of past conversations), one page at a time; `total` counts every retained memory, so page with `offset`. Needs a connection opened with `kind` (`cli`, `ui` or `editor`): any other is refused with `ERR_MEMORY_FORBIDDEN_CLIENT`. Read-only, from the local database: no model is reached and nothing is written; `memory.forget` is not exposed. A demo gateway, or one without episodic memory, refuses it with `ERR_MEMORY_UNAVAILABLE`. `limit` is 1 to 500 (default 100) and a value outside is refused, not clamped. The namespace is refused over the LAN. |
| Tribal knowledge | `tribalList` | The question clusters seen in the watched chat channels, newest first: all of them, or those in one `status`. Read-only, from the local database: no model or connector is reached, nothing is written, and no declared kind is needed. Each row is a copy without the gateway's `representativeVec` (the raw embedding). Capturing, dismissing, scanning, starting and stopping are not exposed. The namespace exists only while `[tribal].enabled` (otherwise `Method not found`) and is refused over the LAN. |
| Tour | `tourPlan` | The `nimbus wow` plan over the local index: no model is reached and nothing is written, but the gateway **may run `git config`** (a local subprocess) to resolve who "me" is. `steps` is 1 to 6 (default 3) and a value outside is refused, not clamped. An absolute `root` folder scopes the `why` and `owners` steps to it, and the result echoes `root` when it did; a root inside no configured root is refused with `-32602`, `data.code` `TOUR_ROOT_NOT_CONFIGURED` (exported); an older Gateway ignores it, its result carrying no `root`. Takes an optional `{ timeoutMs }` as a second argument (`0` disables the timeout). The namespace is refused over the LAN. |
| On-call | `oncallNow`, `oncallHandoff` | Read-only, from the local index; no model or connector is reached, and no declared kind is needed. An empty `shifts` is never "nobody is on call": read `status`. `oncallHandoff`'s `records` (the incident-record sections) is present only for a connection opened with `kind` `cli`, `ui` or `editor`, and only when `status` is `ok`: otherwise the key is absent. The namespace is refused over the LAN. |
| Incidents | `incidentList`, `incidentGet`, `incidentTimeline`, `incidentFindings`, `incidentProposals`, `incidentAdvisory`, `incidentDebt`, `subscribeIncidentAssembled` | The seven reads need a connection opened with `kind` (`cli`, `ui` or `editor`): any other is refused with `ERR_INCIDENT_FORBIDDEN_CLIENT`. `incidentList`, `incidentGet`, `incidentTimeline` and `incidentFindings` are reads from the local index; `incidentGet` resolves `{ record: null, reason }` when no record is stored. The exported `readIncidentRecord(detail.record)` reads the lanes that link to other records (trigger, change, chat, prior, concurrent); it never throws and leaves out a lane that does not match. `incidentAdvisory` reads whether advisory mode is on (switching it is not typed). `incidentDebt` writes nothing and reaches no model but **runs `git log` on the gateway's machine** over the owner's own git-aware roots. **`incidentProposals` may write:** from a `cli` or `ui` connection it derives and stores the record's remediation proposals, and from a `cli` connection also revives denied, expired, superseded and failed ones unless you pass `revive: false`. `store: false` lists without writing and adds `derived`, the drafts storing would record. Since Nimbus#2483 an `editor` connection never stores; an older gateway stores (but never revives) for an editor and refuses `store` with `-32602`. It never runs a proposal. The namespace is refused over the LAN. |
| Security | `securityScan` | Resolves a `SecurityScanHandle` (`jobId`, `done`, `cancel()`). **Writes one audit row** (`security.scan_completed`, or `security.scan_cancelled`) when the scan ends; no model is reached and nothing leaves the machine. Its events are broadcast, so `done` follows only its own `jobId`; it rejects with `SecurityScanError` (carrying `code`) on a scan error and with the transport's error if the connection closes first. The outcome is marked `cancelled: true` only when the scan stopped early. `root` limits the scan to one folder's indexed code and is echoed in the outcome; a gateway older than 12.14.0 ignores it, scans everything and echoes nothing. A second scan of the same index is refused while one runs (`SECURITY_SCAN_RUNNING` starts the message). Before gateway 12.14.0 the scan runs synchronously, so the `{ jobId }` reply arrives only after the whole scan: an unfiltered scan of a large index can outlast the default 30 s timeout, leaving no `jobId` to cancel. Pass `service` and/or a larger `timeoutMs` (it bounds only that reply; `0` disables it). The namespace is refused over the LAN. |

Streaming and subscriptions: `askStream` (`AskStreamHandle`), `workflowRunStream`
(`WorkflowRunStreamHandle`), `subscribeHitl` (`HitlRequest`),
`subscribeConnectorConfigChanged` (`ConnectorConfigChanged`),
`subscribeAgentBrief` (`AgentBriefEvent`), `securityScan` (`SecurityScanHandle`), and
`cancelStream`.

### Answering a typed confirmation

A Wave 4 connector write is approved only when the owner types the confirm text the
Gateway names. `subscribeHitl` delivers that text as `HitlRequest.confirmText` (absent on
an ordinary request); reply with what the person typed, and say where the answer came from:

```ts
client.subscribeHitl(async (req) => {
  // EVERY request is put to the person. `askPerson` and `askPersonToType` are yours to write:
  // they show `req.prompt` and return what the person decided or typed.
  if (req.confirmText === undefined) {
    const approved = await askPerson(req.prompt);
    await client.consentRespond({ requestId: req.requestId, approved, answerSource: "human" });
    return;
  }
  // A typed confirmation: the person's text IS the decision. Send what they typed, unchanged.
  // `null` means they dismissed the prompt.
  const typed = await askPersonToType(req.prompt, req.confirmText);
  await client.consentRespond({
    requestId: req.requestId,
    approved: typed !== null,
    ...(typed === null ? {} : { typed }),
    answerSource: "human",
  });
});
```

Report `answerSource: "human"` only when a person answered that request. An answer your code
decided is `"auto"`; one a script or a flag supplied is `"script"`.

The Gateway compares `typed` to `confirmText` exactly (no trimming, case-sensitive); a
missing or wrong value denies the write. `answerSource` is optional: omitted, the Gateway
records `unknown`, and a Wave 4 write is never approved by `auto` or `script`. Any value
outside the three listed is rejected before it is sent.

### Validated responses

Every `NimbusClient` method validates the Gateway's JSON-RPC result before
returning it. A malformed or version-skewed response throws an `IpcResponseError`
at the call site rather than silently returning mistyped data:

```typescript
import { IpcResponseError } from "@nimbus-dev/client";

try {
  const head = await client.egressHead();
} catch (err) {
  if (err instanceof IpcResponseError) {
    // The gateway returned a shape this client version doesn't understand.
  }
}
```

### Proving the gateway before a secret

`connectorAuth()` carries a token, so `NimbusClient` first proves that the process on the socket is
your gateway. The gateway writes a fresh key to an owner-only file at every start; the client and
the gateway each prove they hold it (an HMAC challenge in both directions) before the token is
sent. A process that cannot answer gets nothing, and the call rejects with a `GatewayProofError`
whose `kind` names the cause (`key-missing`, `impostor`, `restarted`, `refused`, `unavailable`,
`outdated`, `no-answer`, `connection-lost`) and whose message names the fix. Every other method is
untouched.

```ts
import { GatewayProofError, NimbusClient } from "@nimbus-dev/client";

try {
  await client.connectorAuth({ serviceId: "github", token });
} catch (e) {
  if (e instanceof GatewayProofError && e.kind === "outdated") {
    // A gateway started by a Nimbus older than the proof: restart it (nimbus stop, nimbus start).
  }
}
```

- The key file is found beside the gateway's data (`getNimbusPaths().dataDir`). For a gateway
  whose data dir this package does not derive, pass `keyPath` to `NimbusClient.open`. (A demo
  gateway, `NIMBUS_DEMO=1`, refuses credentials outright.)
- After `impostor`, `restarted` or `no-answer` the connection is closed, as if it had died:
  pending calls reject and `onClose` handlers (open streams) run. A `NimbusClient` cannot
  reconnect, so open a new one.
- **Behaviour change in 0.20:** against a gateway older than the proof, `connectorAuth()` now
  rejects with `outdated` or `key-missing` instead of sending the token; restarting the gateway
  fixes it.
- Talking to the transport directly? Use `ProvingIPCClient` (a drop-in `IPCClient`) and it holds
  every secret-carrying method (`SECRET_IPC_METHODS`) and every `honeytoken.` method the same way.

### Declaring what kind of client you are

The gateway serves some methods only to the owner's own surfaces: the CLI (`cli`), the desktop
app (`ui`) and an editor extension (`editor`). Pass `kind` to `NimbusClient.open` and the client
declares it (`session.declareKind`) as the first frame on the connection:

```ts
const client = await NimbusClient.open({ socketPath, kind: "editor" });
client.declaredKind; // "editor": the kind the gateway recorded
await client.sessionSetTitle({ sessionId, title: "Fix the login bug" });
await client.sessionSetPinned({ sessionId, pinned: true });
```

- The gateway records the first declaration on a connection and ignores any later one, and
  `declaredKind` is the kind it kept. A connection that declared nothing reads as undeclared, and
  the owner-only methods refuse it.
- A gateway too old to know `session.declareKind` leaves the connection undeclared:
  `open()` still resolves and `declaredKind` is `undefined`. Any other failure to declare rejects
  `open()`.
- The kind is a declaration, not proof: it keeps the gateway's record honest about who asked.
- A pinned session is kept out of a clear with no id and out of the gateway's session expiry, so
  its messages are kept until you unpin it or clear it by id. Against a gateway older than titles
  and pins, `sessionList()` entries read as untitled and unpinned, and the two setters fail with
  "method not found".

### Items, paging and windows

- `itemsResolveUrl(url)` finds the indexed item a url names: a hit says how it matched
  (`exact`, `query_stripped` or `path_trimmed`); a miss says why (`not_indexed`,
  `unresolvable_url`, or `ambiguous` with up to 5 candidates) and whether `itemsFetch` could
  index it now (`fetchable`). `itemsResolveRef` finds a pull request or CI run by branch, or a
  pull request by number. Both are served to every connection.
- `itemsFetch(url)` fetches one item from its service and indexes it; it is an outbound request,
  recorded in the egress ledger. `itemsReviews(id)` reads a pull request's reviews and review
  comments from the index. Both, like `auditConsentHistory`, are served only to a connection that
  declared `cli`, `ui` or `editor`.
- `queryItems` pages: pass a page's `nextCursor` back as `cursor` while `hasMore` is `true`. A
  gateway older than the cursor sends neither field and ignores `cursor`, so a loop that stops
  when `hasMore` is not `true` reads one page there.
- `searchRanked` and `searchRankedWithRetrieval` take `sinceMs` / `untilMs`, an inclusive window
  on the item's modification time. The client also drops any hit outside the window (or with no
  `modifiedAt`), so a gateway older than the window, which ignores it, cannot widen the answer;
  the page can then be shorter than `limit`.
- `subscribeEgressAppended` reports the ledger moving: `headId` is the newest row's id and
  `rowCount` is the whole ledger's count, not the number of new rows. Read the rows with
  `egressList`.
- `subscribeIncidentAssembled` reports an incident record created or given a new version, and
  `subscribeBriefingReady` a briefing composed. Each names what changed (`recordId`, `runId`): read it
  with `incidentGet` or `briefingGet`. No event is replayed after a reconnect, so also refresh on
  connect.
- `agentInvoke`'s reply carries `agentChoice` (`requested`, `answeredBy`, `known`) when the call named
  a non-blank `agent` and the gateway is 12.12.0 or later. An unknown name is answered by the default
  agent, with `known: false`. Absent means the gateway did not say which agent answered.

### Egress ledger (provable locality)

Read-only view of the append-only, hash-chained egress ledger — every gated
outbound action, recorded before it dispatches:

```typescript
const { head, count } = await client.egressHead();      // ledger head + row count
const { rows } = await client.egressList({ limit: 100 }); // recent rows
const proof = await client.egressProveWindow({ since: Date.now() - 3_600_000 });

// A zero is only a claim when THREE things hold: the whole-ledger verify passed, the
// window is not indeterminate, and the class you are asking about was actually being
// observed. `indeterminate` means no boot marker covers the window — nothing is known
// to have been observing, so a bare zero says nothing at all; `validate/egress.ts` defaults
// it to `true` when the field is absent, for that reason. There is a standalone
// `egressVerify()` too, but `egressProveWindow` already carries the same whole-ledger
// verify as `proof.verify`, so asking twice proves nothing extra.
const { coverage, outboundEgressEvents, indeterminate } = proof.completeness;
const sound = proof.verify.ok && !indeterminate && outboundEgressEvents === 0;
const observed = (cls: EgressCoverageClass) => coverage[cls] !== "none";

// Scoped claim: nothing left the machine over HTTP. A class sitting at `"none"` was
// never observed by the binary that wrote this window, so the zero makes no claim
// about it — which is why the coverage check is per-class rather than a formality.
// See `EGRESS_COVERAGE_CLASSES` and `NO_EGRESS_COVERAGE`.
const noHttpEgress = sound && observed("http");

// Unqualified "nothing left this machine" is the much stronger claim, and it needs
// EVERY class observed — not just the one you happened to ask about. No gateway observes
// `peer` and `session` yet, so today this is always false.
const provablyLocal = sound && EGRESS_COVERAGE_CLASSES.every(observed);
```

## Publishing (maintainers)

Releases are automated by [release-please](https://github.com/googleapis/release-please).
Merged [Conventional Commits](https://www.conventionalcommits.org/) on `main` open a
release PR; merging it runs `.github/workflows/release.yml`, which tags the release
(`client-vX.Y.Z`) and publishes `@nimbus-dev/client` to npm with
`npm publish --provenance` via GitHub Actions OIDC / npm **trusted-publisher**. There is
**no long-lived npm token** — the trusted-publisher binding authenticates the workflow
and attaches a verifiable provenance attestation (see [`SECURITY.md`](./SECURITY.md)).

## See also

- [Nimbus Developer Guide](https://nimbus-agent.dev/)
- [Nimbus Discussions](https://github.com/nimbus-agent/Nimbus/discussions) — the shared board; ask there when you can't tell whether something is the client's job, the gateway's or the sdk's. Already sure it's this package? [Open an issue](https://github.com/nimbus-agent/nimbus-client/issues).

## License

MIT
