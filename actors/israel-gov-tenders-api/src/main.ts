import { Actor, ActorInputError, log } from 'apify';
import { getRemainingChargeableCount, safeCharge } from './billing.js';
import { searchIsraeliTendersDetailed } from './client.js';
import { applyTenderDeltaFilter, loadPriorState, persistDeltaState } from './state.js';
import type { TenderSearchInput } from './types.js';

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

  const input: TenderSearchInput = {
    query: inputObj.query ?? '',
    tenderTypes: inputObj.tenderTypes ?? ['office', 'central', 'exemptions'],
    includeExemptions: inputObj.includeExemptions ?? true,
    publisher: inputObj.publisher,
    awardeeEntityId: inputObj.awardeeEntityId,
    activeOnly: inputObj.activeOnly ?? false,
    publishedSince: inputObj.publishedSince,
    minVolumeIls: inputObj.minVolumeIls,
    maxResults: inputObj.maxResults ?? (isZeroArgCall ? 10 : 25),
    onlyNew: inputObj.onlyNew ?? false,
    seenIds: inputObj.seenIds,
    stateStoreName: inputObj.stateStoreName,
    stateKey: (inputObj.stateKey ?? 'SEEN_STATE').trim() || 'SEEN_STATE',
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
  const batchSize = 25;
  for (let i = 0; i < delta.emitted.length; i += batchSize) {
    const remaining = getRemainingChargeableCount('tender-record');
    if (remaining <= 0) {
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
    fetchedRawCount: outcome.fetchedRawCount,
    matchedFilterCount: outcome.items.length,
    filteredOutCount: outcome.filteredOutCount,
    emittedCount: pushedCount,
    chargedCount,
    newCount: delta.newCount,
    updatedCount: delta.updatedCount,
    unchangedSkippedCount: delta.unchangedSkippedCount,
    hadPartialFetchError: outcome.hadPartialFetchError,
    warnings: [...outcome.warnings, ...loadWarnings, ...persistWarnings],
  });

  log.info(`Completed run. Pushed ${pushedCount} normalized tender/exemption record(s).`);
  await Actor.exit();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  log.exception(err as Error, 'israel-gov-tenders-api failed');
  await Actor.fail(message);
}
