import { Actor, ActorInputError, log } from 'apify';
import { analyzeUrl } from './analyzer.js';
import { safeCharge } from './billing.js';
import type { PreflightInput } from './types.js';

await Actor.init();

try {
  let rawInput: PreflightInput = { urls: ['https://example.com'] };
  try {
    rawInput = (await Actor.getInput<PreflightInput>()) ?? { urls: ['https://example.com'] };
  } catch (err) {
    if (!(err instanceof ActorInputError) || err.code !== 'NOT_FOUND') {
      throw err;
    }
  }

  const urls = Array.isArray(rawInput.urls)
    ? rawInput.urls.map((u) => String(u).trim()).filter(Boolean).slice(0, 100)
    : [];

  if (urls.length === 0) {
    throw new Error('Input "urls" must contain at least one public HTTP/HTTPS URL.');
  }

  const startCharge = await safeCharge('actor-start', 1);
  if (startCharge.limitReached) {
    await Actor.exit();
  }

  log.info(`Starting pure-HTTP preflight audit for ${urls.length} URL(s)`);

  const concurrency = 5;
  let cursor = 0;
  let auditedCount = 0;
  let limitReached = false;

  const workers = Array.from({ length: Math.min(concurrency, urls.length) }, async () => {
    while (!limitReached) {
      const idx = cursor++;
      if (idx >= urls.length) break;

      const report = await analyzeUrl(urls[idx], rawInput);
      await Actor.pushData(report);
      auditedCount++;

      const urlCharge = await safeCharge('url-audited', 1);
      if (urlCharge.limitReached) {
        limitReached = true;
        break;
      }
    }
  });

  await Promise.all(workers);
  log.info(`Completed run. Audited ${auditedCount} URL(s).`);
  await Actor.exit();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  log.exception(err as Error, 'web-preflight-mcp failed');
  await Actor.fail(message);
}
