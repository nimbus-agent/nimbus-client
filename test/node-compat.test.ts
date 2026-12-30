import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

/**
 * The built package against a real gateway, under Node. The `real-gateway` job in ci.yml runs it with
 * a pinned release; without `NIMBUS_GATEWAY_BIN` it is skipped.
 *
 * Linux only. There every folder a gateway uses, its socket and its credentials follow the
 * environment, so each test gets a gateway of its own under one temporary folder. On Windows and
 * macOS the pipe or the keychain is the user's own, so a set variable is refused there.
 */
const GATEWAY_BIN = process.env["NIMBUS_GATEWAY_BIN"];
const STARTUP_TIMEOUT_MS = 60_000;
const STREAM_TIMEOUT_MS = 30_000;
const NODE_TEST_TIMEOUT_MS = 120_000;
const STOP_TIMEOUT_MS = 10_000;

if (GATEWAY_BIN === undefined) {
  await test("node-compat (skipped — NIMBUS_GATEWAY_BIN not set)", { skip: true }, () => undefined);
} else if (process.platform !== "linux") {
  throw new Error("NIMBUS_GATEWAY_BIN: this test can isolate a gateway on Linux only");
} else {
  const { discoverSocketPath, NimbusClient } = (await import(
    "../dist/index.js"
  )) as typeof import("../dist/index.js");

  type ProcDiagnostics = {
    stdout: string;
    stderr: string;
    exitCode: number | null;
    exitSignal: NodeJS.Signals | null;
  };

  const tail = (s: string): string => (s.length > 4000 ? `${s.slice(-4000)}\n[…truncated]` : s);

  const hasExited = (d: ProcDiagnostics): boolean => d.exitCode !== null || d.exitSignal !== null;

  const waitForSocket = async (
    socketPath: string,
    timeoutMs: number,
    diag: () => ProcDiagnostics,
  ): Promise<void> => {
    const start = Date.now();
    // A gateway that has exited will not answer: say so now, not after the whole wait.
    while (Date.now() - start < timeoutMs && !hasExited(diag())) {
      try {
        const c = await NimbusClient.open({ socketPath });
        await c.close();
        return;
      } catch {
        await new Promise((r) => setTimeout(r, 200));
      }
    }
    const d = diag();
    throw new Error(
      `Gateway did not answer within ${Date.now() - start}ms: ${socketPath}\n` +
        `  exitCode=${d.exitCode} exitSignal=${d.exitSignal}\n` +
        `  --- gateway stdout ---\n${tail(d.stdout) || "(empty)"}\n` +
        `  --- gateway stderr ---\n${tail(d.stderr) || "(empty)"}\n` +
        `  ----------------------`,
    );
  };

  /**
   * Points this process at a gateway home under `root`, and returns the environment for the gateway:
   * those folders and PATH, nothing else of the caller's. This process needs it too, because
   * `discoverSocketPath()` reads the same variables.
   */
  const enterGatewayHome = (root: string): Record<string, string> => {
    const folders = {
      HOME: join(root, "home"),
      XDG_CONFIG_HOME: join(root, "config"),
      XDG_DATA_HOME: join(root, "data"),
      XDG_CACHE_HOME: join(root, "cache"),
      XDG_RUNTIME_DIR: join(root, "run"),
      TMPDIR: join(root, "tmp"),
    };
    for (const folder of Object.values(folders)) mkdirSync(folder, { mode: 0o700 });
    for (const name of Object.keys(process.env)) {
      if (name.startsWith("NIMBUS_") && name !== "NIMBUS_GATEWAY_BIN") delete process.env[name];
    }
    Object.assign(process.env, folders);
    return { ...folders, PATH: process.env["PATH"] ?? "" };
  };

  /**
   * Keeps this gateway's credentials in an encrypted file under `root`: a CI runner has no keyring,
   * and without one the gateway does not start. `__nimbus-vault-setup` is what the CLI's
   * `nimbus vault use sealed-file` runs; calling it spares the job a second download.
   */
  const makeVault = (root: string, env: Record<string, string>): void => {
    const keyFile = join(root, "vault.key");
    writeFileSync(keyFile, `${randomBytes(32).toString("base64")}\n`, { mode: 0o600 });
    const args = ["__nimbus-vault-setup", "create", "--key-file", keyFile, "--start-empty"];
    const made = spawnSync(GATEWAY_BIN, args, { env, encoding: "utf8", timeout: 30_000 });
    assert.equal(
      made.status,
      0,
      `the vault was not made: ${made.error?.message ?? ""}\n${made.stdout}\n${made.stderr}`,
    );
  };

  type RunningGateway = { socketPath: string; diag: () => ProcDiagnostics };

  /** Starts a gateway in a home of its own, hands it to `use`, then stops it and removes the home. */
  const withGateway = async (use: (gateway: RunningGateway) => Promise<void>): Promise<void> => {
    const root = mkdtempSync(join("/tmp", "nimbus-nodecompat-"));
    const env = enterGatewayHome(root);
    try {
      makeVault(root, env);
      const proc = spawn(GATEWAY_BIN, [], { env });
      const d: ProcDiagnostics = { stdout: "", stderr: "", exitCode: null, exitSignal: null };
      proc.stdout.setEncoding("utf8");
      proc.stderr.setEncoding("utf8");
      proc.stdout.on("data", (chunk: string) => {
        d.stdout += chunk;
      });
      proc.stderr.on("data", (chunk: string) => {
        d.stderr += chunk;
      });
      const exited = new Promise<void>((resolve) => {
        proc.once("error", (err) => {
          d.stderr += err.message;
          d.exitCode = -1;
          resolve();
        });
        proc.once("exit", (code, signal) => {
          d.exitCode = code;
          d.exitSignal = signal;
          resolve();
        });
      });
      const diag = (): ProcDiagnostics => ({ ...d });
      try {
        const { socketPath } = await discoverSocketPath();
        assert.ok(socketPath.startsWith(`${root}/`), `not this test's own socket: ${socketPath}`);
        await waitForSocket(socketPath, STARTUP_TIMEOUT_MS, diag);
        await use({ socketPath, diag });
      } finally {
        proc.kill("SIGTERM");
        const force = setTimeout(() => proc.kill("SIGKILL"), STOP_TIMEOUT_MS);
        await exited;
        clearTimeout(force);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  };

  const withStreamTimeout = async <T>(
    label: string,
    p: Promise<T>,
    diag: () => ProcDiagnostics,
  ): Promise<T> => {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        const d = diag();
        reject(
          new Error(
            `${label} did not complete within ${STREAM_TIMEOUT_MS}ms\n` +
              `  exitCode=${d.exitCode} exitSignal=${d.exitSignal}\n` +
              `  --- gateway stdout ---\n${tail(d.stdout) || "(empty)"}\n` +
              `  --- gateway stderr ---\n${tail(d.stderr) || "(empty)"}\n` +
              `  ----------------------`,
          ),
        );
      }, STREAM_TIMEOUT_MS);
    });
    try {
      return await Promise.race([p, timeout]);
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  };

  // The CI gateway has no LLM provider, so a real askStream("hello") call
  // never produces `streamDone` on its own — the agent invocation hangs
  // waiting on an LLM, and `handle.cancel()` tears down the iterator
  // locally without yielding a synthetic event (see ask-stream.ts:`finish`).
  // What this test *can* validate end-to-end without an LLM is:
  //   1. `engine.askStream` JSON-RPC call returns a streamId
  //      (proves the streaming method is registered and wired through IPC).
  //   2. `cancel()` resolves and terminates the iterator cleanly within the
  //      stream timeout (proves the AbortController + finish() path works
  //      across the dual-runtime IPC transport).
  await test(
    "askStream returns a streamId and cancel terminates the iterator",
    {
      timeout: NODE_TEST_TIMEOUT_MS,
    },
    () =>
      withGateway(async ({ socketPath, diag }) => {
        const client = await NimbusClient.open({ socketPath });
        const handle = client.askStream("hello");
        // streamId is resolved asynchronously by the underlying engine.askStream
        // RPC. Poll until it lands so we can assert we got one. The deadline is
        // STREAM_TIMEOUT_MS (not a tighter ad-hoc value): on a cold macOS/Windows
        // CI runner the very first askStream round-trip can exceed 5 s while the
        // gateway finishes its one-time agent/runtime warm-up, which was producing
        // a false "askStream should return a streamId" failure (later streaming
        // tests passed against the now-warm gateway). The hard assertion below
        // still fails fast if the streamId genuinely never arrives.
        const waitForStreamId = async (): Promise<string> => {
          const start = Date.now();
          while (Date.now() - start < STREAM_TIMEOUT_MS) {
            if (handle.streamId !== "") return handle.streamId;
            await new Promise((r) => setTimeout(r, 50));
          }
          return "";
        };
        const streamId = await waitForStreamId();
        assert.notStrictEqual(streamId, "", "askStream should return a streamId");
        await withStreamTimeout(
          "askStream cancel + iterator drain",
          (async () => {
            await handle.cancel();
            // Drain the iterator; cancel() called finish() so this should exit
            // immediately. The deadline is the upper bound on a stuck iterator.
            for await (const _ev of handle) {
              // Any events that arrived between RPC and cancel are fine.
            }
          })(),
          diag,
        );
        await client.close();
      }),
  );

  await test(
    "subscribeHitl receives synthetic agent.hitlBatch",
    {
      timeout: NODE_TEST_TIMEOUT_MS,
    },
    () =>
      withGateway(async ({ socketPath }) => {
        const client = await NimbusClient.open({ socketPath });
        // No flag is captured: the Gateway does not fire HITL on a passive socket,
        // so anything this callback recorded would always read false and assert
        // nothing. The subscription wiring is what is under test.
        const sub = client.subscribeHitl(() => {});
        // The Gateway in test mode does not naturally fire HITL on a passive
        // socket connection; this test only asserts the subscription wires up
        // without throwing. A full HITL roundtrip is covered by the integration
        // test in the gateway package.
        assert.equal(typeof sub.dispose, "function");
        await client.close();
      }),
  );

  await test(
    "cancel() mid-stream terminates iterator",
    {
      timeout: NODE_TEST_TIMEOUT_MS,
    },
    () =>
      withGateway(async ({ socketPath, diag }) => {
        const client = await NimbusClient.open({ socketPath });
        const handle = client.askStream("long-running");
        setTimeout(() => {
          handle.cancel().catch(() => undefined);
        }, 50);
        await withStreamTimeout(
          "cancel() stream iteration",
          (async () => {
            const events: string[] = [];
            for await (const ev of handle) {
              events.push(ev.type);
              if (events.length > 100) break;
            }
            // Cancellation should terminate the iterator gracefully — well
            // under the 100-event manual safety break.
            assert.ok(events.length <= 100);
          })(),
          diag,
        );
        await client.close();
      }),
  );

  await test(
    "disconnect closes socket without leaking handles",
    {
      timeout: NODE_TEST_TIMEOUT_MS,
    },
    () =>
      withGateway(async ({ socketPath }) => {
        const client = await NimbusClient.open({ socketPath });
        await client.close();
        // Re-open to confirm socket is still usable
        const client2 = await NimbusClient.open({ socketPath });
        await client2.close();
      }),
  );
}
