import { Actor, ActorInputError, log } from 'apify';
import { getRemainingChargeableCount, safeCharge } from './billing.js';
import {
  fetchEolProducts,
  fetchFirstEpssScores,
  fetchOsvVulnDetails,
  loadCisaKevMap,
  matchEolCycle,
  queryOsvBatch,
} from './feeds.js';
import { parseInputComponents } from './sbomParser.js';
import { computePriorityAndTier } from './scorer.js';
import type { ComponentInput, SbomAuditorInput } from './types.js';

const DEFAULT_ZERO_ARG_COMPONENTS: ComponentInput[] = [
  { name: 'nodejs', product: 'nodejs', version: '18.19.0', ecosystem: 'npm' },
  { name: 'lodash', version: '4.17.20', ecosystem: 'npm' },
  { name: 'postgresql', product: 'postgresql', version: '13.14' },
];

const COMPLIANCE_DISCLAIMER =
  'Technical pre-flight and decision-support utility only—not legal, regulatory, cybersecurity, clinical, or financial advice. Independent community Actor not affiliated with or endorsed by the European Commission, EMA, CISA, or the Government of Israel. Always verify outputs against official portals (TRACES-NT, ENISA SRP, CTIS, data.gov.il, mr.gov.il) before regulatory filings or commercial commitments.';
const FREE_MAX_COMPS = 25;

await Actor.init();

try {
  let rawInput: SbomAuditorInput | null = null;
  let hadExplicitInput = true;
  try {
    rawInput = await Actor.getInput<SbomAuditorInput>();
  } catch (err) {
    if (err instanceof ActorInputError && err.code === 'NOT_FOUND') {
      hadExplicitInput = false;
    } else {
      throw err;
    }
  }

  const inputObj: SbomAuditorInput = rawInput ?? {};
  const isFreeTierCloud = Actor.isAtHome() && !Actor.configuration.userIsPaying;
  const maxVulnLookupsPerComp = Math.min(Math.max(inputObj.maxVulnLookupsPerComponent ?? 6, 1), 25);

  let sbomData: unknown = inputObj.sbom;
  if (!sbomData && inputObj.sbomUrl && inputObj.sbomUrl.trim()) {
    const res = await fetch(inputObj.sbomUrl.trim(), {
      headers: { Accept: 'application/json', 'User-Agent': 'sbom-eol-kev-epss-auditor/1.0' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch sbomUrl: HTTP ${res.status}`);
    }
    sbomData = await res.json();
  }

  const hasExplicitKey =
    ('sbom' in inputObj && inputObj.sbom !== undefined) ||
    ('sbomUrl' in inputObj && Boolean(inputObj.sbomUrl?.trim())) ||
    ('components' in inputObj && inputObj.components !== undefined);
  const isZeroArgCall = !hadExplicitInput || !hasExplicitKey;

  const components = parseInputComponents({
    sbom: sbomData,
    components: isZeroArgCall ? DEFAULT_ZERO_ARG_COMPONENTS : inputObj.components,
  });

  let billableComps = components.filter((c) => c.billable);
  const freeTierCapApplied = isFreeTierCloud && billableComps.length > FREE_MAX_COMPS;
  if (freeTierCapApplied) {
    const requestedCount = billableComps.length;
    billableComps = billableComps.slice(0, FREE_MAX_COMPS);
    await Actor.setStatusMessage(
      `Free-tier cap applied: limited SBOM audit from ${requestedCount} to ${FREE_MAX_COMPS} components. Upgrade to a paid Apify plan for full SBOM manifests.`,
    );
  }

  const preflightRemaining = getRemainingChargeableCount('component-audited');
  if (Number.isFinite(preflightRemaining) && preflightRemaining < billableComps.length) {
    billableComps = billableComps.slice(0, Math.max(0, preflightRemaining));
  }

  if (billableComps.length === 0) {
    await Actor.setValue('RUN_SUMMARY', {
      actor: 'sbom-eol-kev-epss-auditor',
      timestamp: new Date().toISOString(),
      zeroArgDefaultMode: isZeroArgCall,
      freeTierCapApplied,
      auditedComponentsBilled: 0,
      unparseableSkippedCount: components.length,
      disclaimer: COMPLIANCE_DISCLAIMER,
    });
    await Actor.exit();
  }

  log.info('Auditing SBOM/components across endoflife.date, OSV.dev, CISA KEV & FIRST EPSS', {
    componentCount: billableComps.length,
  });

  const eolSlugs = billableComps.map((c) => c.eolProduct).filter((s): s is string => Boolean(s));

  const [kevMap, releasesMap, osvByIndex] = await Promise.all([
    loadCisaKevMap(),
    fetchEolProducts(eolSlugs),
    queryOsvBatch(billableComps),
  ]);

  const vulnIdsToLookup = new Set<string>();
  billableComps.forEach((_, idx) => {
    const ids = osvByIndex.get(idx) ?? [];
    for (const id of ids.slice(0, maxVulnLookupsPerComp)) {
      vulnIdsToLookup.add(id);
    }
  });

  const vulnDetailsMap = await fetchOsvVulnDetails([...vulnIdsToLookup]);

  const allCvesSet = new Set<string>();
  billableComps.forEach((comp, idx) => {
    for (const cve of comp.explicitCves) allCvesSet.add(cve);
    for (const id of osvByIndex.get(idx) ?? []) {
      if (id.startsWith('CVE-')) allCvesSet.add(id.toUpperCase());
      for (const cve of vulnDetailsMap.get(id)?.cveIds ?? []) allCvesSet.add(cve);
    }
  });

  const epssMap = await fetchFirstEpssScores([...allCvesSet]);

  const findings = billableComps.map((comp, idx) => {
    const eol = matchEolCycle(comp.eolProduct, comp.version, releasesMap);
    const osvIds = osvByIndex.get(idx) ?? [];
    const compCves = new Set<string>(comp.explicitCves);
    for (const id of osvIds) {
      if (id.startsWith('CVE-')) compCves.add(id.toUpperCase());
      for (const cve of vulnDetailsMap.get(id)?.cveIds ?? []) compCves.add(cve);
    }
    return computePriorityAndTier({
      comp,
      eol,
      osvVulnCount: osvIds.length,
      allCves: [...compCves],
      kevMap,
      epssMap,
      vulnDetailsMap,
      osvIds,
    });
  });

  // Sort CISA KEV active exploits first ahead of EPSS/priority score
  findings.sort(
    (a, b) =>
      (b.kevCves.length > 0 ? 1 : 0) - (a.kevCves.length > 0 ? 1 : 0) ||
      b.priorityScore - a.priorityScore ||
      b.osvVulnCount - a.osvVulnCount,
  );

  let pushed = 0;
  let billed = 0;
  let chargeLimitReached = false;
  const batchSize = 25;
  for (let i = 0; i < findings.length; i += batchSize) {
    const remaining = getRemainingChargeableCount('component-audited');
    if (remaining <= 0) {
      chargeLimitReached = true;
      log.warning('Max total charge limit reached before next SBOM batch. Stopping.');
      break;
    }
    const batch = findings.slice(i, Math.min(i + batchSize, i + remaining));
    if (batch.length === 0) break;

    await Actor.pushData(batch);
    pushed += batch.length;
    const chargeRes = await safeCharge('component-audited', batch.length);
    billed += chargeRes.chargedCount;
    if (chargeRes.limitReached) {
      chargeLimitReached = true;
      break;
    }
  }

  await Actor.setValue('RUN_SUMMARY', {
    actor: 'sbom-eol-kev-epss-auditor',
    timestamp: new Date().toISOString(),
    zeroArgDefaultMode: isZeroArgCall,
    freeTierCapApplied,
    auditedComponentsBilled: billed,
    unparseableSkippedCount: components.length - billableComps.length,
    criticalCount: findings.filter((f) => f.riskTier === 'CRITICAL').length,
    highCount: findings.filter((f) => f.riskTier === 'HIGH').length,
    eolCount: findings.filter((f) => f.isEol === true).length,
    kevMatchedCount: findings.filter((f) => f.kevCves.length > 0).length,
    kevCatalogSize: kevMap.size,
    disclaimer: COMPLIANCE_DISCLAIMER,
  });

  log.info(`Completed SBOM audit of ${pushed} component(s).`);
  if (chargeLimitReached) {
    await Actor.exit('Spending limit reached; partial results saved.');
  } else {
    await Actor.exit();
  }
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  log.exception(err as Error, 'sbom-eol-kev-epss-auditor failed');
  await Actor.fail(message);
}
