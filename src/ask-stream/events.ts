/** Which notifications feed an `askStream`, and the event each payload becomes. */

import type { StreamEvent } from "../stream-events.js";

/** Reads a payload already matched to the stream; `null` drops a malformed one. */
type EventReader = (params: unknown) => StreamEvent | null;

function readToken(params: unknown): StreamEvent | null {
  const text = (params as { text?: unknown }).text;
  return typeof text === "string" ? { type: "token", text } : null;
}

function readDone(params: unknown): StreamEvent {
  const meta = (params as { meta?: { reply?: unknown; sessionId?: unknown } }).meta ?? {};
  const reply = typeof meta.reply === "string" ? meta.reply : "";
  const sessionId = typeof meta.sessionId === "string" ? meta.sessionId : "";
  return { type: "done", reply, sessionId };
}

function readError(params: unknown): StreamEvent {
  const p = params as { code?: unknown; error?: unknown };
  const code = typeof p.code === "string" ? p.code : "stream_error";
  const message = typeof p.error === "string" ? p.error : "Stream error";
  return { type: "error", code, message };
}

function readSubTask(params: unknown): StreamEvent | null {
  const p = params as { subTaskId?: unknown; status?: unknown; progress?: unknown };
  if (typeof p.subTaskId !== "string" || typeof p.status !== "string") return null;
  return typeof p.progress === "number"
    ? { type: "subTaskProgress", subTaskId: p.subTaskId, status: p.status, progress: p.progress }
    : { type: "subTaskProgress", subTaskId: p.subTaskId, status: p.status };
}

function readHitl(params: unknown): StreamEvent | null {
  const p = params as { requestId?: unknown; prompt?: unknown; details?: unknown };
  if (typeof p.requestId !== "string" || typeof p.prompt !== "string") return null;
  return { type: "hitlBatch", requestId: p.requestId, prompt: p.prompt, details: p.details };
}

export const STREAM_EVENT_ROUTES: readonly (readonly [method: string, read: EventReader])[] = [
  ["engine.streamToken", readToken],
  ["engine.streamDone", readDone],
  ["engine.streamError", readError],
  ["agent.subTaskProgress", readSubTask],
  ["agent.hitlBatch", readHitl],
  // The Gateway's own prompt. It names the stream only when this ask raised it; an older Gateway
  // never does, and a request without our id is dropped like any other stream's event.
  ["consent.request", readHitl],
];
