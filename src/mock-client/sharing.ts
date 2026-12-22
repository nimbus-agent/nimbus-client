/**
 * The mock's side of `../nimbus-client/sharing.ts`.
 */

import type { NimbusClientLike } from "../nimbus-client/client-like.js";
import type {
  ShareApprovalRequest,
  ShareApprovalRespondParams,
  ShareApprovalRespondResult,
  ShareCallOptions,
  ShareCreateParams,
  ShareCreateResult,
  ShareGetResult,
  ShareInboxParams,
  ShareInboxResult,
  ShareListParams,
  ShareListResult,
  SharePruneResult,
  SharePubkeyResult,
  ShareReplayParams,
  ShareReplayResult,
  ShareVerifyParams,
  ShareVerifyResult,
} from "../share.js";
import { MockConnector } from "./connectors.js";
import { fixturesOf } from "./core.js";

export class MockSharing extends MockConnector {
  private readonly shareApprovalHandlers = new Set<(req: ShareApprovalRequest) => void>();

  /**
   * Test helper, not part of {@link NimbusClientLike}: deliver `req` to every current
   * {@link subscribeShareApprovalRequest} subscriber, as the gateway's notification would.
   */
  emitShareApprovalRequest(req: ShareApprovalRequest): void {
    for (const h of new Set(this.shareApprovalHandlers)) h(req);
  }

  shareCreate(_params: ShareCreateParams, _opts?: ShareCallOptions): Promise<ShareCreateResult> {
    return Promise.resolve(fixturesOf(this).shareCreate ?? { status: "rejected" });
  }

  shareList(_params?: ShareListParams): Promise<ShareListResult> {
    return Promise.resolve(fixturesOf(this).shareList ?? { shares: [] });
  }

  shareInbox(_params?: ShareInboxParams): Promise<ShareInboxResult> {
    return Promise.resolve(fixturesOf(this).shareInbox ?? { inbox: [], invalid: [] });
  }

  shareGet(_contentHash: string): Promise<ShareGetResult> {
    return Promise.resolve(fixturesOf(this).shareGet ?? { share: null });
  }

  sharePubkey(): Promise<SharePubkeyResult> {
    return Promise.resolve(fixturesOf(this).sharePubkey ?? { pubkey: "" });
  }

  shareVerify(_params: ShareVerifyParams, _opts?: ShareCallOptions): Promise<ShareVerifyResult> {
    return Promise.resolve(
      fixturesOf(this).shareVerify ?? {
        ok: false,
        signatureValid: false,
        contentHashValid: false,
        expired: false,
        errors: ["not a share file"],
      },
    );
  }

  shareReplay(_params: ShareReplayParams, _opts?: ShareCallOptions): Promise<ShareReplayResult> {
    return Promise.resolve(
      fixturesOf(this).shareReplay ?? {
        verify: {
          ok: true,
          signatureValid: true,
          contentHashValid: true,
          expired: false,
          errors: [],
        },
        report: {
          sourceSessionId: "",
          steps: [],
          summary: {
            total: 0,
            match: 0,
            diverged: 0,
            missingConnector: 0,
            skippedNonRead: 0,
            skippedInvalidParams: 0,
            error: 0,
            capped: 0,
          },
        },
      },
    );
  }

  sharePrune(): Promise<SharePruneResult> {
    return Promise.resolve(fixturesOf(this).sharePrune ?? { removed: 0 });
  }

  shareApprovalRespond(_params: ShareApprovalRespondParams): Promise<ShareApprovalRespondResult> {
    return Promise.resolve(fixturesOf(this).shareApprovalRespond ?? { matched: true });
  }

  subscribeShareApprovalRequest(handler: (req: ShareApprovalRequest) => void): {
    dispose(): void;
  } {
    // A fresh closure per subscription, so the same handler subscribed twice is two subscriptions.
    const h = (req: ShareApprovalRequest): void => {
      handler(req);
    };
    this.shareApprovalHandlers.add(h);
    return {
      dispose: () => {
        this.shareApprovalHandlers.delete(h);
      },
    };
  }
}
