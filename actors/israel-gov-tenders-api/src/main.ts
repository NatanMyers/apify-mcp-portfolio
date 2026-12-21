import { Actor, ActorInputError, log } from 'apify';
import { getRemainingChargeableCount, safeCharge } from './billing.js';
import { searchIsraeliTendersDetailed } from './client.js';
import { applyTenderDeltaFilter, loadPriorState, persistDeltaState } from './state.js';
import type { TenderSearchInput } from './types.js';

const COMPLIANCE_DISCLAIMER =
  'Technical pre-flight and decision-support utility only—not legal, regulatory, cybersecurity, clinical, or financial advice. Independent community Actor not affiliated with or endorsed by the European Commission, EMA, CISA, or the Government of Israel. Always verify outputs against official portals (TRACES-NT, ENISA SRP, CTIS, data.gov.il, mr.gov.il) before regulatory filings or commercial commitments.';
const FREE_MAX_RESULTS = 50;

await Actor.init();

try {
  let rawInput: TenderSearchInput | null = null;
  let hadExplicitInput = true;
  try {
    rawInput = await Actor.getInput<TenderSearchInput>();
  } catch (err) {
    if (err instanceof ActorInputError && err.code === 'NOT_FOUND') {
      hadExplicitInput = false;
    } else {
      throw err;
    }
  }

  const inputObj: TenderSearchInput = rawInput ?? {};
  const isZeroArgCall = !hadExplicitInput || Object.keys(inputObj).length === 0;
  const isFreeTierCloud = Actor.isAtHome() && !Actor.configuration.userIsPaying;

  const requestedMax = Math.min(Math.max(inputObj.maxResults ?? (isZeroArgCall ? 10 : 25), 1), 500);
  const freeTierCapApplied = isFreeTierCloud && requestedMax > FREE_MAX_RESULTS;
  let effectiveMax = freeTierCapApplied ? FREE_MAX_RESULTS : requestedMax;
  if (freeTierCapApplied) {
    await Actor.setStatusMessage(
      `Free-tier cap applied: limited maxResults from ${requestedMax} to ${FREE_MAX_RESULTS} notices. Upgrade to a paid Apify plan for up to 500 notices per run.`,
    );
  }

  const preflightRemaining = inputObj.onlyNew ? Infinity : getRemainingChargeableCount('tender-record');
  if (Number.isFinite(preflightRemaining) && preflightRemaining > 0 && preflightRemaining < effectiveMax) {
    effectiveMax = preflightRemaining;
  }

  const input: TenderSearchInput = {
    query: inputObj.query ?? '',
    tenderTypes: inputObj.tenderTypes ?? ['office', 'central', 'exemptions'],
    includeExemptions: inputObj.includeExemptions ?? true,
    publisher: inputObj.publisher,
    awardeeEntityId: inputObj.awardeeEntityId,
    activeOnly: inputObj.activeOnly ?? false,
    publishedSince: inputObj.publishedSince,
    minVolumeIls: inputObj.minVolumeIls,
    maxResults: effectiveMax,
    onlyNew: inputObj.onlyNew ?? false,
    seenIds: inputObj.seenIds,
    stateStoreName: inputObj.stateStoreName,
    stateKey: (inputObj.stateRecordName ?? inputObj.stateKey ?? 'SEEN_STATE').trim() || 'SEEN_STATE',
  };

  log.info('Searching BudgetKey Israeli open procurement data', {
    query: input.query,
    tenderTypes: input.tenderTypes,
    onlyNew: input.onlyNew,
    maxResults: input.maxResults,
  });

  const outcome = await searchIsraeliTendersDetailed(input);
  const { state: priorState, warnings: loadWarnings } = await loadPriorState({
    stateStoreName: input.stateStoreName,
    stateKey: input.stateKey!,
  });

  const delta = applyTenderDeltaFilter({
    items: outcome.items,
    onlyNew: Boolean(input.onlyNew),
    priorState,
    seenIdsInput: input.seenIds,
  });

  let pushedCount = 0;
  let chargedCount = 0;
  let chargeLimitReached = false;
  const batchSize = 25;
  for (let i = 0; i < delta.emitted.length; i += batchSize) {
    const remaining = getRemainingChargeableCount('tender-record');
    if (remaining <= 0) {
      chargeLimitReached = true;
      log.warning('Max total charge limit reached before next tender batch. Stopping.');
      break;
    }
    const batch = delta.emitted.slice(i, Math.min(i + batchSize, i + remaining));
    if (batch.length === 0) break;

    await Actor.pushData(batch);
    pushedCount += batch.length;

    const recordCharge = await safeCharge('tender-record', batch.length);
    chargedCount += recordCharge.chargedCount;
    if (recordCharge.limitReached) {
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
    actor: 'israel-gov-tenders-api',
    timestamp: new Date().toISOString(),
    onlyNew: Boolean(input.onlyNew),
    freeTierCapApplied,
    fetchedRawCount: outcome.fetchedRawCount,
    matchedFilterCount: outcome.items.length,
    filteredOutCount: outcome.filteredOutCount,
    emittedCount: pushedCount,
    chargedCount,
    newCount: delta.newCount,
    updatedCount: delta.updatedCount,
    unchangedSkippedCount: delta.unchangedSkippedCount,
    hadPartialFetchError: outcome.hadPartialFetchError,
    sourceAttribution: 'Source: data.gov.il / BudgetKey (next.obudget.org)',
    disclaimer: COMPLIANCE_DISCLAIMER,
    warnings: [...outcome.warnings, ...loadWarnings, ...persistWarnings],
  });

  log.info(`Completed run. Pushed ${pushedCount} normalized tender/exemption record(s).`);
  if (chargeLimitReached) {
    await Actor.exit('Spending limit reached; partial results saved.');
  } else {
    await Actor.exit();
  }
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  log.exception(err as Error, 'israel-gov-tenders-api failed');
  await Actor.fail(message);
}
