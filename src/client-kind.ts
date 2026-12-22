/** The kinds a connection can declare itself as with `session.declareKind`. */

/** The kinds a client may declare with {@link NimbusClientOptions.kind}. */
export type DeclarableClientKind = "cli" | "ui" | "editor" | "mcp";

/**
 * The kind the gateway recorded for this connection, as `session.declareKind` answered it. `unknown`
 * is what the gateway keeps for a value it does not recognise.
 */
export type DeclaredClientKind = DeclarableClientKind | "unknown";
