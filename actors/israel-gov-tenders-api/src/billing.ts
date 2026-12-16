import { Actor, log } from 'apify';

export interface ChargeResult {
  limitReached: boolean;
}

/**
 * Charges a Pay-Per-Event billing unit when running on Apify with PPE enabled.
 * Safely degrades to a no-op during local runs or unit tests.
 */
export async function safeCharge(eventName: string, count = 1): Promise<ChargeResult> {
  if (count <= 0) {
    return { limitReached: false };
  }

  try {
    const result = await Actor.charge({ eventName, count });
    if (result?.eventChargeLimitReached) {
      log.warning(`Pay-per-event charge limit reached for '${eventName}'. Stopping gracefully.`);
      return { limitReached: true };
    }
    return { limitReached: false };
  } catch (err) {
    if (process.env.APIFY_IS_AT_HOME === '1') {
      log.debug(`Charge skipped/unavailable for '${eventName}': ${(err as Error).message}`);
    }
    return { limitReached: false };
  }
}
