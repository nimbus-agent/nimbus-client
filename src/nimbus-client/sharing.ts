/**
 * Signed shares of sessions (`share.*`) and the consent that releases them.
 */

import {
  readShareApprovalRequest,
  type ShareApprovalRequest,
  type ShareApprovalRespondParams,
  type ShareApprovalRespondResult,
  type ShareCallOptions,
  type ShareCreateParams,
  type ShareCreateResult,
  type ShareGetResult,
  type ShareInboxParams,
  type ShareInboxResult,
  type ShareListParams,
  type ShareListResult,
  type SharePruneResult,
  type SharePubkeyResult,
  type ShareReplayParams,
  type ShareReplayResult,
  type ShareVerifyParams,
  type ShareVerifyResult,
  shareApprovalRespondWireParams,
  shareCallOptions,
  shareCreateWireParams,
  shareSourceWireParams,
  validateShareApprovalRespond,
  validateShareCreate,
  validateShareGet,
  validateShareInbox,
  validateShareList,
  validateSharePrune,
  validateSharePubkey,
  validateShareReplay,
  validateShareVerify,
} from "../share.js";
import { ConnectorClient } from "./connectors.js";
import { ipcOf } from "./core.js";
import { subscribeToNotifications } from "./subscribe.js";

export class SharingClient extends ConnectorClient {
  /**
   * Create a signed share of a session (`share.create`): its transcript (default) or its tool-call
   * recipe, redacted (plus any `redact` literals), then put to the owner for consent. **It writes
   * and delivers:** once approved the gateway signs and persists the share and hands it to the sink
   * — a `file` sink writes it to the given path on the gateway's machine (YAML for a recipe or a
   * `.yaml` path), an `http` sink POSTs it to the config-pinned `[share.http_sink]` URL, a `peer`
   * sink sends it to a federation peer. A denied or unanswered consent **resolves**
   * `{ status: "rejected" }` (nothing signed or persisted) rather than throwing. `delivered` is
   * present only for a `peer` sink. The sink runs after consent, signing and persisting, so an
   * unconfigured `http` sink (`ERR_SHARE_HTTP_SINK_UNCONFIGURED`), a failed POST or a failed file
   * write throws with the share already stored. Any error here — including an `IpcResponseError`
   * for a `status` other than `ok`/`rejected`, deliberately not kept as a string — does NOT mean
   * nothing was created: check {@link shareList} before retrying. Since Nimbus#2483 it needs a
   * declared kind (`cli`, `ui` or `editor`; otherwise `ERR_SHARE_FORBIDDEN_CLIENT`), a `file`
   * sink's path must be absolute on the gateway's machine, and the consent request
   * (`share.approvalRequest`) comes to this connection: answer it through
   * {@link subscribeShareApprovalRequest} and {@link shareApprovalRespond}, matching it to this
   * call as `src/share.ts` describes. Refused over the LAN. The call waits on the consent, up to
   * 120 s: pass `{ timeoutMs }` above 120,000, or `0` to disable the timeout, since the default
   * 30 s gives up while the prompt is still open and an approval after that still signs, persists
   * and delivers. `expiresMs` of `0` or less means no expiry.
   */
  async shareCreate(
    params: ShareCreateParams,
    opts: ShareCallOptions = {},
  ): Promise<ShareCreateResult> {
    const raw = await ipcOf(this).call(
      "share.create",
      shareCreateWireParams(params),
      shareCallOptions(opts),
    );
    return validateShareCreate("share.create", raw);
  }

  /**
   * The shares this gateway created (`share.list`), newest first, at most 100; expired ones only
   * with `includeExpired`. Read-only, from the local database.
   */
  async shareList(params: ShareListParams = {}): Promise<ShareListResult> {
    const raw = await ipcOf(this).call(
      "share.list",
      params.includeExpired === undefined ? {} : { includeExpired: params.includeExpired },
    );
    return validateShareList("share.list", raw);
  }

  /**
   * Shares received from federation peers (`share.inbox`), newest first: the newest 200, or every
   * one with `all`. Inert artifacts; read-only, from the local database. These rows are peer data
   * and no RPC deletes one, so a row that fails validation does not fail the call: it is reported in
   * `invalid` (`{ id, error, raw }`, always present), never dropped.
   */
  async shareInbox(params: ShareInboxParams = {}): Promise<ShareInboxResult> {
    const raw = await ipcOf(this).call(
      "share.inbox",
      params.all === undefined ? {} : { all: params.all },
    );
    return validateShareInbox("share.inbox", raw);
  }

  /**
   * One created share by content hash (`share.get`); `{ share: null }` when none has it.
   * Read-only.
   */
  async shareGet(contentHash: string): Promise<ShareGetResult> {
    const raw = await ipcOf(this).call("share.get", { contentHash });
    return validateShareGet("share.get", raw);
  }

  /**
   * The share signing public key (`share.pubkey`), base64. **It writes on its first call:** the
   * gateway creates the Ed25519 keypair and stores it in the Vault. The private key never leaves it.
   */
  async sharePubkey(): Promise<SharePubkeyResult> {
    const raw = await ipcOf(this).call("share.pubkey", {});
    return validateSharePubkey("share.pubkey", raw);
  }

  /**
   * Verify a share file (`share.verify`): its signature, content hash and expiry, with its declared
   * origin and an advisory forwarding check. **It reaches outward:** `input` is a URL the gateway
   * fetches (SSRF-safe) or a path on the gateway's machine it reads; `bytesB64` sends the bytes
   * instead. Bytes that are not a share resolve a not-ok report rather than throwing. Pass
   * `{ timeoutMs }` to bound a slow fetch (`0` disables the timeout).
   */
  async shareVerify(
    params: ShareVerifyParams,
    opts: ShareCallOptions = {},
  ): Promise<ShareVerifyResult> {
    const raw = await ipcOf(this).call(
      "share.verify",
      shareSourceWireParams(params),
      shareCallOptions(opts),
    );
    return validateShareVerify("share.verify", raw);
  }

  /**
   * Replay a share (`share.replay`): verify it, then re-run its read-only tool calls locally and
   * compare each step with the original. **It reaches outward:** the steps run against the owner's
   * credentialed connectors (at most 256; tools outside the read-only allowlist are skipped), and
   * `input` is fetched or read as in {@link shareVerify}. A share that fails verification is refused
   * (`ERR_UNVERIFIED_SHARE`) unless `allowUnsigned`. Pass `{ timeoutMs }` to bound it (`0`
   * disables the timeout).
   */
  async shareReplay(
    params: ShareReplayParams,
    opts: ShareCallOptions = {},
  ): Promise<ShareReplayResult> {
    const raw = await ipcOf(this).call(
      "share.replay",
      shareSourceWireParams(params),
      shareCallOptions(opts),
    );
    return validateShareReplay("share.replay", raw);
  }

  /**
   * Delete the expired share records (`share.prune`). **It writes.** Resolves how many were
   * removed. Refused over the LAN, and since Nimbus#2483 to any connection kind but `cli` and `ui`
   * (`ERR_SHARE_FORBIDDEN_CLIENT`).
   */
  async sharePrune(): Promise<SharePruneResult> {
    const raw = await ipcOf(this).call("share.prune", {});
    return validateSharePrune("share.prune", raw);
  }

  /**
   * Answer a share consent request (`share.approvalRespond`). **Approving lets the gateway sign,
   * persist and deliver the share.** Only `approved: true` approves. Since Nimbus#2483 a `cli` or
   * `ui` connection may answer any request and an `editor` only one its own connection raised;
   * `{ matched: false }` means no such pending request or one this connection may not answer. Any
   * other kind is refused with `ERR_SHARE_FORBIDDEN_CLIENT`. An older Gateway lets any connection
   * answer any request: answer only a request tied to a `shareCreate` this connection started.
   */
  async shareApprovalRespond(
    params: ShareApprovalRespondParams,
  ): Promise<ShareApprovalRespondResult> {
    const raw = await ipcOf(this).call(
      "share.approvalRespond",
      shareApprovalRespondWireParams(params),
    );
    return validateShareApprovalRespond("share.approvalRespond", raw);
  }

  /**
   * Observe the share consent requests the gateway sends this connection
   * (`share.approvalRequest`): one per {@link shareCreate} this connection started, and on a `cli`
   * connection also federation forwards and desktop creates. A malformed request is dropped, and
   * so is one with no `destination` (a pre-#2483 Gateway, which broadcast every request to every
   * connection). Match a request to the create it belongs to before answering: see `src/share.ts`.
   * `preview` is the redacted body, third-party text.
   */
  subscribeShareApprovalRequest(handler: (req: ShareApprovalRequest) => void): {
    dispose(): void;
  } {
    return subscribeToNotifications(
      ipcOf(this),
      [["share.approvalRequest", readShareApprovalRequest]],
      handler,
    );
  }
}
