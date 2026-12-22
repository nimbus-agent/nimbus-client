/** The params and replies of the `share.*` methods. */

import type { CallOptions } from "../ipc-transport.js";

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
