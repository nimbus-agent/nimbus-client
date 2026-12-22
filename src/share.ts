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

import type { CallOptions } from "./ipc-transport.js";
import {
  arr,
  bool,
  IpcResponseError,
  nullableNum,
  nullableStr,
  num,
  record,
  str,
  strArr,
  strictOptStr,
} from "./validate.js";

/** Per-call options for the share methods that wait on a consent, a file or a fetch. */
export type ShareCallOptions = CallOptions;

/** Where `share.create` delivers the signed share. Default: `{ type: "file" }` with no path. */
export type ShareSink =
  /**
   * Writes the share to `path` on the gateway's machine; without a path it is only persisted. A
   * failed write throws after the share is already signed and persisted. Since Nimbus#2483 the
   * path must be absolute (`-32602` otherwise); a Windows device or verbatim path is refused,
   * except `\\?\X:\`.
   */
  | { type: "file"; path?: string }
  /**
   * POSTs to the config-pinned `[share.http_sink]` URL. With none configured the call throws
   * `ERR_SHARE_HTTP_SINK_UNCONFIGURED`, but only after consent, signing and persisting: the share
   * is stored either way.
   */
  | { type: "http" }
  /** Sends the share to a federation peer. */
  | { type: "peer"; peerId: string };

/** Parameters for {@link NimbusClient.shareCreate}. */
export type ShareCreateParams = {
  sessionId: string;
  /** Default `transcript`. */
  kind?: "transcript" | "recipe";
  sink?: ShareSink;
  /** Expiry, in milliseconds from now. Absent, `0` or negative means the share never expires. */
  expiresMs?: number;
  /** Literal strings to redact, on top of the gateway's own redaction. */
  redact?: string[];
};

/** Result of {@link NimbusClient.shareCreate}. A denial resolves, it does not throw. */
export type ShareCreateResult =
  | {
      status: "ok";
      contentHash: string;
      /** Present only for a `peer` sink: whether the peer took it (the share is kept either way). */
      delivered?: boolean;
    }
  | { status: "rejected" };

/** One share this gateway created. Unknown keys pass through. */
export type ShareRecord = {
  id: number;
  contentHash: string;
  kind: "transcript" | "recipe" | (string & {});
  sessionId: string | null;
  createdAt: number;
  expiresAt: number | null;
  redactionSet: string[];
  provenance: unknown;
  /** The signed body, as JSON text. */
  bodyJson: string;
  /** The signature, as JSON text. */
  sigJson: string;
  sink: "file" | "http" | "peer" | (string & {});
};

/** Parameters for {@link NimbusClient.shareList}. */
export type ShareListParams = {
  /** Include expired shares too. */
  includeExpired?: boolean;
};

/** Result of {@link NimbusClient.shareList}: newest first, at most 100. Unknown keys pass through. */
export type ShareListResult = { shares: ShareRecord[] };

/** Result of {@link NimbusClient.shareGet}. Unknown keys pass through. */
export type ShareGetResult = { share: ShareRecord | null };

/** A turn of a shared transcript. Unknown keys pass through. */
export type ShareTurn = {
  role: "user" | "assistant" | (string & {});
  text: string;
  timestamp: number;
};

/** A tool call of a shared transcript. Unknown keys pass through. */
export type ShareToolCall = { toolId: string; service: string; params: unknown; status: string };

/** The signed body of a share file. Unknown keys pass through. */
export type ShareBody = {
  kind: "transcript" | "recipe" | (string & {});
  sessionId: string;
  createdAt: number;
  expiresAt: number | null;
  redactionSet: string[];
  origin: { label: string; pubkey: string };
  turns?: ShareTurn[];
  toolCalls?: ShareToolCall[];
  recipe?: unknown;
};

/** One gateway that forwarded a share. Unknown keys pass through. */
export type ShareForwardingHop = { gatewayLabel: string; pubkey: string; sig: string };

/** A share file (`nimbus-share/v1`). Unknown keys pass through. */
export type ShareFile = {
  format: string;
  contentHash: string;
  body: ShareBody;
  sig: { alg: "ed25519" | (string & {}); pubkey: string; signature: string };
  forwarding: { hops: number; chain: ShareForwardingHop[] };
};

/** A share received from a federation peer: an inert artifact. Unknown keys pass through. */
export type ShareInboxRow = {
  id: number;
  recipientPubkey: string;
  contentHash: string;
  direction: "pending" | "received" | (string & {});
  share: ShareFile;
  originLabel: string;
  hops: number;
  receivedAt: number;
  status: string;
};

/** Parameters for {@link NimbusClient.shareInbox}. */
export type ShareInboxParams = {
  /** Every received share; otherwise the newest 200. */
  all?: boolean;
};

/** A received row this client could not validate, kept rather than dropped. */
export type ShareInboxInvalidRow = {
  /** The row's `id` when it is a finite number, else `null`. */
  id: number | null;
  /** Why it failed validation. */
  error: string;
  /** The row as the gateway sent it. */
  raw: unknown;
};

/**
 * Result of {@link NimbusClient.shareInbox}: newest first. Unknown keys pass through. Received
 * rows are peer data, and no RPC deletes one, so a row that fails validation goes to `invalid`
 * (always present, possibly empty) instead of failing the whole call; it is never dropped.
 */
export type ShareInboxResult = { inbox: ShareInboxRow[]; invalid: ShareInboxInvalidRow[] };

/** Result of {@link NimbusClient.sharePubkey}. Unknown keys pass through. */
export type SharePubkeyResult = {
  /** The share signing public key, base64. */
  pubkey: string;
};

/**
 * The share to verify or replay: a URL (`http://` or `https://`, fetched by the gateway) or a local
 * path on the gateway's machine as `input`, or the file's bytes as base64.
 */
export type ShareSource = { input: string; bytesB64?: never } | { bytesB64: string; input?: never };

/** Parameters for {@link NimbusClient.shareVerify}. */
export type ShareVerifyParams =
  | { input: string; bytesB64?: never }
  | { bytesB64: string; input?: never };

/** Result of {@link NimbusClient.shareVerify}. Unknown keys pass through. */
export type ShareVerifyResult = {
  ok: boolean;
  signatureValid: boolean;
  contentHashValid: boolean;
  expired: boolean;
  errors: string[];
  /** The share's self-declared origin: untrusted until `signatureValid`. Absent when unreadable. */
  origin?: { label: string; pubkey: string };
  /** Advisory only: a bad hop never changes `ok`. Absent without a forwarding envelope. */
  forwarding?: { hops: number; chainValid: boolean; hopsValid: number };
};

/** Parameters for {@link NimbusClient.shareReplay}. */
export type ShareReplayParams = ShareSource & {
  /** Replay a share that fails verification; otherwise it is refused (`ERR_UNVERIFIED_SHARE`). */
  allowUnsigned?: boolean;
};

/** How one replayed step went. */
export type ShareReplayStepStatus =
  | "match"
  | "diverged"
  | "missing-connector"
  | "skipped-non-read"
  | "skipped-invalid-params"
  | "error";

/** One replayed step. Unknown keys pass through. */
export type ShareReplayStep = {
  stepId: string;
  tool: string;
  service: string;
  status: ShareReplayStepStatus | (string & {});
  /** The status recorded in the shared artifact. */
  originalStatus: string;
  /** A note: the connector for `missing-connector`, the message for `error`; absent when none. */
  detail?: string;
};

/** Step counts of a replay. Unknown keys pass through. */
export type ShareReplaySummary = {
  total: number;
  match: number;
  diverged: number;
  missingConnector: number;
  skippedNonRead: number;
  skippedInvalidParams: number;
  error: number;
  /** Steps beyond the 256-step ceiling, not run. */
  capped: number;
};

/** Result of {@link NimbusClient.shareReplay}. Unknown keys pass through. */
export type ShareReplayResult = {
  verify: ShareVerifyResult;
  report: {
    /** From the third-party share file: `null` when it does not carry a string. */
    sourceSessionId: string | null;
    steps: ShareReplayStep[];
    summary: ShareReplaySummary;
  };
};

/** Result of {@link NimbusClient.sharePrune}. Unknown keys pass through. */
export type SharePruneResult = {
  /** How many expired share records were deleted. */
  removed: number;
};

/**
 * A `share.approvalRequest` the Gateway sent this connection (Nimbus#2483): the owner's consent for
 * a share it is about to sign. Unknown keys pass through.
 */
export type ShareApprovalRequest = {
  /** Answer it with {@link NimbusClient.shareApprovalRespond}. */
  requestId: string;
  /** The session shared; `""` for a federation forward. */
  sessionId: string;
  kind: "transcript" | "recipe" | "forward" | (string & {});
  /** The redacted body that would be signed, as the Gateway built it. Third-party text. */
  preview: unknown;
  /** The redaction categories applied. */
  redactionSet: string[];
  sink: "file" | "http" | "peer" | (string & {});
  /** Where it goes: the file path (`null`: a file sink with no path), the http host, or the peer id. */
  destination: string | null;
  /** The share being forwarded; present on a forward only. */
  contentHash?: string;
};

/** Parameters for {@link NimbusClient.shareApprovalRespond}. */
export type ShareApprovalRespondParams = {
  requestId: string;
  /** Only `true` approves. */
  approved: boolean;
};

/** Result of {@link NimbusClient.shareApprovalRespond}. Unknown keys pass through. */
export type ShareApprovalRespondResult = {
  /** `false`: no such pending request, or one this connection may not answer. */
  matched: boolean;
};

/**
 * Read a `share.approvalRequest` notification, or `null` for a malformed one. A request with no
 * `destination` key comes from a pre-#2483 Gateway, which broadcast it to every connection; it is
 * dropped so a consumer never answers a share it did not start.
 */
export function readShareApprovalRequest(params: unknown): ShareApprovalRequest | null {
  if (typeof params !== "object" || params === null || Array.isArray(params)) return null;
  const p = params as Record<string, unknown>;
  const { requestId, sessionId, kind, sink, redactionSet, destination, contentHash } = p;
  if (
    typeof requestId !== "string" ||
    typeof sessionId !== "string" ||
    typeof kind !== "string" ||
    typeof sink !== "string"
  ) {
    return null;
  }
  if (!Array.isArray(redactionSet) || !redactionSet.every((r) => typeof r === "string")) {
    return null;
  }
  if (!("destination" in p) || (destination !== null && typeof destination !== "string")) {
    return null;
  }
  if ("contentHash" in p && typeof contentHash !== "string") return null;
  return {
    ...p,
    requestId,
    sessionId,
    kind,
    preview: p["preview"],
    redactionSet: [...redactionSet] as string[],
    sink,
    destination: destination as string | null,
    ...(typeof contentHash === "string" ? { contentHash } : {}),
  };
}

/** The wire object for `share.approvalRespond`: exactly the two keys. */
export function shareApprovalRespondWireParams(
  params: ShareApprovalRespondParams,
): Record<string, unknown> {
  return { requestId: params.requestId, approved: params.approved };
}

/** The wire object for `share.create`: absent fields are omitted. */
export function shareCreateWireParams(params: ShareCreateParams): Record<string, unknown> {
  return {
    sessionId: params.sessionId,
    ...(params.kind === undefined ? {} : { kind: params.kind }),
    ...(params.sink === undefined ? {} : { sink: params.sink }),
    ...(params.expiresMs === undefined ? {} : { expiresMs: params.expiresMs }),
    ...(params.redact === undefined ? {} : { redact: params.redact }),
  };
}

/** The wire object for `share.verify` and `share.replay`: only the source given, and the flag if set. */
export function shareSourceWireParams(params: ShareReplayParams): Record<string, unknown> {
  return {
    ...(params.input === undefined ? {} : { input: params.input }),
    ...(params.bytesB64 === undefined ? {} : { bytesB64: params.bytesB64 }),
    ...(params.allowUnsigned === undefined ? {} : { allowUnsigned: params.allowUnsigned }),
  };
}

/** `undefined` when no `timeoutMs` was given, so nothing is forwarded. */
export function shareCallOptions(opts: ShareCallOptions): { timeoutMs: number } | undefined {
  return opts.timeoutMs === undefined ? undefined : { timeoutMs: opts.timeoutMs };
}

/**
 * `status` is closed on purpose, a deliberate exception to keeping unknown enum members (D3): it
 * decides whether `contentHash` is required, and an unknown value cannot be narrowed safely. An
 * `IpcResponseError` from here does NOT mean nothing was created: the gateway may already have
 * signed, persisted and delivered the share. Check `share.list` rather than blindly retrying.
 */
export function validateShareCreate(method: string, v: unknown): ShareCreateResult {
  const o = record(method, v);
  const status = o["status"];
  if (status === "rejected") return { ...o, status: "rejected" };
  if (status !== "ok") throw new IpcResponseError(method, '"status" must be "ok" or "rejected"');
  const delivered = o["delivered"];
  if (delivered !== undefined && typeof delivered !== "boolean") {
    throw new IpcResponseError(method, '"delivered" must be a boolean when present');
  }
  const out = { ...o, status: "ok" as const, contentHash: str(method, o, "contentHash") };
  return delivered === undefined ? out : { ...out, delivered };
}

function shareRecord(method: string, v: unknown): ShareRecord {
  const o = record(method, v);
  return {
    ...o,
    id: num(method, o, "id"),
    contentHash: str(method, o, "contentHash"),
    kind: str(method, o, "kind"),
    sessionId: nullableStr(method, o, "sessionId"),
    createdAt: num(method, o, "createdAt"),
    expiresAt: nullableNum(method, o, "expiresAt"),
    redactionSet: strArr(method, o, "redactionSet"),
    provenance: o["provenance"],
    bodyJson: str(method, o, "bodyJson"),
    sigJson: str(method, o, "sigJson"),
    sink: str(method, o, "sink"),
  };
}

export function validateShareList(method: string, v: unknown): ShareListResult {
  const o = record(method, v);
  return { ...o, shares: arr(method, o["shares"]).map((s) => shareRecord(method, s)) };
}

export function validateShareGet(method: string, v: unknown): ShareGetResult {
  const o = record(method, v);
  const s = o["share"];
  return { ...o, share: s === null ? null : shareRecord(method, s) };
}

function origin(method: string, v: unknown): { label: string; pubkey: string } {
  const o = record(method, v);
  return { ...o, label: str(method, o, "label"), pubkey: str(method, o, "pubkey") };
}

function shareBody(method: string, v: unknown): ShareBody {
  const o = record(method, v);
  const out: ShareBody = {
    ...o,
    kind: str(method, o, "kind"),
    sessionId: str(method, o, "sessionId"),
    createdAt: num(method, o, "createdAt"),
    expiresAt: nullableNum(method, o, "expiresAt"),
    redactionSet: strArr(method, o, "redactionSet"),
    origin: origin(method, o["origin"]),
  };
  if (o["turns"] !== undefined) {
    out.turns = arr(method, o["turns"]).map((t) => {
      const r = record(method, t);
      return {
        ...r,
        role: str(method, r, "role"),
        text: str(method, r, "text"),
        timestamp: num(method, r, "timestamp"),
      };
    });
  }
  if (o["toolCalls"] !== undefined) {
    out.toolCalls = arr(method, o["toolCalls"]).map((t) => {
      const r = record(method, t);
      return {
        ...r,
        toolId: str(method, r, "toolId"),
        service: str(method, r, "service"),
        params: r["params"],
        status: str(method, r, "status"),
      };
    });
  }
  return out;
}

function shareFile(method: string, v: unknown): ShareFile {
  const o = record(method, v);
  const sig = record(method, o["sig"]);
  const fwd = record(method, o["forwarding"]);
  return {
    ...o,
    format: str(method, o, "format"),
    contentHash: str(method, o, "contentHash"),
    body: shareBody(method, o["body"]),
    sig: {
      ...sig,
      alg: str(method, sig, "alg"),
      pubkey: str(method, sig, "pubkey"),
      signature: str(method, sig, "signature"),
    },
    forwarding: {
      ...fwd,
      hops: num(method, fwd, "hops"),
      chain: arr(method, fwd["chain"]).map((h) => {
        const r = record(method, h);
        return {
          ...r,
          gatewayLabel: str(method, r, "gatewayLabel"),
          pubkey: str(method, r, "pubkey"),
          sig: str(method, r, "sig"),
        };
      }),
    },
  };
}

function inboxRow(method: string, x: unknown): ShareInboxRow {
  const r = record(method, x);
  return {
    ...r,
    id: num(method, r, "id"),
    recipientPubkey: str(method, r, "recipientPubkey"),
    contentHash: str(method, r, "contentHash"),
    direction: str(method, r, "direction"),
    share: shareFile(method, r["share"]),
    originLabel: str(method, r, "originLabel"),
    hops: num(method, r, "hops"),
    receivedAt: num(method, r, "receivedAt"),
    status: str(method, r, "status"),
  };
}

/**
 * Strict on the envelope (an object with an `inbox` array); per row, lenient: a row that fails
 * validation (an `IpcResponseError`) is reported in `invalid` with its error and raw value, never
 * dropped silently. Any other error is rethrown.
 */
export function validateShareInbox(method: string, v: unknown): ShareInboxResult {
  const o = record(method, v);
  const inbox: ShareInboxRow[] = [];
  const invalid: ShareInboxInvalidRow[] = [];
  for (const x of arr(method, o["inbox"])) {
    try {
      inbox.push(inboxRow(method, x));
    } catch (e) {
      // Only a validation failure is the row's fault; anything else is a bug, not peer data.
      if (!(e instanceof IpcResponseError)) throw e;
      const rawId =
        typeof x === "object" && x !== null ? (x as Record<string, unknown>)["id"] : undefined;
      const id = typeof rawId === "number" && Number.isFinite(rawId) ? rawId : null;
      invalid.push({ id, error: e.message, raw: x });
    }
  }
  return { ...o, inbox, invalid };
}

export function validateSharePubkey(method: string, v: unknown): SharePubkeyResult {
  const o = record(method, v);
  return { ...o, pubkey: str(method, o, "pubkey") };
}

export function validateShareVerify(method: string, v: unknown): ShareVerifyResult {
  const o = record(method, v);
  const out: ShareVerifyResult = {
    ...o,
    ok: bool(method, o, "ok"),
    signatureValid: bool(method, o, "signatureValid"),
    contentHashValid: bool(method, o, "contentHashValid"),
    expired: bool(method, o, "expired"),
    errors: strArr(method, o, "errors"),
  };
  if (o["origin"] !== undefined) out.origin = origin(method, o["origin"]);
  if (o["forwarding"] !== undefined) {
    const f = record(method, o["forwarding"]);
    out.forwarding = {
      ...f,
      hops: num(method, f, "hops"),
      chainValid: bool(method, f, "chainValid"),
      hopsValid: num(method, f, "hopsValid"),
    };
  }
  return out;
}

export function validateShareReplay(method: string, v: unknown): ShareReplayResult {
  const o = record(method, v);
  const rep = record(method, o["report"]);
  const s = record(method, rep["summary"]);
  return {
    ...o,
    verify: validateShareVerify(method, o["verify"]),
    report: {
      ...rep,
      sourceSessionId: typeof rep["sourceSessionId"] === "string" ? rep["sourceSessionId"] : null,
      steps: arr(method, rep["steps"]).map((x) => {
        const r = record(method, x);
        const detail = strictOptStr(method, r, "detail");
        const step: ShareReplayStep = {
          ...r,
          stepId: str(method, r, "stepId"),
          tool: str(method, r, "tool"),
          service: str(method, r, "service"),
          status: str(method, r, "status"),
          originalStatus: str(method, r, "originalStatus"),
        };
        return detail === undefined ? step : { ...step, detail };
      }),
      summary: {
        ...s,
        total: num(method, s, "total"),
        match: num(method, s, "match"),
        diverged: num(method, s, "diverged"),
        missingConnector: num(method, s, "missingConnector"),
        skippedNonRead: num(method, s, "skippedNonRead"),
        skippedInvalidParams: num(method, s, "skippedInvalidParams"),
        error: num(method, s, "error"),
        capped: num(method, s, "capped"),
      },
    },
  };
}

export function validateSharePrune(method: string, v: unknown): SharePruneResult {
  const o = record(method, v);
  return { ...o, removed: num(method, o, "removed") };
}

export function validateShareApprovalRespond(
  method: string,
  v: unknown,
): ShareApprovalRespondResult {
  const o = record(method, v);
  return { ...o, matched: bool(method, o, "matched") };
}
