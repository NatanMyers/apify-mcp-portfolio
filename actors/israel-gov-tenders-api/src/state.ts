import { Actor, log } from 'apify';
import type { DeltaChangeType, NormalizedTender } from './types.js';

export type SeenStateMap = Record<string, string>;

export function getTenderRecordKey(tender: NormalizedTender): string {
  if (tender.publicationId !== null && tender.publicationId !== undefined && String(tender.publicationId).trim() !== '') {
    return `pub:${String(tender.publicationId).trim()}`;
  }
  if (tender.tenderId) {
    return `tid:${tender.tenderId}`;
  }
  return `title:${tender.tenderType}:${tender.pageTitle}`;
}

export function getTenderFingerprint(tender: NormalizedTender): string {
  return [
    tender.status ?? '',
    tender.decision ?? '',
    tender.lastUpdateDate ?? '',
    String(tender.volume ?? ''),
    String(tender.contractVolume ?? ''),
    String(tender.contractExecuted ?? ''),
    tender.claimDate ?? '',
  ].join('|');
}

export function applyTenderDeltaFilter(params: {
  items: NormalizedTender[];
  onlyNew: boolean;
  priorState: SeenStateMap;
  seenIdsInput?: string[];
}): {
  emitted: NormalizedTender[];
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
      const key = trimmed.slice(0, sepIdx);
      const fp = trimmed.slice(sepIdx + 2);
      nextState[key] = fp;
    } else {
      const key = trimmed.includes(':') ? trimmed : `pub:${trimmed}`;
      if (!(key in nextState)) {
        nextState[key] = '__SEEN_ID__';
      }
      if (!(trimmed in nextState)) {
        nextState[trimmed] = '__SEEN_ID__';
      }
    }
  }

  const emitted: NormalizedTender[] = [];
  let newCount = 0;
  let updatedCount = 0;
  let unchangedSkippedCount = 0;

  for (const item of params.items) {
    const key = getTenderRecordKey(item);
    const bareId = item.publicationId !== null && item.publicationId !== undefined ? String(item.publicationId).trim() : '';
    const fp = getTenderFingerprint(item);
    const existingFp = nextState[key] ?? (bareId ? nextState[bareId] : undefined);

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

  return {
    emitted,
    nextState,
    newCount,
    updatedCount,
    unchangedSkippedCount,
  };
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
