import { afterEach, describe, expect, test } from "bun:test";

import { MockClient } from "../src/mock-client.ts";
import { NimbusClient } from "../src/nimbus-client.ts";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";
import { closeTestServers, serveNdjson, tempEndpoint } from "./_socket-harness.ts";

// Nimbus Phase 8.5: the connection kind (`session.declareKind`), and session titles and pins
// (`session.setTitle`, `session.setPinned`, the new `session.list` fields, `keptPinned` on clear-all).

afterEach(closeTestServers);

type Req = { id: string; method: string; params?: unknown };

/** A gateway that records every request and answers each method from `answers` (else `{}`). */
async function recordingGateway(
  answers: Record<string, (params: unknown) => { result?: unknown; error?: unknown }>,
): Promise<{ endpoint: string; seen: Req[] }> {
  const endpoint = tempEndpoint("nimbus-kind");
  const seen: Req[] = [];
  await serveNdjson(endpoint, (line, write) => {
    const req = JSON.parse(line) as Req;
    seen.push(req);
    const answer = answers[req.method]?.(req.params) ?? { result: {} };
    write(`${JSON.stringify({ jsonrpc: "2.0", id: req.id, ...answer })}\n`);
  });
  return { endpoint, seen };
}

describe("NimbusClient.open with a kind", () => {
  test("declares the kind as the first frame and records the kind the gateway kept", async () => {
    const { endpoint, seen } = await recordingGateway({
      "session.declareKind": () => ({ result: { kind: "editor" } }),
      "egress.head": () => ({ result: { head: "h", count: 1 } }),
    });
    const client = await NimbusClient.open({ socketPath: endpoint, kind: "editor" });
    expect(client.declaredKind).toBe("editor");
    await client.egressHead();
    expect(seen.map((r) => r.method)).toEqual(["session.declareKind", "egress.head"]);
    expect(seen[0]?.params).toEqual({ kind: "editor" });
    await client.close();
  });

  test("reports the kind the gateway kept, not the one asked for (first declaration wins)", async () => {
    const { endpoint } = await recordingGateway({
      "session.declareKind": () => ({ result: { kind: "cli" } }),
    });
    const client = await NimbusClient.open({ socketPath: endpoint, kind: "editor" });
    expect(client.declaredKind).toBe("cli");
    await client.close();
  });

  test("an unrecognised kind the gateway returns reads as unknown", async () => {
    const { endpoint } = await recordingGateway({
      "session.declareKind": () => ({ result: { kind: "something-new" } }),
    });
    const client = await NimbusClient.open({ socketPath: endpoint, kind: "editor" });
    expect(client.declaredKind).toBe("unknown");
    await client.close();
  });

  test("an older gateway without the method leaves the connection undeclared and open() still resolves", async () => {
    const { endpoint } = await recordingGateway({
      "session.declareKind": () => ({
        error: { code: -32601, message: "Method not found: session.declareKind" },
      }),
      "egress.head": () => ({ result: { head: "h", count: 1 } }),
    });
    const client = await NimbusClient.open({ socketPath: endpoint, kind: "editor" });
    expect(client.declaredKind).toBeUndefined();
    expect(await client.egressHead()).toEqual({ head: "h", count: 1 });
    await client.close();
  });

  test("any other declaration failure rejects open() and closes the connection", async () => {
    const { endpoint } = await recordingGateway({
      "session.declareKind": () => ({ error: { code: -32603, message: "boom" } }),
    });
    await expect(NimbusClient.open({ socketPath: endpoint, kind: "editor" })).rejects.toThrow(
      /boom/,
    );
  });

  test("without a kind nothing is declared", async () => {
    const { endpoint, seen } = await recordingGateway({
      "egress.head": () => ({ result: { head: "h", count: 1 } }),
    });
    const client = await NimbusClient.open({ socketPath: endpoint });
    expect(client.declaredKind).toBeUndefined();
    await client.egressHead();
    expect(seen.map((r) => r.method)).toEqual(["egress.head"]);
    await client.close();
  });
});

describe("sessionList with titles and pins", () => {
  test("reads title, pinned and pinnedAt", async () => {
    const ipc = new FakeIpc([
      {
        sessions: [
          {
            sessionId: "a",
            lastWriteAt: 5,
            chunkCount: 2,
            title: "Fix login",
            pinned: true,
            pinnedAt: 3,
          },
          {
            sessionId: "b",
            lastWriteAt: 9,
            chunkCount: 1,
            title: null,
            pinned: false,
            pinnedAt: null,
          },
        ],
      },
    ]);
    expect(await makeClient(ipc).sessionList()).toEqual({
      sessions: [
        {
          sessionId: "a",
          lastWriteAt: 5,
          chunkCount: 2,
          title: "Fix login",
          pinned: true,
          pinnedAt: 3,
        },
        {
          sessionId: "b",
          lastWriteAt: 9,
          chunkCount: 1,
          title: null,
          pinned: false,
          pinnedAt: null,
        },
      ],
    });
  });

  test("a gateway that predates titles and pins reads as untitled and unpinned", async () => {
    const ipc = new FakeIpc([{ sessions: [{ sessionId: "a", lastWriteAt: 5, chunkCount: 2 }] }]);
    expect(await makeClient(ipc).sessionList()).toEqual({
      sessions: [
        {
          sessionId: "a",
          lastWriteAt: 5,
          chunkCount: 2,
          title: null,
          pinned: false,
          pinnedAt: null,
        },
      ],
    });
  });

  test("a mistyped title is an IpcResponseError", async () => {
    const ipc = new FakeIpc([
      { sessions: [{ sessionId: "a", lastWriteAt: 5, chunkCount: 2, title: 7 }] },
    ]);
    await expect(makeClient(ipc).sessionList()).rejects.toBeInstanceOf(IpcResponseError);
  });
});

describe("sessionClear keptPinned", () => {
  test("clear-all reports how many pinned sessions were kept", async () => {
    const ipc = new FakeIpc([{ ok: true, cleared: "all", keptPinned: 2 }]);
    expect(await makeClient(ipc).sessionClear()).toEqual({
      ok: true,
      cleared: "all",
      keptPinned: 2,
    });
  });

  test("an older gateway's clear-all has no keptPinned, and a clear by id never has one", async () => {
    const ipc = new FakeIpc([
      { ok: true, cleared: "all" },
      { ok: true, cleared: "s1" },
    ]);
    const c = makeClient(ipc);
    expect(await c.sessionClear()).toEqual({ ok: true, cleared: "all" });
    expect(await c.sessionClear({ sessionId: "s1" })).toEqual({ ok: true, cleared: "s1" });
  });
});

describe("sessionSetTitle / sessionSetPinned", () => {
  test("sessionSetTitle sends session.setTitle and validates the echo", async () => {
    const ipc = new FakeIpc([{ ok: true, sessionId: "s1", title: "Fix login" }]);
    const out = await makeClient(ipc).sessionSetTitle({ sessionId: "s1", title: "Fix login" });
    expect(ipc.calls[0]).toEqual({
      method: "session.setTitle",
      params: { sessionId: "s1", title: "Fix login" },
    });
    expect(out).toEqual({ ok: true, sessionId: "s1", title: "Fix login" });
  });

  test("sessionSetTitle with null clears the title", async () => {
    const ipc = new FakeIpc([{ ok: true, sessionId: "s1", title: null }]);
    const out = await makeClient(ipc).sessionSetTitle({ sessionId: "s1", title: null });
    expect(ipc.calls[0]?.params).toEqual({ sessionId: "s1", title: null });
    expect(out.title).toBeNull();
  });

  test("sessionSetPinned sends session.setPinned and validates pinnedAt", async () => {
    const ipc = new FakeIpc([
      { ok: true, sessionId: "s1", pinned: true, pinnedAt: 42 },
      { ok: true, sessionId: "s1", pinned: false, pinnedAt: null },
    ]);
    const c = makeClient(ipc);
    expect(await c.sessionSetPinned({ sessionId: "s1", pinned: true })).toEqual({
      ok: true,
      sessionId: "s1",
      pinned: true,
      pinnedAt: 42,
    });
    expect(ipc.calls[0]).toEqual({
      method: "session.setPinned",
      params: { sessionId: "s1", pinned: true },
    });
    expect((await c.sessionSetPinned({ sessionId: "s1", pinned: false })).pinnedAt).toBeNull();
  });

  test("a malformed answer is an IpcResponseError", async () => {
    const ipc = new FakeIpc([{ ok: true, sessionId: "s1", pinned: "yes", pinnedAt: null }]);
    await expect(
      makeClient(ipc).sessionSetPinned({ sessionId: "s1", pinned: true }),
    ).rejects.toBeInstanceOf(IpcResponseError);
  });
});

describe("MockClient", () => {
  test("titles and pins echo, and declaredKind is the fixture's", async () => {
    const m = new MockClient({ declaredKind: "editor" });
    expect(m.declaredKind).toBe("editor");
    expect(await m.sessionSetTitle({ sessionId: "s", title: "t" })).toEqual({
      ok: true,
      sessionId: "s",
      title: "t",
    });
    const pinned = await m.sessionSetPinned({ sessionId: "s", pinned: true });
    expect(pinned.pinned).toBe(true);
    expect(typeof pinned.pinnedAt).toBe("number");
    expect((await m.sessionSetPinned({ sessionId: "s", pinned: false })).pinnedAt).toBeNull();
    expect(new MockClient().declaredKind).toBeUndefined();
  });
});
