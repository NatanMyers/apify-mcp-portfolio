import { Actor, ActorInputError, log } from 'apify';
import { safeCharge } from './billing.js';
import { runKybChecks } from './kyb.js';
import type { KybInput } from './types.js';

await Actor.init();

try {
  let rawInput: KybInput = { vatNumbers: ['IE6388047V'] };
  try {
    rawInput = (await Actor.getInput<KybInput>()) ?? rawInput;
  } catch (err) {
    if (!(err instanceof ActorInputError) || err.code !== 'NOT_FOUND') {
      throw err;
    }
  }

  const totalQueries =
    (rawInput.vatNumbers?.length ?? 0) +
    (rawInput.leiCodes?.length ?? 0) +
    (rawInput.companyNames?.length ?? 0);

  if (totalQueries === 0) {
    throw new Error('Provide at least one item in vatNumbers, leiCodes, or companyNames.');
  }

  const startCharge = await safeCharge('actor-start', 1);
  if (startCharge.limitReached) {
    await Actor.exit();
  }

  log.info('Running EU VAT (VIES) & GLEIF LEI KYB checks', {
    vatCount: rawInput.vatNumbers?.length ?? 0,
    leiCount: rawInput.leiCodes?.length ?? 0,
    nameCount: rawInput.companyNames?.length ?? 0,
  });

  const checks = await runKybChecks(rawInput);

  let pushed = 0;
  for (const record of checks) {
    await Actor.pushData(record);
    pushed++;
    const charge = await safeCharge('kyb-check', 1);
    if (charge.limitReached) {
      break;
    }
  }

  log.info(`Completed run. Pushed ${pushed} KYB verification record(s).`);
  await Actor.exit();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  log.exception(err as Error, 'eu-vat-gleif-kyb-mcp failed');
  await Actor.fail(message);
}
