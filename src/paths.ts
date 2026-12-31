import { homedir, tmpdir } from "node:os";
import { join as joinNative } from "node:path";
import { join as joinPosix } from "node:path/posix";

import { defaultPosixSocketDir, envNonEmpty } from "./socket-dir.js";

/** Per-platform Nimbus paths. Pure node:* + process.env — no Bun-only APIs. */
export type NimbusPaths = {
  readonly configDir: string;
  readonly dataDir: string;
  readonly logDir: string;
  readonly socketPath: string;
  readonly extensionsDir: string;
};

function envGet(key: string): string | undefined {
  return process.env[key];
}

/** Effective uid; the socket folder is `nimbus-<euid>` when no runtime folder is set. */
function euid(): number {
  return process.geteuid?.() ?? process.getuid?.() ?? 0;
}

function envOrEmpty(key: string): string {
  const v = process.env[key];
  return typeof v === "string" ? v : "";
}

export function getNimbusPaths(): NimbusPaths {
  const configOverride = envNonEmpty(envGet, "NIMBUS_CONFIG_DIR");
  const socketOverride = envNonEmpty(envGet, "NIMBUS_GATEWAY_SOCKET");
  switch (process.platform) {
    case "win32": {
      const appData = envOrEmpty("APPDATA");
      const localAppData = envOrEmpty("LOCALAPPDATA");
      if (appData.length === 0) {
        throw new Error("APPDATA is not set. Nimbus requires a standard Windows user profile.");
      }
      if (localAppData.length === 0) {
        throw new Error(
          "LOCALAPPDATA is not set. Nimbus requires a standard Windows user profile.",
        );
      }
      const configDir = configOverride ?? joinNative(appData, "Nimbus");
      const dataDir = joinNative(localAppData, "Nimbus", "data");
      return {
        configDir,
        dataDir,
        logDir: joinNative(dataDir, "logs"),
        socketPath: socketOverride ?? String.raw`\\.\pipe\nimbus-gateway`,
        extensionsDir: joinNative(localAppData, "Nimbus", "extensions"),
      };
    }
    case "darwin": {
      const root = joinPosix(homedir(), "Library", "Application Support", "Nimbus");
      const socketDir = defaultPosixSocketDir("darwin", envGet, euid(), tmpdir());
      return {
        configDir: configOverride ?? root,
        dataDir: root,
        logDir: joinPosix(root, "logs"),
        socketPath: socketOverride ?? joinPosix(socketDir, "nimbus-gateway.sock"),
        extensionsDir: joinPosix(root, "extensions"),
      };
    }
    default: {
      const home = homedir();
      const configRoot = envOrEmpty("XDG_CONFIG_HOME") || joinPosix(home, ".config");
      const dataRoot = envOrEmpty("XDG_DATA_HOME") || joinPosix(home, ".local", "share");
      const socketDir = defaultPosixSocketDir("linux", envGet, euid(), tmpdir());
      const configDir = configOverride ?? joinPosix(configRoot, "nimbus");
      const dataDir = joinPosix(dataRoot, "nimbus");
      return {
        configDir,
        dataDir,
        logDir: joinPosix(dataDir, "logs"),
        socketPath: socketOverride ?? joinPosix(socketDir, "nimbus-gateway.sock"),
        extensionsDir: joinPosix(dataDir, "extensions"),
      };
    }
  }
}
