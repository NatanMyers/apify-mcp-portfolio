import { Actor, ActorInputError, log } from 'apify';
import { getRemainingChargeableCount, safeCharge } from './billing.js';
import { searchIsraeliKybDetailed } from './registry.js';
import { applyKybDeltaFilter, loadPriorState, persistDeltaState } from './state.js';
import type { CompaniesRegistryInput } from './types.js';

const COMPLIANCE_DISCLAIMER =
  'Technical pre-flight and decision-support utility only—not legal, regulatory, cybersecurity, clinical, or financial advice. Independent community Actor not affiliated with or endorsed by the European Commission, EMA, CISA, or the Government of Israel. Always verify outputs against official portals (TRACES-NT, ENISA SRP, CTIS, data.gov.il, mr.gov.il) before regulatory filings or commercial commitments.';
const FREE_MAX_ITEMS = 25;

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
  const isFreeTierCloud = Actor.isAtHome() && !Actor.configuration.userIsPaying;

  const requestedMax = Math.min(Math.max(inputObj.maxResults ?? (isZeroArgCall ? 10 : 25), 1), 500);
  let entityNumbers = inputObj.entityNumbers;
  let companyNumbers = inputObj.companyNumbers;
  let freeTierCapApplied = false;
  let effectiveMax = requestedMax;

  if (isFreeTierCloud) {
    const rawCount = (entityNumbers?.length ?? 0) + (companyNumbers?.length ?? 0);
    if (requestedMax > FREE_MAX_ITEMS || rawCount > FREE_MAX_ITEMS) {
      freeTierCapApplied = true;
      effectiveMax = Math.min(requestedMax, FREE_MAX_ITEMS);
      if (entityNumbers && entityNumbers.length > FREE_MAX_ITEMS) {
        entityNumbers = entityNumbers.slice(0, FREE_MAX_ITEMS);
      }
      if (companyNumbers) {
        const rem = Math.max(0, FREE_MAX_ITEMS - (entityNumbers?.length ?? 0));
        if (companyNumbers.length > rem) {
          companyNumbers = companyNumbers.slice(0, rem);
        }
      }
      await Actor.setStatusMessage(
        `Free-tier cap applied: limited output to ${FREE_MAX_ITEMS} entities on this run. Upgrade to a paid Apify plan for up to 500 entities per run.`,
      );
    }
  }

  const preflightRemaining = inputObj.onlyNew ? Infinity : getRemainingChargeableCount('entity-record');
  if (Number.isFinite(preflightRemaining) && preflightRemaining > 0 && preflightRemaining < effectiveMax) {
    effectiveMax = preflightRemaining;
  }

  const input: CompaniesRegistryInput = {
    registries: inputObj.registries ?? ['companies'],
    query: inputObj.query ?? '',
    entityNumbers,
    companyNumbers,
    activeOnly: inputObj.activeOnly ?? false,
    excludeViolating: inputObj.excludeViolating ?? false,
    includeProperManagementCert: inputObj.includeProperManagementCert ?? false,
    city: inputObj.city,
    latestFirst: inputObj.latestFirst ?? true,
    maxResults: effectiveMax,
    onlyNew: inputObj.onlyNew ?? false,
    seenIds: inputObj.seenIds,
    stateStoreName: inputObj.stateStoreName,
    stateKey: (inputObj.stateRecordName ?? inputObj.stateKey ?? 'SEEN_STATE').trim() || 'SEEN_STATE',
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
  let chargeLimitReached = false;
  const batchSize = 25;
  for (let i = 0; i < delta.emitted.length; i += batchSize) {
    const remaining = getRemainingChargeableCount('entity-record');
    if (remaining <= 0) {
      chargeLimitReached = true;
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
    actor: 'israel-companies-kyb-api',
    timestamp: new Date().toISOString(),
    registries: input.registries,
    onlyNew: Boolean(input.onlyNew),
    freeTierCapApplied,
    fetchedRawCount: outcome.fetchedRawCount,
    matchedFilterCount: outcome.items.length,
    filteredOutCount: outcome.filteredOutCount,
    emittedCount: pushed,
    chargedCount: charged,
    newCount: delta.newCount,
    updatedCount: delta.updatedCount,
    unchangedSkippedCount: delta.unchangedSkippedCount,
    hadPartialFetchError: outcome.hadPartialFetchError,
    sourceAttribution: 'Source: data.gov.il',
    disclaimer: COMPLIANCE_DISCLAIMER,
    warnings: [...outcome.warnings, ...loadWarnings, ...persistWarnings],
  });

  log.info(`Completed run. Pushed ${pushed} normalized KYB entity record(s).`);
  if (chargeLimitReached) {
    await Actor.exit('Spending limit reached; partial results saved.');
  } else {
    await Actor.exit();
  }
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  log.exception(err as Error, 'israel-companies-kyb-api failed');
  await Actor.fail(message);
}
