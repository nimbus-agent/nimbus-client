/**
 * The `share.*` namespace (Nimbus Slice 8, signed shares): a session's transcript or tool-call
 * recipe, redacted, approved by the owner, signed with the gateway's Ed25519 share key and handed to
 * a sink; and the inbox of shares received from federation peers.
 *
 * Typed here: `share.create`, `share.list`, `share.inbox`, `share.get`, `share.pubkey`,
 * `share.verify`, `share.replay`, `share.prune`, `share.approvalRespond`, and the
 * `share.approvalRequest` notification (`subscribeShareApprovalRequest`).
 *
 * **Who may call what** (Nimbus#2483; an older Gateway gates none of this):
 * - `share.create` is served only to a connection that declared kind `cli`, `ui` or `editor`;
 *   `share.prune` only to `cli` or `ui`. Any other kind, an undeclared connection included, is
 *   refused with `-32000` and a message starting `ERR_SHARE_FORBIDDEN_CLIENT`.
 * - `share.approvalRespond`: `cli` and `ui` may answer any request; an `editor` only a request its
 *   own connection raised. An answer the caller may not give reads `{ matched: false }`, the same
 *   as an unknown id. Any other kind is refused with `ERR_SHARE_FORBIDDEN_CLIENT`.
 * - The other reads need no declared kind. `share.create` and `share.prune` are refused over the
 *   LAN; the others are not.
 *
 * **The owner's consent.** `share.create` waits on the owner's consent before it signs anything.
 * The Gateway sends `share.approvalRequest` only to the connection whose `share.create` raised it
 * (a federation forward, or a create from a `ui` connection, goes to every `cli` connection
 * instead), and denies it at once when it reached no connection or that connection disconnects,
 * and after 120 s with no answer. So a consumer that calls `shareCreate` must subscribe and answer,
 * and:
 * - must answer only a request it can tie to a create it started: match `sessionId`, `kind` and
 *   `sink` while its `shareCreate` is in flight, and `destination` where it knows it (the file path
 *   it sent, or the peer id; an http sink's host is config-pinned on the Gateway). The request id
 *   is not known until the notification arrives. The Gateway enforces ownership as well; do not
 *   rely on that alone;
 * - must pass `timeoutMs` above 120,000 (or `0`) to `shareCreate`: the default request timeout is
 *   30 s, and an approval given after the call timed out still signs, persists and delivers.
 *
 * A pre-#2483 Gateway broadcast every request to every connection and sent no `destination`; such
 * a request is dropped by `subscribeShareApprovalRequest`, so a consumer never answers another
 * connection's share. On that Gateway a create from a consumer that only answers its own requests
 * waits out the prompt and resolves `rejected`.
 *
 * What writes or reaches outward:
 * - `share.create` signs, persists and delivers: a `file` sink writes the share to the given path
 *   (a `.yaml`/`.yml` path, or a recipe, as YAML; the path must be absolute on the Gateway's
 *   machine, Nimbus#2483, else `-32602`), an `http` sink POSTs it to the config-pinned
 *   `[share.http_sink]` URL, a `peer` sink sends it to a federation peer. It waits on the owner's
 *   consent, and **resolves** `{ status: "rejected" }` on denial (nothing is signed or persisted)
 *   rather than throwing. `delivered` is present only for a `peer` sink. The sink runs only
 *   after consent, signing and persisting: an `http` sink with no URL configured
 *   (`ERR_SHARE_HTTP_SINK_UNCONFIGURED`), a failed POST or a failed file write throws, but the
 *   share is already signed and stored. So an error from `share.create` does not mean nothing was
 *   created: check `share.list` before retrying.
 * - `share.verify` reads a local path or fetches a URL (the gateway's SSRF-safe fetch).
 * - `share.replay` re-runs the share's read-only tool calls against the owner's credentialed
 *   connectors (at most 256 steps), after reading a path or fetching a URL as `share.verify` does.
 * - `share.prune` deletes the expired share records.
 * - `share.pubkey` creates the signing keypair in the Vault on its first call.
 * - `share.list`, `share.inbox` and `share.get` read the local database only.
 *
 * Source: `packages/gateway/src/ipc/share-rpc.ts` (`HANDLERS`, `parseSink`),
 * `ipc/lan-rpc.ts` (`FORBIDDEN_OVER_LAN`), `share/share-store.ts` (`ShareRecord`),
 * `share/share-inbox-store.ts` (`ShareInboxRow`), `share/share-format.ts` (`ShareFile`,
 * `ShareBody`, `VerifyResult`), `share/verify-share.ts` (`VerifyShareReport`),
 * `share/recipe-runner.ts` (`ReplayReport`, `MAX_REPLAY_STEPS`) and `share/share-keypair.ts`.
 */

export * from "./share/types.js";
export {
  validateShareApprovalRespond,
  validateSharePrune,
  validateShareReplay,
  validateShareVerify,
} from "./share/validate-actions.js";
export {
  validateShareCreate,
  validateShareGet,
  validateShareInbox,
  validateShareList,
  validateSharePubkey,
} from "./share/validate-records.js";
export {
  readShareApprovalRequest,
  shareApprovalRespondWireParams,
  shareCallOptions,
  shareCreateWireParams,
  shareSourceWireParams,
} from "./share/wire.js";
