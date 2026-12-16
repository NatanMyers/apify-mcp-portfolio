import { Actor, ActorInputError, log } from 'apify';
import { safeCharge } from './billing.js';
import { searchClinicalOrFda } from './trials.js';
import type { ClinicalTrialsInput } from './types.js';

await Actor.init();

try {
  let rawInput: ClinicalTrialsInput = {
    mode: 'clinical-trials',
    condition: 'diabetes',
    maxResults: 25,
  };
  try {
    rawInput = (await Actor.getInput<ClinicalTrialsInput>()) ?? rawInput;
  } catch (err) {
    if (!(err instanceof ActorInputError) || err.code !== 'NOT_FOUND') {
      throw err;
    }
  }

  const startCharge = await safeCharge('actor-start', 1);
  if (startCharge.limitReached) {
    await Actor.exit();
  }

  log.info('Querying clinical/regulatory open data', {
    mode: rawInput.mode ?? 'clinical-trials',
    condition: rawInput.condition,
    intervention: rawInput.intervention,
    maxResults: rawInput.maxResults ?? 25,
  });

  const records = await searchClinicalOrFda(rawInput);

  let pushed = 0;
  const batchSize = 25;
  for (let i = 0; i < records.length; i += batchSize) {
    const batch = records.slice(i, i + batchSize);
    await Actor.pushData(batch);
    pushed += batch.length;

    const recordCharge = await safeCharge('study-record', batch.length);
    if (recordCharge.limitReached) {
      break;
    }
  }

  log.info(`Completed run. Pushed ${pushed} normalized record(s).`);
  await Actor.exit();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  log.exception(err as Error, 'us-clinical-trials-mcp failed');
  await Actor.fail(message);
}
