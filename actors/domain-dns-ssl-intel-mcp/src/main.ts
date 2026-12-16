import { Actor, ActorInputError, log } from 'apify';
import { safeCharge } from './billing.js';
import { inspectDomain } from './intel.js';
import type { DomainIntelInput } from './types.js';

await Actor.init();

try {
  let rawInput: DomainIntelInput = { domains: ['example.com'] };
  try {
    rawInput = (await Actor.getInput<DomainIntelInput>()) ?? rawInput;
  } catch (err) {
    if (!(err instanceof ActorInputError) || err.code !== 'NOT_FOUND') {
      throw err;
    }
  }

  const domains = Array.isArray(rawInput.domains)
    ? rawInput.domains.map((d) => String(d).trim()).filter(Boolean).slice(0, 100)
    : [];

  if (domains.length === 0) {
    throw new Error('Input "domains" must contain at least one public domain name.');
  }

  const startCharge = await safeCharge('actor-start', 1);
  if (startCharge.limitReached) {
    await Actor.exit();
  }

  log.info(`Running pure-Node DNS/TLS/RDAP intel for ${domains.length} domain(s)`);

  const concurrency = 5;
  let cursor = 0;
  let checkedCount = 0;
  let limitReached = false;

  const workers = Array.from({ length: Math.min(concurrency, domains.length) }, async () => {
    while (!limitReached) {
      const idx = cursor++;
      if (idx >= domains.length) break;

      const report = await inspectDomain(domains[idx], rawInput);
      await Actor.pushData(report);
      checkedCount++;

      const domainCharge = await safeCharge('domain-checked', 1);
      if (domainCharge.limitReached) {
        limitReached = true;
        break;
      }
    }
  });

  await Promise.all(workers);
  log.info(`Completed run. Inspected ${checkedCount} domain(s).`);
  await Actor.exit();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  log.exception(err as Error, 'domain-dns-ssl-intel-mcp failed');
  await Actor.fail(message);
}
