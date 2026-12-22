// A socket path nothing listens on, for tests that never dial.

import { tmpdir } from "node:os";
import { join } from "node:path";

// Socket-free internal tests never connect, so this path is only a constructor argument; build it
// cross-platform via tmpdir() rather than a hardcoded POSIX literal.
export const INTERNAL_FAKE_PATH = join(tmpdir(), "nimbus-ipc-internal.sock");
