// Request timeouts and write failures.

import { describe, expect, test } from "bun:test";
import { effectiveTimeoutMs, IPCClient } from "../src/ipc-transport.ts";
import { INTERNAL_FAKE_PATH } from "./_ipc-transport.ts";

describe("IPCClient.call timeout + write failure", () => {
  type Connectable = {
    connected: boolean;
    netSocket: { write: (s: string) => void; end: () => void } | null;
  };

  test("call() rejects when the request timeout elapses with no response", async () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH, { requestTimeoutMs: 30 });
    const ic = c as unknown as Connectable;
    ic.connected = true;
    ic.netSocket = { write: () => undefined, end: () => undefined };
    await expect(c.call("hang", {})).rejects.toThrow(/timed out after 30ms/);
  });

  test("call() rejects immediately when the transport has no socket to write to", async () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH);
    const ic = c as unknown as Connectable;
    // Report connected but leave both sockets null — rawWrite cannot send.
    ic.connected = true;
    await expect(c.call("orphan", {})).rejects.toThrow(/write failed/);
  });

  test("requestTimeoutMs: 0 disables the timeout (call stays pending)", async () => {
    const c = new IPCClient(INTERNAL_FAKE_PATH, { requestTimeoutMs: 0 });
    const ic = c as unknown as Connectable;
    ic.connected = true;
    ic.netSocket = { write: () => undefined, end: () => undefined };
    const pending = c.call("hang", {});
    // Attach a handler so the eventual rejection (from disconnect) isn't unhandled.
    const settled = pending.then(
      () => "resolved",
      () => "rejected",
    );
    const race = await Promise.race([
      settled,
      new Promise<string>((r) => {
        setTimeout(() => r("still-pending"), 80);
      }),
    ]);
    expect(race).toBe("still-pending");
    // Clean up: settle the still-pending call so nothing dangles after the test.
    await c.disconnect();
    expect(await settled).toBe("rejected");
  });
});

describe("IPCClient.call per-call timeout", () => {
  type Connectable = {
    connected: boolean;
    netSocket: { write: (s: string) => void; end: () => void } | null;
  };

  function hungClient(requestTimeoutMs: number): IPCClient {
    const c = new IPCClient(INTERNAL_FAKE_PATH, { requestTimeoutMs });
    const ic = c as unknown as Connectable;
    ic.connected = true;
    ic.netSocket = { write: () => undefined, end: () => undefined };
    return c;
  }

  /** Settles to a label, or "still-pending" after `ms`. */
  async function stateAfter(p: Promise<unknown>, ms: number): Promise<string> {
    const settled = p.then(
      () => "resolved",
      (e: unknown) => (e instanceof Error ? e.message : "rejected"),
    );
    return await Promise.race([
      settled,
      new Promise<string>((r) => {
        setTimeout(() => r("still-pending"), ms);
      }),
    ]);
  }

  test("a per-call timeoutMs shorter than the connection's fires first", async () => {
    const c = hungClient(5_000);
    const err = await c.call("hang", {}, { timeoutMs: 20 }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    // The exact prefix ProvingIPCClient's `isTimeout` matches on.
    expect((err as Error).message.startsWith("IPC request timed out after")).toBe(true);
    expect((err as Error).message).toBe("IPC request timed out after 20ms: hang");
    await c.disconnect();
  });

  test("a per-call timeoutMs longer than the connection's outlives the connection default", async () => {
    const c = hungClient(20);
    const pending = c.call("hang", {}, { timeoutMs: 5_000 });
    pending.catch(() => undefined);
    // Well past the connection's 20 ms: still waiting on its own 5 s budget.
    expect(await stateAfter(pending, 80)).toBe("still-pending");
    await c.disconnect();
    await expect(pending).rejects.toThrow();
  });

  test("a per-call timeoutMs of 0 disables the timeout for that call", async () => {
    const c = hungClient(20);
    const pending = c.call("hang", {}, { timeoutMs: 0 });
    pending.catch(() => undefined);
    expect(await stateAfter(pending, 80)).toBe("still-pending");
    await c.disconnect();
    await expect(pending).rejects.toThrow();
  });

  test("absent opts (or absent timeoutMs) leave the connection's timeout in force", async () => {
    const c = hungClient(20);
    await expect(c.call("hang", {})).rejects.toThrow("IPC request timed out after 20ms: hang");
    await expect(c.call("hang", {}, {})).rejects.toThrow("IPC request timed out after 20ms: hang");
  });
  // `setTimeout` fires a delay above 2^31 − 1 (or a non-number delay) after about 1 ms: each of
  // these must leave the call waiting, never time it out at once.
  for (const t of [Number.POSITIVE_INFINITY, Number.NaN, 3e9, Number.MAX_SAFE_INTEGER, 0]) {
    test(`a per-call timeoutMs of ${t} does not time the call out at once`, async () => {
      const c = hungClient(5_000);
      const pending = c.call("hang", {}, { timeoutMs: t });
      pending.catch(() => undefined);
      expect(await stateAfter(pending, 60)).toBe("still-pending");
      await c.disconnect();
      await expect(pending).rejects.toThrow();
    });

    test(`a connection requestTimeoutMs of ${t} does not time a call out at once`, async () => {
      const c = hungClient(t);
      const pending = c.call("hang", {});
      pending.catch(() => undefined);
      expect(await stateAfter(pending, 60)).toBe("still-pending");
      await c.disconnect();
      await expect(pending).rejects.toThrow();
    });
  }
});

describe("effectiveTimeoutMs", () => {
  test("0, negative and non-finite values disable the timeout", () => {
    for (const t of [0, -1, -0, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(effectiveTimeoutMs(t)).toBeUndefined();
    }
  });

  test("a finite positive value is kept, capped at the timer ceiling", () => {
    expect(effectiveTimeoutMs(1)).toBe(1);
    expect(effectiveTimeoutMs(30_000)).toBe(30_000);
    expect(effectiveTimeoutMs(2_147_483_647)).toBe(2_147_483_647);
    expect(effectiveTimeoutMs(3e9)).toBe(2_147_483_647);
    expect(effectiveTimeoutMs(Number.MAX_SAFE_INTEGER)).toBe(2_147_483_647);
  });
});
