import { Actor, log } from 'apify';
import type { DeltaChangeType, NormalizedCtisTrial } from './types.js';

export type SeenStateMap = Record<string, string>;

export function buildTrialFingerprintObj(trial: NormalizedCtisTrial): Record<string, string> {
  return {
    ctStatus: String(trial.ctStatus ?? ''),
    countries: trial.countries.map((c) => `${c.country}:${c.statusCode ?? ''}`).sort().join(','),
    lastPublicationUpdate: trial.lastPublicationUpdate ?? '',
    decisionDateOverall: trial.decisionDateOverall ?? '',
    resultsFirstReceived: trial.resultsFirstReceived ?? '',
  };
}

export function diffTrialFingerprint(
  prevStr: string | undefined,
  currObj: Record<string, string>,
): string[] {
  if (!prevStr || prevStr === '__SEEN_ID__') return [];
  try {
    const prev = JSON.parse(prevStr) as Record<string, string>;
    const changed: string[] = [];
    for (const key of Object.keys(currObj)) {
      if ((prev[key] ?? '') !== (currObj[key] ?? '')) {
        changed.push(key);
      }
    }
    return changed;
  } catch {
    return prevStr !== JSON.stringify(currObj) ? ['status'] : [];
  }
}

export function applyCtisDeltaFilter(params: {
  items: NormalizedCtisTrial[];
  onlyNewOrChanged: boolean;
  priorState: SeenStateMap;
  seenIdsInput?: string[];
}): {
  emitted: NormalizedCtisTrial[];
  nextState: SeenStateMap;
  newCount: number;
  updatedCount: number;
  unchangedSkippedCount: number;
} {
  const nextState: SeenStateMap = { ...params.priorState };

  for (const raw of params.seenIdsInput ?? []) {
    const trimmed = String(raw).trim();
    if (!trimmed) continue;
    const sep = trimmed.indexOf('::');
    if (sep > 0) {
      nextState[trimmed.slice(0, sep)] = trimmed.slice(sep + 2);
    } else if (!(trimmed in nextState)) {
      nextState[trimmed] = '__SEEN_ID__';
    }
  }

  const emitted: NormalizedCtisTrial[] = [];
  let newCount = 0;
  let updatedCount = 0;
  let unchangedSkippedCount = 0;

  for (const item of params.items) {
    const key = item.ctNumber;
    const fpObj = buildTrialFingerprintObj(item);
    const fpStr = JSON.stringify(fpObj);
    const existing = nextState[key];

    let changeType: DeltaChangeType = 'snapshot';
    let changedFields: string[] = [];

    if (existing === undefined) {
      changeType = params.onlyNewOrChanged ? 'new' : 'snapshot';
    } else if (existing === '__SEEN_ID__') {
      if (params.onlyNewOrChanged) {
        unchangedSkippedCount++;
        continue;
      }
    } else {
      changedFields = diffTrialFingerprint(existing, fpObj);
      if (changedFields.length > 0) {
        changeType = params.onlyNewOrChanged ? 'updated' : 'snapshot';
      } else if (params.onlyNewOrChanged) {
        unchangedSkippedCount++;
        continue;
      }
    }

    if (params.onlyNewOrChanged) {
      if (changeType === 'new') newCount++;
      else if (changeType === 'updated') updatedCount++;
    }

    nextState[key] = fpStr;
    emitted.push({ ...item, changeType, changedFields });
  }

  return { emitted, nextState, newCount, updatedCount, unchangedSkippedCount };
}

export async function loadPriorState(params: {
  stateStoreName?: string;
  stateKey: string;
}): Promise<{ state: SeenStateMap; warnings: string[] }> {
  const warnings: string[] = [];
  let state: SeenStateMap = {};

  if (params.stateStoreName && params.stateStoreName.trim().length > 0) {
    try {
      const store = await Actor.openKeyValueStore(params.stateStoreName.trim());
      const stored = await store.getValue<SeenStateMap>(params.stateKey);
      if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
        state = { ...stored };
      }
    } catch (err) {
      const msg = `Named Key-Value Store '${params.stateStoreName}' inaccessible under current permissions (${(err as Error).message}); continuing with seenIds/default KV store.`;
      log.warning(msg);
      warnings.push(msg);
    }
  }

  return { state, warnings };
}

export async function persistDeltaState(params: {
  nextState: SeenStateMap;
  stateStoreName?: string;
  stateKey: string;
  hadPartialFetchError: boolean;
}): Promise<string[]> {
  const warnings: string[] = [];
  await Actor.setValue('SEEN_STATE', params.nextState);

  if (params.hadPartialFetchError) {
    const msg = 'Skipped updating named delta baseline because a partial upstream fetch error occurred.';
    log.warning(msg);
    warnings.push(msg);
    return warnings;
  }

  if (params.stateStoreName && params.stateStoreName.trim().length > 0) {
    try {
      const store = await Actor.openKeyValueStore(params.stateStoreName.trim());
      await store.setValue(params.stateKey, params.nextState);
    } catch (err) {
      const msg = `Could not persist baseline to named store '${params.stateStoreName}' (${(err as Error).message}); full state written to default KV key SEEN_STATE.`;
      log.warning(msg);
      warnings.push(msg);
    }
  }

  return warnings;
}
