import { Actor, ActorInputError, log } from 'apify';
import { safeCharge } from './billing.js';
import { searchIsraeliTenders } from './client.js';
import type { TenderSearchInput } from './types.js';

await Actor.init();

try {
  let rawInput: TenderSearchInput = {};
  try {
    rawInput = (await Actor.getInput<TenderSearchInput>()) ?? {};
  } catch (err) {
    if (!(err instanceof ActorInputError) || err.code !== 'NOT_FOUND') {
      throw err;
    }
  }

  const input: TenderSearchInput = {
    query: rawInput.query ?? '',
    tenderTypes: rawInput.tenderTypes ?? ['office', 'central'],
    publisher: rawInput.publisher,
    activeOnly: rawInput.activeOnly ?? false,
    publishedSince: rawInput.publishedSince,
    minVolumeIls: rawInput.minVolumeIls,
    maxResults: rawInput.maxResults ?? 25,
  };

  const startCharge = await safeCharge('actor-start', 1);
  if (startCharge.limitReached) {
    await Actor.exit();
  }

  log.info('Searching BudgetKey Israeli open procurement data', {
    query: input.query,
    tenderTypes: input.tenderTypes,
    activeOnly: input.activeOnly,
    maxResults: input.maxResults,
  });

  const tenders = await searchIsraeliTenders(input);

  let pushedCount = 0;
  const batchSize = 25;
  for (let i = 0; i < tenders.length; i += batchSize) {
    const batch = tenders.slice(i, i + batchSize);
    await Actor.pushData(batch);
    pushedCount += batch.length;

    const recordCharge = await safeCharge('tender-record', batch.length);
    if (recordCharge.limitReached) {
      break;
    }
  }

  log.info(`Completed run. Pushed ${pushedCount} normalized tender record(s).`);
  await Actor.exit();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  log.exception(err as Error, 'il-gov-tenders-mcp failed');
  await Actor.fail(message);
}
