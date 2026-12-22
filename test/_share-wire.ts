// Wire samples of shares for the share test files.

export type R = Record<string, unknown>;

// Synthetic replies in the shapes `share-rpc.ts` returns (`share/share-store.ts`, `share-inbox-store.ts`,
// `share-format.ts`, `verify-share.ts`, `recipe-runner.ts`).
export const rec = (over: R = {}): R => ({
  id: 1,
  contentHash: "h1",
  kind: "transcript",
  sessionId: "s1",
  createdAt: 1,
  expiresAt: null,
  redactionSet: ["email"],
  provenance: { any: "thing" },
  bodyJson: "{}",
  sigJson: "{}",
  sink: "file",
  ...over,
});

export const body = (over: R = {}): R => ({
  kind: "transcript",
  sessionId: "s1",
  createdAt: 1,
  expiresAt: 2,
  redactionSet: [],
  origin: { label: "host", pubkey: "pk" },
  ...over,
});

export const file = (over: R = {}): R => ({
  format: "nimbus-share/v1",
  contentHash: "h1",
  body: body(),
  sig: { alg: "ed25519", pubkey: "pk", signature: "sg" },
  forwarding: { hops: 1, chain: [{ gatewayLabel: "g", pubkey: "pk2", sig: "s2" }] },
  ...over,
});

export const row = (over: R = {}): R => ({
  id: 3,
  recipientPubkey: "@self",
  contentHash: "h1",
  direction: "received",
  share: file(),
  originLabel: "host",
  hops: 1,
  receivedAt: 5,
  status: "viewable",
  ...over,
});

export const verify = (over: R = {}): R => ({
  ok: true,
  signatureValid: true,
  contentHashValid: true,
  expired: false,
  errors: [],
  ...over,
});

export const step = (over: R = {}): R => ({
  stepId: "1",
  tool: "github_list",
  service: "github",
  status: "match",
  originalStatus: "ok",
  ...over,
});

export const summary = (over: R = {}): R => ({
  total: 1,
  match: 1,
  diverged: 0,
  missingConnector: 0,
  skippedNonRead: 0,
  skippedInvalidParams: 0,
  error: 0,
  capped: 0,
  ...over,
});

export const replay = (over: R = {}, reportOver: R = {}): R => ({
  verify: verify(),
  report: { sourceSessionId: "s1", steps: [step()], summary: summary(), ...reportOver },
  ...over,
});
