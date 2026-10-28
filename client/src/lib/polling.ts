const MAX_POLLING_BACKOFF_MS = 5 * 60_000;

type QueryWithFailures = {
  state: {
    fetchFailureCount?: number;
    failureCount?: number;
  };
};

export function isPageVisible() {
  return typeof document === "undefined" || document.visibilityState === "visible";
}

/**
 * Uses the normal cadence after success and exponentially spaces only real
 * failed fetch cycles. The cap avoids silently abandoning a live screen.
 */
export function nextPollingDelay(
  baseIntervalMs: number,
  failureCount = 0,
  maxIntervalMs = MAX_POLLING_BACKOFF_MS,
) {
  const base = Math.max(1_000, Math.floor(baseIntervalMs));
  const failures = Math.max(0, Math.min(4, Math.floor(failureCount)));
  return Math.min(Math.max(base, maxIntervalMs), base * 2 ** failures);
}

/**
 * React Query already de-duplicates simultaneous observers for one key. This
 * interval function makes that single flight visible-only where the data is
 * non-critical and avoids immediate retry bursts after an actual failure.
 */
export function customerPollingInterval(
  baseIntervalMs: number,
  options: { pauseWhenHidden?: boolean; maxIntervalMs?: number } = {},
) {
  const { pauseWhenHidden = true, maxIntervalMs = MAX_POLLING_BACKOFF_MS } = options;
  return (query: QueryWithFailures) => {
    if (pauseWhenHidden && !isPageVisible()) return false;
    const failures = Math.max(query.state.fetchFailureCount ?? 0, query.state.failureCount ?? 0);
    return nextPollingDelay(baseIntervalMs, failures, maxIntervalMs);
  };
}

export function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}
