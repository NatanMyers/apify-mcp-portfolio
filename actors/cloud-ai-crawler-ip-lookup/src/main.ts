import { Actor, ActorInputError, log } from 'apify';
import { getRemainingChargeableCount, safeCharge } from './billing.js';
import { classifyIp } from './cidr.js';
import { loadCidrIndex } from './feeds.js';
import type { IpCheckInputItem, IpLookupInput } from './types.js';

const COMPLIANCE_DISCLAIMER =
  'Technical pre-flight and decision-support utility only—not legal, regulatory, cybersecurity, clinical, or financial advice. Independent community Actor not affiliated with or endorsed by the European Commission, EMA, CISA, or the Government of Israel. Always verify outputs against official portals (TRACES-NT, ENISA SRP, CTIS, data.gov.il, mr.gov.il) before regulatory filings or commercial commitments.';
const DEFAULT_ZERO_ARG_IPS = ['3.4.12.4', '104.16.0.1', '104.210.140.130'];
const FREE_MAX_IPS = 200;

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
  const isFreeTierCloud = Actor.isAtHome() && !Actor.configuration.userIsPaying;

  let itemsToClassify: IpCheckInputItem[] = [];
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

  const freeTierCapApplied = isFreeTierCloud && itemsToClassify.length > FREE_MAX_IPS;
  if (freeTierCapApplied) {
    const requestedCount = itemsToClassify.length;
    itemsToClassify = itemsToClassify.slice(0, FREE_MAX_IPS);
    await Actor.setStatusMessage(
      `Free-tier cap applied: limited IP batch from ${requestedCount} to ${FREE_MAX_IPS} IPs. Upgrade to a paid Apify plan for up to 10,000 IPs per run.`,
    );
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
  let chargeLimitReached = false;
  const batchSize = 100;

  for (let i = 0; i < results.length; i += batchSize) {
    let remaining = getRemainingChargeableCount('ip-classified');
    const slice = results.slice(i, i + batchSize);
    const batch: typeof results = [];
    for (const r of slice) {
      if (r.isValidIp) {
        if (remaining <= 0) {
          chargeLimitReached = true;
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
        chargeLimitReached = true;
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
    freeTierCapApplied,
    loadedFeedsCount: report.loadedFeedIds.length,
    loadedFeeds: report.loadedFeedIds,
    sourcesNotLoaded: report.failedFeeds,
    failedFeeds: report.failedFeeds,
    totalCidrsIndexed: report.totalCidrs,
    totalInputsEvaluated: results.length,
    validIpsBilled: chargedCount,
    malformedIpsUnbilled: malformedSkippedBilling,
    disclaimer: COMPLIANCE_DISCLAIMER,
  });

  log.info(
    `Completed IP attribution across ${report.loadedFeedIds.length} feeds (${report.totalCidrs} CIDRs). Classified ${pushedValid} valid IP(s).`,
  );
  if (chargeLimitReached) {
    await Actor.exit('Spending limit reached; partial results saved.');
  } else {
    await Actor.exit();
  }
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  log.exception(err as Error, 'cloud-ai-crawler-ip-lookup failed');
  await Actor.fail(message);
}
