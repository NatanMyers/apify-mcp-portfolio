import { Actor, ActorInputError, log } from 'apify';
import { safeCharge } from './billing.js';
import { searchIsraeliCompanies } from './registry.js';
import type { CompaniesRegistryInput } from './types.js';

await Actor.init();

try {
  let rawInput: CompaniesRegistryInput = { companyNumbers: ['510000011'] };
  try {
    rawInput = (await Actor.getInput<CompaniesRegistryInput>()) ?? rawInput;
  } catch (err) {
    if (!(err instanceof ActorInputError) || err.code !== 'NOT_FOUND') {
      throw err;
    }
  }

  const input: CompaniesRegistryInput = {
    query: rawInput.query ?? '',
    companyNumbers: rawInput.companyNumbers,
    activeOnly: rawInput.activeOnly ?? false,
    excludeViolating: rawInput.excludeViolating ?? false,
    city: rawInput.city,
    maxResults: rawInput.maxResults ?? 25,
  };

  const startCharge = await safeCharge('actor-start', 1);
  if (startCharge.limitReached) {
    await Actor.exit();
  }

  log.info('Querying Israel Companies Registrar on data.gov.il', {
    query: input.query,
    companyNumbersCount: input.companyNumbers?.length ?? 0,
    activeOnly: input.activeOnly,
    maxResults: input.maxResults,
  });

  const companies = await searchIsraeliCompanies(input);

  let pushed = 0;
  const batchSize = 25;
  for (let i = 0; i < companies.length; i += batchSize) {
    const batch = companies.slice(i, i + batchSize);
    await Actor.pushData(batch);
    pushed += batch.length;

    const recordCharge = await safeCharge('company-record', batch.length);
    if (recordCharge.limitReached) {
      break;
    }
  }

  log.info(`Completed run. Pushed ${pushed} normalized company record(s).`);
  await Actor.exit();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  log.exception(err as Error, 'il-companies-registry-mcp failed');
  await Actor.fail(message);
}
