/** What the `share.*` methods put on the wire, and the reader of its consent request. */

import type {
  ShareApprovalRequest,
  ShareApprovalRespondParams,
  ShareCallOptions,
  ShareCreateParams,
  ShareReplayParams,
} from "./types.js";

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
