import { Actor, ActorInputError, log } from 'apify';
import { getRemainingChargeableCount, safeCharge } from './billing.js';
import { searchCtisTrialsDetailed } from './client.js';
import { applyCtisDeltaFilter, loadPriorState, persistDeltaState } from './state.js';
import type { CtisInput } from './types.js';

const COMPLIANCE_DISCLAIMER =
  'Technical pre-flight and decision-support utility only—not legal, regulatory, cybersecurity, clinical, or financial advice. Independent community Actor not affiliated with or endorsed by the European Commission, EMA, CISA, or the Government of Israel. Always verify outputs against official portals (TRACES-NT, ENISA SRP, CTIS, data.gov.il, mr.gov.il) before regulatory filings or commercial commitments.';
const FREE_MAX_TRIALS = 50;

await Actor.init();

try {
  let rawInput: CtisInput | null = null;
  let hadExplicitInput = true;
  try {
    rawInput = await Actor.getInput<CtisInput>();
  } catch (err) {
    if (err instanceof ActorInputError && err.code === 'NOT_FOUND') {
      hadExplicitInput = false;
    } else {
      throw err;
    }
  }

  const inputObj: CtisInput = rawInput ?? {};
  const isZeroArgCall = !hadExplicitInput || Object.keys(inputObj).length === 0;
  const isFreeTierCloud = Actor.isAtHome() && !Actor.configuration.userIsPaying;

  const requestedMax = Math.min(Math.max(inputObj.maxResults ?? (isZeroArgCall ? 5 : 25), 1), 200);
  let ctNumbers = inputObj.ctNumbers;
  let freeTierCapApplied = false;
  let effectiveMax = requestedMax;

  if (isFreeTierCloud && (requestedMax > FREE_MAX_TRIALS || (ctNumbers?.length ?? 0) > FREE_MAX_TRIALS)) {
    freeTierCapApplied = true;
    effectiveMax = Math.min(requestedMax, FREE_MAX_TRIALS);
    if (ctNumbers && ctNumbers.length > FREE_MAX_TRIALS) {
      ctNumbers = ctNumbers.slice(0, FREE_MAX_TRIALS);
    }
    await Actor.setStatusMessage(
      `Free-tier cap applied: limited EU CTIS query to ${FREE_MAX_TRIALS} trials. Upgrade to a paid Apify plan for up to 200 trials per run.`,
    );
  }

  const preflightRemaining = inputObj.onlyNewOrChanged ? Infinity : getRemainingChargeableCount('trial-record');
  if (Number.isFinite(preflightRemaining) && preflightRemaining > 0 && preflightRemaining < effectiveMax) {
    effectiveMax = preflightRemaining;
  }

  const input: CtisInput = {
    query: inputObj.query ?? '',
    sponsor: inputObj.sponsor,
    condition: inputObj.condition,
    countries: inputObj.countries,
    statusCodes: inputObj.statusCodes,
    decisionDateFrom: inputObj.decisionDateFrom,
    decisionDateTo: inputObj.decisionDateTo,
    ctNumbers,
    includeFullDetails: inputObj.includeFullDetails ?? false,
    maxResults: effectiveMax,
    onlyNewOrChanged: inputObj.onlyNewOrChanged ?? false,
    seenIds: inputObj.seenIds,
    stateStoreName: inputObj.stateStoreName,
    stateKey: (inputObj.stateRecordName ?? inputObj.stateKey ?? 'SEEN_STATE').trim() || 'SEEN_STATE',
  };

  log.info('Querying EU CTIS Public API', {
    query: input.query,
    sponsor: input.sponsor,
    includeFullDetails: input.includeFullDetails,
    onlyNewOrChanged: input.onlyNewOrChanged,
    maxResults: input.maxResults,
  });

  const outcome = await searchCtisTrialsDetailed(input);
  const { state: priorState, warnings: loadWarnings } = await loadPriorState({
    stateStoreName: input.stateStoreName,
    stateKey: input.stateKey!,
  });

  const delta = applyCtisDeltaFilter({
    items: outcome.items,
    onlyNewOrChanged: Boolean(input.onlyNewOrChanged),
    priorState,
    seenIdsInput: input.seenIds,
  });

  let pushed = 0;
  let charged = 0;
  let chargeLimitReached = false;
  const batchSize = 25;
  for (let i = 0; i < delta.emitted.length; i += batchSize) {
    const remaining = getRemainingChargeableCount('trial-record');
    if (remaining <= 0) {
      chargeLimitReached = true;
      log.warning('Max total charge limit reached before next EU CTIS batch. Stopping.');
      break;
    }
    const batch = delta.emitted.slice(i, Math.min(i + batchSize, i + remaining));
    if (batch.length === 0) break;

    await Actor.pushData(batch);
    pushed += batch.length;

    const chargeRes = await safeCharge('trial-record', batch.length);
    charged += chargeRes.chargedCount;
    if (chargeRes.limitReached) {
      chargeLimitReached = true;
      break;
    }
  }

  const persistWarnings = await persistDeltaState({
    nextState: delta.nextState,
    stateStoreName: input.stateStoreName,
    stateKey: input.stateKey!,
    hadPartialFetchError: outcome.hadPartialFetchError,
  });

  await Actor.setValue('RUN_SUMMARY', {
    actor: 'eu-ctis-clinical-trials',
    timestamp: new Date().toISOString(),
    zeroArgDefaultMode: isZeroArgCall,
    onlyNewOrChanged: Boolean(input.onlyNewOrChanged),
    freeTierCapApplied,
    fetchedRawCount: outcome.fetchedRawCount,
    matchedFilterCount: outcome.items.length,
    filteredOutCount: outcome.filteredOutCount,
    skippedNotFoundCount: outcome.skippedNotFoundCount,
    emittedCount: pushed,
    chargedCount: charged,
    newCount: delta.newCount,
    updatedCount: delta.updatedCount,
    unchangedSkippedCount: delta.unchangedSkippedCount,
    hadPartialFetchError: outcome.hadPartialFetchError,
    disclaimer: COMPLIANCE_DISCLAIMER,
    warnings: [...outcome.warnings, ...loadWarnings, ...persistWarnings],
  });

  log.info(`Completed EU CTIS run. Pushed ${pushed} trial record(s).`);
  if (chargeLimitReached) {
    await Actor.exit('Spending limit reached; partial results saved.');
  } else {
    await Actor.exit();
  }
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  log.exception(err as Error, 'eu-ctis-clinical-trials failed');
  await Actor.fail(message);
}
