/**
 * The one shape every `subscribeX` method has: validate a notification's payload, hand it to the
 * caller's handler, and return a `dispose()` that removes what was registered.
 */

import type { IPCClient } from "../ipc-transport.js";

/** A notification method and the reader of its payload, which answers `null` to drop one. */
export type NotificationRoute<T> = readonly [method: string, read: (params: unknown) => T | null];

/**
 * Hands every well-formed notification on each route to `handler` until disposed. A malformed one is
 * dropped: a notification has no caller to reject to, so the alternative is throwing inside the
 * transport's dispatch loop.
 */
export function subscribeToNotifications<T>(
  ipc: IPCClient,
  routes: readonly NotificationRoute<T>[],
  handler: (value: T) => void,
): { dispose(): void } {
  const listeners = routes.map(([method, read]) => {
    const listener = (params: unknown): void => {
      const value = read(params);
      if (value !== null) handler(value);
    };
    ipc.onNotification(method, listener);
    return { method, listener };
  });
  return {
    dispose: () => {
      for (const { method, listener } of listeners) ipc.offNotification(method, listener);
    },
  };
}
