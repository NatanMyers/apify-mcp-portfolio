import { Actor, ActorInputError, log } from 'apify';
import { getRemainingChargeableCount, safeCharge } from './billing.js';
import { searchCtisTrialsDetailed } from './client.js';
import { applyCtisDeltaFilter, loadPriorState, persistDeltaState } from './state.js';
import type { CtisInput } from './types.js';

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

  const input: CtisInput = {
    query: inputObj.query ?? '',
    sponsor: inputObj.sponsor,
    condition: inputObj.condition,
    countries: inputObj.countries,
    statusCodes: inputObj.statusCodes,
    decisionDateFrom: inputObj.decisionDateFrom,
    decisionDateTo: inputObj.decisionDateTo,
    ctNumbers: inputObj.ctNumbers,
    includeFullDetails: inputObj.includeFullDetails ?? false,
    maxResults: inputObj.maxResults ?? (isZeroArgCall ? 5 : 25),
    onlyNewOrChanged: inputObj.onlyNewOrChanged ?? false,
    seenIds: inputObj.seenIds,
    stateStoreName: inputObj.stateStoreName,
    stateKey: (inputObj.stateKey ?? 'SEEN_STATE').trim() || 'SEEN_STATE',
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
  const batchSize = 25;
  for (let i = 0; i < delta.emitted.length; i += batchSize) {
    const remaining = getRemainingChargeableCount('trial-record');
    if (remaining <= 0) {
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
    warnings: [...outcome.warnings, ...loadWarnings, ...persistWarnings],
  });

  log.info(`Completed EU CTIS run. Pushed ${pushed} trial record(s).`);
  await Actor.exit();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  log.exception(err as Error, 'eu-ctis-clinical-trials failed');
  await Actor.fail(message);
}
