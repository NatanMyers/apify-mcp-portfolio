import { Actor, ActorInputError, log } from 'apify';
import { getRemainingChargeableCount, safeCharge } from './billing.js';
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
  const hasExplicitIpsKey = 'ips' in inputObj && inputObj.ips !== undefined;
  const hasExplicitChecksKey = 'checks' in inputObj && inputObj.checks !== undefined;
  const hasTargetKey = hasExplicitIpsKey || hasExplicitChecksKey;
  const isZeroArgCall = !hadExplicitInput || !hasTargetKey;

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
    let remaining = getRemainingChargeableCount('ip-classified');
    const slice = results.slice(i, i + batchSize);
    const batch: typeof results = [];
    for (const r of slice) {
      if (r.isValidIp) {
        if (remaining <= 0) {
          break;
        }
        remaining--;
        batch.push(r);
      } else {
        batch.push(r);
      }
    }
    if (batch.length === 0) break;

    await Actor.pushData(batch);

    const validInBatch = batch.filter((r) => r.isValidIp).length;
    const invalidInBatch = batch.length - validInBatch;
    pushedValid += validInBatch;
    malformedSkippedBilling += invalidInBatch;

    if (validInBatch > 0) {
      const chargeRes = await safeCharge('ip-classified', validInBatch);
      chargedCount += chargeRes.chargedCount;
      if (chargeRes.limitReached) {
        break;
      }
    }
    if (batch.length < slice.length) {
      break;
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
