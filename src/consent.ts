/** Types for answering a consent (HITL) request. */

/** Parameters for {@link NimbusClient.consentRespond}: the reply to a `HitlRequest`. */
export type ConsentRespondParams = {
  /** The `requestId` from the `HitlRequest` delivered via {@link NimbusClientLike.subscribeHitl}. */
  requestId: string;
  approved: boolean;
  /**
   * The text the owner typed, for a request that carries `confirmText` (a type-to-confirm
   * request). The Gateway approves only when it equals `confirmText` exactly (untrimmed,
   * case-sensitive); a missing value counts as the empty string. At most 512 characters.
   * Ignored by the Gateway on a request that has no `confirmText`.
   */
  typed?: string;
  /**
   * Where the answer came from. Omitted, the Gateway records `unknown`. Only the values in
   * {@link CONSENT_ANSWER_SOURCES} are accepted; any other value is a denial.
   */
  answerSource?: ConsentAnswerSource;
};

/** The answer sources a client may report on a consent reply (the Gateway's `REPORTED_ANSWER_SOURCES`). */
export const CONSENT_ANSWER_SOURCES = ["human", "auto", "script"] as const;

/** One of {@link CONSENT_ANSWER_SOURCES}. */
export type ConsentAnswerSource = (typeof CONSENT_ANSWER_SOURCES)[number];
