import { Actor, ActorInputError, log } from 'apify';
import { safeCharge } from './billing.js';
import { classifyIp } from './cidr.js';
import { loadCidrIndex } from './feeds.js';
import type { IpCheckInputItem, IpLookupInput } from './types.js';

const DEFAULT_ZERO_ARG_IPS = ['3.4.12.4', '104.16.0.1', '104.210.140.130'];

await Actor.init();

try {
  let rawInput: IpLookupInput | null = null;
  let hadExplicitInput = true;
  try {
    rawInput = await Actor.getInput<IpLookupInput>();
  } catch (err) {
    if (err instanceof ActorInputError && err.code === 'NOT_FOUND') {
      hadExplicitInput = false;
    } else {
      throw err;
    }
  }

  const inputObj: IpLookupInput = rawInput ?? {};
  const hasExplicitIps = Array.isArray(inputObj.ips) && inputObj.ips.length > 0;
  const hasExplicitChecks = Array.isArray(inputObj.checks) && inputObj.checks.length > 0;
  const isZeroArgCall = !hadExplicitInput || (!hasExplicitIps && !hasExplicitChecks);

  const itemsToClassify: IpCheckInputItem[] = [];
  if (isZeroArgCall) {
    for (const ip of DEFAULT_ZERO_ARG_IPS) {
      itemsToClassify.push({ ip });
    }
  } else {
    for (const ip of (inputObj.ips ?? []).slice(0, 10_000)) {
      itemsToClassify.push({ ip: String(ip) });
    }
    for (const chk of (inputObj.checks ?? []).slice(0, 10_000)) {
      if (chk && typeof chk.ip === 'string') {
        itemsToClassify.push({ ip: chk.ip, claimedBot: chk.claimedBot });
      }
    }
  }

  log.info('Loading official Cloud, CDN & AI crawler CIDR feeds', {
    itemCount: itemsToClassify.length,
    filteredProviders: inputObj.includeProviders?.length ?? 0,
  });

  const report = await loadCidrIndex({ includeProviders: inputObj.includeProviders });

  const results = itemsToClassify.map((item) =>
    classifyIp(report.index, item.ip, item.claimedBot),
  );

  let pushedValid = 0;
  let malformedSkippedBilling = 0;
  let chargedCount = 0;
  const batchSize = 100;

  for (let i = 0; i < results.length; i += batchSize) {
    const batch = results.slice(i, i + batchSize);
    await Actor.pushData(batch);

    const validInBatch = batch.filter((r) => r.isValidIp).length;
    const invalidInBatch = batch.length - validInBatch;
    pushedValid += validInBatch;
    malformedSkippedBilling += invalidInBatch;

    if (validInBatch > 0) {
      const chargeRes = await safeCharge('ip-classified', validInBatch);
      chargedCount += validInBatch;
      if (chargeRes.limitReached) {
        break;
      }
    }
  }

  // Privacy invariant: NEVER write input IP addresses into logs or RUN_SUMMARY
  await Actor.setValue('RUN_SUMMARY', {
    actor: 'cloud-ai-crawler-ip-lookup',
    timestamp: new Date().toISOString(),
    zeroArgDefaultMode: isZeroArgCall,
    loadedFeedsCount: report.loadedFeedIds.length,
    loadedFeeds: report.loadedFeedIds,
    failedFeeds: report.failedFeeds,
    totalCidrsIndexed: report.totalCidrs,
    totalInputsEvaluated: results.length,
    validIpsBilled: chargedCount,
    malformedIpsUnbilled: malformedSkippedBilling,
  });

  log.info(
    `Completed IP attribution across ${report.loadedFeedIds.length} feeds (${report.totalCidrs} CIDRs). Classified ${pushedValid} valid IP(s).`,
  );
  await Actor.exit();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  log.exception(err as Error, 'cloud-ai-crawler-ip-lookup failed');
  await Actor.fail(message);
}
