/** Finding the gateway, connecting to it and proving it. */
export {
  discoverSocketPath,
  type GatewayStateFile,
  gatewayStatePath,
  readGatewayState,
  type SocketDiscoveryResult,
} from "../discovery.js";
export {
  computeProof,
  GatewayProofError,
  type GatewayProofErrorKind,
  PROOF_LABEL_CLIENT,
  PROOF_LABEL_SERVER,
  parseHex32,
  proofKeyFileName,
  SECRET_IPC_METHODS,
} from "../ipc-proof.js";
export {
  type CallOptions,
  IPCClient,
  type IPCClientOptions,
  isJsonRpcError,
  JsonRpcError,
  jsonRpcErrorCode,
  jsonRpcErrorData,
} from "../ipc-transport.js";
export { getNimbusPaths, type NimbusPaths } from "../paths.js";
export { ProvingIPCClient, type ProvingIPCClientOptions } from "../proving-ipc-client.js";
export {
  assertSocketDirSafe,
  checkPrivateSocketDir,
  defaultPosixSocketDir,
  envNonEmpty,
  fallbackDirPath,
  physicalPath,
  privateSocketDirFor,
  SocketDirUnsafeError,
  socketFolderToCheck,
  traversedSocketFolder,
} from "../socket-dir.js";
