/** The notification handlers of a connection, kept per method. */

export type NotificationHandlers = Map<string, Set<(params: unknown) => void>>;

export function addHandler(
  handlers: NotificationHandlers,
  method: string,
  handler: (params: unknown) => void,
): void {
  let set = handlers.get(method);
  if (set === undefined) {
    set = new Set();
    handlers.set(method, set);
  }
  set.add(handler);
}

export function removeHandler(
  handlers: NotificationHandlers,
  method: string,
  handler: (params: unknown) => void,
): void {
  const set = handlers.get(method);
  if (set === undefined) return;
  set.delete(handler);
  if (set.size === 0) handlers.delete(method);
}

/** Hands a notification frame's params to its method's handlers; a frame with no method is ignored. */
export function deliverNotification(
  handlers: NotificationHandlers,
  frame: Record<string, unknown>,
): void {
  if (typeof frame["method"] !== "string") {
    return;
  }
  const params = Object.hasOwn(frame, "params") ? frame["params"] : undefined;
  const set = handlers.get(frame["method"]);
  if (set === undefined) {
    return;
  }
  // A snapshot, so a handler may remove itself or a sibling. A throw is dropped: escaping here, it
  // would be read as broken framing and close the connection.
  for (const h of new Set(set)) {
    try {
      h(params);
    } catch {
      /* a handler's failure is its own problem, not the transport's */
    }
  }
}
