import { Actor, log } from 'apify';
import type { DeltaChangeType, NormalizedIsraeliEntity } from './types.js';

export type SeenStateMap = Record<string, string>;

export function getEntityStateKey(entity: NormalizedIsraeliEntity): string {
  return `${entity.registry}:${entity.entityNumber}`;
}

export function getEntityFingerprint(entity: NormalizedIsraeliEntity): string {
  return [
    entity.status ?? '',
    entity.isActive ? '1' : '0',
    entity.isViolating ? '1' : '0',
    entity.city ?? '',
    String(entity.companyDetails?.lastAnnualReportYear ?? ''),
    entity.amutaDetails?.properManagementStatus ?? '',
    String(entity.amutaDetails?.properManagementYear ?? ''),
    entity.contractorDetails?.classificationTier ?? '',
  ].join('|');
}

export function applyKybDeltaFilter(params: {
  items: NormalizedIsraeliEntity[];
  onlyNew: boolean;
  priorState: SeenStateMap;
  seenIdsInput?: string[];
}): {
  emitted: NormalizedIsraeliEntity[];
  nextState: SeenStateMap;
  newCount: number;
  updatedCount: number;
  unchangedSkippedCount: number;
} {
  const nextState: SeenStateMap = { ...params.priorState };

  for (const rawId of params.seenIdsInput ?? []) {
    const trimmed = String(rawId).trim();
    if (!trimmed) continue;
    const sepIdx = trimmed.indexOf('::');
    if (sepIdx > 0) {
      nextState[trimmed.slice(0, sepIdx)] = trimmed.slice(sepIdx + 2);
    } else if (!(trimmed in nextState)) {
      nextState[trimmed] = '__SEEN_ID__';
    }
  }

  const emitted: NormalizedIsraeliEntity[] = [];
  let newCount = 0;
  let updatedCount = 0;
  let unchangedSkippedCount = 0;

  for (const item of params.items) {
    const key = getEntityStateKey(item);
    const bare = item.entityNumber;
    const fp = getEntityFingerprint(item);
    const existingFp = nextState[key] ?? nextState[bare];

    let changeType: DeltaChangeType = 'snapshot';
    if (existingFp === undefined) {
      changeType = params.onlyNew ? 'new' : 'snapshot';
    } else if (existingFp !== '__SEEN_ID__' && existingFp !== fp) {
      changeType = params.onlyNew ? 'updated' : 'snapshot';
    } else if (params.onlyNew) {
      unchangedSkippedCount++;
      continue;
    }

    if (params.onlyNew) {
      if (changeType === 'new') newCount++;
      else if (changeType === 'updated') updatedCount++;
    }

    nextState[key] = fp;
    emitted.push({ ...item, changeType });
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
