import { Actor, ActorInputError, log } from 'apify';
import { getRemainingChargeableCount, safeCharge } from './billing.js';
import { searchIsraeliKybDetailed } from './registry.js';
import { applyKybDeltaFilter, loadPriorState, persistDeltaState } from './state.js';
import type { CompaniesRegistryInput } from './types.js';

await Actor.init();

try {
  let rawInput: CompaniesRegistryInput | null = null;
  let hadExplicitInput = true;
  try {
    rawInput = await Actor.getInput<CompaniesRegistryInput>();
  } catch (err) {
    if (err instanceof ActorInputError && err.code === 'NOT_FOUND') {
      hadExplicitInput = false;
    } else {
      throw err;
    }
  }

  const inputObj: CompaniesRegistryInput = rawInput ?? {};
  const isZeroArgCall = !hadExplicitInput || Object.keys(inputObj).length === 0;

  const input: CompaniesRegistryInput = {
    registries: inputObj.registries ?? ['companies'],
    query: inputObj.query ?? '',
    entityNumbers: inputObj.entityNumbers,
    companyNumbers: inputObj.companyNumbers,
    activeOnly: inputObj.activeOnly ?? false,
    excludeViolating: inputObj.excludeViolating ?? false,
    includeProperManagementCert: inputObj.includeProperManagementCert ?? true,
    city: inputObj.city,
    latestFirst: inputObj.latestFirst ?? true,
    maxResults: inputObj.maxResults ?? (isZeroArgCall ? 10 : 25),
    onlyNew: inputObj.onlyNew ?? false,
    seenIds: inputObj.seenIds,
    stateStoreName: inputObj.stateStoreName,
    stateKey: (inputObj.stateKey ?? 'SEEN_STATE').trim() || 'SEEN_STATE',
  };

  log.info('Querying Israel Corporate KYB registries on data.gov.il', {
    registries: input.registries,
    query: input.query,
    entityNumbersCount: (input.entityNumbers?.length ?? 0) + (input.companyNumbers?.length ?? 0),
    onlyNew: input.onlyNew,
    maxResults: input.maxResults,
  });

  const outcome = await searchIsraeliKybDetailed(input);
  const { state: priorState, warnings: loadWarnings } = await loadPriorState({
    stateStoreName: input.stateStoreName,
    stateKey: input.stateKey!,
  });

  const delta = applyKybDeltaFilter({
    items: outcome.items,
    onlyNew: Boolean(input.onlyNew),
    priorState,
    seenIdsInput: input.seenIds,
  });

  let pushed = 0;
  let charged = 0;
  const batchSize = 25;
  for (let i = 0; i < delta.emitted.length; i += batchSize) {
    const remaining = getRemainingChargeableCount('entity-record');
    if (remaining <= 0) {
      log.warning('Max total charge limit reached before next KYB batch. Stopping.');
      break;
    }
    const batch = delta.emitted.slice(i, Math.min(i + batchSize, i + remaining));
    if (batch.length === 0) break;

    await Actor.pushData(batch);
    pushed += batch.length;

    const recordCharge = await safeCharge('entity-record', batch.length);
    charged += recordCharge.chargedCount;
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
    actor: 'israel-companies-kyb-api',
    timestamp: new Date().toISOString(),
    registries: input.registries,
    onlyNew: Boolean(input.onlyNew),
    fetchedRawCount: outcome.fetchedRawCount,
    matchedFilterCount: outcome.items.length,
    filteredOutCount: outcome.filteredOutCount,
    emittedCount: pushed,
    chargedCount: charged,
    newCount: delta.newCount,
    updatedCount: delta.updatedCount,
    unchangedSkippedCount: delta.unchangedSkippedCount,
    hadPartialFetchError: outcome.hadPartialFetchError,
    warnings: [...outcome.warnings, ...loadWarnings, ...persistWarnings],
  });

  log.info(`Completed run. Pushed ${pushed} normalized KYB entity record(s).`);
  await Actor.exit();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  log.exception(err as Error, 'israel-companies-kyb-api failed');
  await Actor.fail(message);
}
