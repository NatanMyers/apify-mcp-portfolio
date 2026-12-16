import { Actor, log } from 'apify';

export interface ChargeResult {
  limitReached: boolean;
  chargedCount: number;
}

export function getRemainingChargeableCount(eventName: string): number {
  try {
    const cm = Actor.getChargingManager();
    if (!cm?.isInitialized || !cm.isPayPerEvent) {
      return Infinity;
    }
    const remaining = cm.calculateMaxEventChargeCountWithinLimit(eventName);
    return Number.isFinite(remaining) ? Math.max(0, Math.floor(remaining)) : Infinity;
  } catch {
    return Infinity;
  }
}

/**
 * Charges a Pay-Per-Event billing unit when running on Apify with PPE enabled.
 * Safely degrades during local runs or unit tests while respecting maxTotalChargeUsd.
 */
export async function safeCharge(eventName: string, count = 1): Promise<ChargeResult> {
  if (count <= 0) {
    return { limitReached: false, chargedCount: 0 };
  }

  try {
    const cm = Actor.getChargingManager();
    const isPpe = Boolean(cm?.isInitialized && cm.isPayPerEvent);
    const result = await Actor.charge({ eventName, count });
    const rawCharged = typeof result?.chargedCount === 'number' ? result.chargedCount : 0;
    const chargedCount = isPpe
      ? rawCharged
      : process.env.APIFY_IS_AT_HOME === '1'
        ? 0
        : count;

    if (result?.eventChargeLimitReached || (isPpe && rawCharged < count)) {
      log.warning(
        `Pay-per-event charge limit reached for '${eventName}' (charged ${rawCharged}/${count}). Stopping gracefully.`,
      );
      return { limitReached: true, chargedCount };
    }
    return { limitReached: false, chargedCount };
  } catch (err) {
    if (process.env.APIFY_IS_AT_HOME === '1') {
      log.debug(`Charge skipped/unavailable for '${eventName}': ${(err as Error).message}`);
    }
    return {
      limitReached: false,
      chargedCount: process.env.APIFY_IS_AT_HOME === '1' ? 0 : count,
    };
  }
}
