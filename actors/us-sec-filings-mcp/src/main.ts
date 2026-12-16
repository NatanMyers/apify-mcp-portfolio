import { Actor, ActorInputError, log } from 'apify';
import { safeCharge } from './billing.js';
import { fetchSecFilings } from './sec.js';
import type { SecFilingsInput } from './types.js';

await Actor.init();

try {
  let rawInput: SecFilingsInput = {
    tickers: ['AAPL'],
    forms: ['10-K', '10-Q', '8-K'],
    maxFilingsPerTicker: 10,
  };
  try {
    rawInput = (await Actor.getInput<SecFilingsInput>()) ?? rawInput;
  } catch (err) {
    if (!(err instanceof ActorInputError) || err.code !== 'NOT_FOUND') {
      throw err;
    }
  }

  const tickers = Array.isArray(rawInput.tickers)
    ? rawInput.tickers.map((t) => String(t).trim()).filter(Boolean).slice(0, 25)
    : [];

  if (tickers.length === 0) {
    throw new Error('Input "tickers" must contain at least one stock ticker symbol.');
  }

  const startCharge = await safeCharge('actor-start', 1);
  if (startCharge.limitReached) {
    await Actor.exit();
  }

  log.info('Fetching SEC EDGAR filings', {
    tickers,
    forms: rawInput.forms,
    includeFinancialHighlights: Boolean(rawInput.includeFinancialHighlights),
  });

  const filings = await fetchSecFilings({ ...rawInput, tickers });

  let pushed = 0;
  const batchSize = 25;
  for (let i = 0; i < filings.length; i += batchSize) {
    const batch = filings.slice(i, i + batchSize);
    await Actor.pushData(batch);
    pushed += batch.length;

    const recordCharge = await safeCharge('filing-record', batch.length);
    if (recordCharge.limitReached) {
      break;
    }
  }

  log.info(`Completed run. Pushed ${pushed} normalized SEC filing record(s).`);
  await Actor.exit();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  log.exception(err as Error, 'us-sec-filings-mcp failed');
  await Actor.fail(message);
}
