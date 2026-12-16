import type {
  ComponentAuditResult,
  EolStatus,
  EpssScore,
  KevHit,
  ParsedComponent,
  RiskTier,
  VulnerabilityFinding,
} from './types.js';

export function computePriorityAndTier(params: {
  comp: ParsedComponent;
  eol: EolStatus;
  osvVulnCount: number;
  allCves: string[];
  kevMap: Map<string, KevHit>;
  epssMap: Map<string, EpssScore>;
  vulnDetailsMap: Map<string, { cveIds: string[]; summary: string | null }>;
  osvIds: string[];
}): ComponentAuditResult {
  const { comp, eol, osvVulnCount, allCves, kevMap, epssMap, vulnDetailsMap, osvIds } = params;

  const kevHits: KevHit[] = [];
  const kevCves: string[] = [];
  let maxEpss: number | null = null;
  let maxEpssPercentile: number | null = null;

  for (const cve of allCves) {
    const k = kevMap.get(cve);
    if (k) {
      kevCves.push(cve);
      kevHits.push(k);
    }
    const e = epssMap.get(cve);
    if (e) {
      if (maxEpss === null || e.epss > maxEpss) {
        maxEpss = Number(e.epss.toFixed(5));
        maxEpssPercentile = Number(e.percentile.toFixed(5));
      }
    }
  }

  let score = 0;
  if (kevHits.length > 0) {
    score += 55;
    if (kevHits.some((h) => h.knownRansomwareCampaignUse.toLowerCase() === 'known')) {
      score += 10;
    }
  }
  if (eol.isEol === true) {
    score += 35;
  } else if (eol.eolDate) {
    const msUntilEol = Date.parse(eol.eolDate) - Date.now();
    if (Number.isFinite(msUntilEol) && msUntilEol > 0 && msUntilEol <= 90 * 86_400_000) {
      score += 20;
    }
  }

  if (maxEpss !== null) {
    if (maxEpss >= 0.5) score += 30;
    else if (maxEpss >= 0.1) score += 20;
    else if (maxEpss >= 0.01) score += 10;
  }

  if (osvVulnCount >= 5) score += 15;
  else if (osvVulnCount >= 1) score += 8;

  const priorityScore = Math.min(100, score);

  let riskTier: RiskTier = 'OK';
  if (kevCves.length > 0 || priorityScore >= 70) {
    riskTier = 'CRITICAL';
  } else if (priorityScore >= 45) {
    riskTier = 'HIGH';
  } else if (priorityScore >= 25) {
    riskTier = 'MEDIUM';
  } else if (priorityScore >= 10) {
    riskTier = 'LOW';
  }

  const euCraArticle14Alert = kevCves.length > 0;
  let recommendedAction = 'Monitor on next weekly SBOM audit.';
  if (kevCves.length > 0) {
    recommendedAction = `URGENT (CISA KEV / EU CRA Art. 14 24h early-warning & 72h reporting exposure): Patch ${kevCves.slice(0, 3).join(', ')} immediately${eol.latestRelease ? ` and upgrade to ${eol.latestRelease}` : ''}.`;
  } else if (eol.isEol && osvVulnCount > 0) {
    recommendedAction = `End-of-Life cycle (${eol.matchedCycle ?? comp.version}) with ${osvVulnCount} known OSV vulnerabilities: upgrade to supported release ${eol.latestRelease ?? 'latest'}.`;
  } else if (eol.isEol) {
    recommendedAction = `End-of-Life reached (${eol.eolDate ?? eol.matchedCycle}): plan upgrade to maintained version ${eol.latestRelease ?? 'latest'}.`;
  } else if (maxEpss !== null && maxEpss >= 0.1) {
    recommendedAction = `High exploitation probability (EPSS ${(maxEpss * 100).toFixed(1)}%): prioritize patching ${allCves.slice(0, 3).join(', ')}.`;
  } else if (osvVulnCount > 0) {
    recommendedAction = `Review ${osvVulnCount} OSV advisory/advisories in next maintenance sprint.`;
  }

  const vulnerabilities: VulnerabilityFinding[] = osvIds.slice(0, 10).map((osvId) => {
    const det = vulnDetailsMap.get(osvId);
    const cveIds = det?.cveIds ?? (osvId.startsWith('CVE-') ? [osvId] : []);
    let bestEpss: number | null = null;
    let bestPct: number | null = null;
    for (const cve of cveIds) {
      const e = epssMap.get(cve);
      if (e && (bestEpss === null || e.epss > bestEpss)) {
        bestEpss = Number(e.epss.toFixed(5));
        bestPct = Number(e.percentile.toFixed(5));
      }
    }
    return {
      osvId,
      cveIds,
      summary: det?.summary ?? null,
      isKev: cveIds.some((c) => kevMap.has(c)),
      epss: bestEpss,
      epssPercentile: bestPct,
    };
  });

  // Include explicit CVEs not tied to OSV IDs if any
  for (const cve of comp.explicitCves) {
    if (!vulnerabilities.some((v) => v.cveIds.includes(cve))) {
      const e = epssMap.get(cve);
      vulnerabilities.push({
        osvId: cve,
        cveIds: [cve],
        summary: kevMap.get(cve)?.vulnerabilityName ?? null,
        isKev: kevMap.has(cve),
        epss: e ? Number(e.epss.toFixed(5)) : null,
        epssPercentile: e ? Number(e.percentile.toFixed(5)) : null,
      });
    }
  }

  return {
    name: comp.name,
    version: comp.version,
    ecosystem: comp.ecosystem,
    eolProduct: eol.matchedProduct,
    purl: comp.purl,
    billable: comp.billable,
    riskTier,
    priorityScore,
    isEol: eol.isEol,
    eolDate: eol.eolDate,
    latestRelease: eol.latestRelease,
    osvVulnCount,
    cveIds: allCves,
    kevCves,
    euCraArticle14Alert,
    kevHits,
    maxEpss,
    maxEpssPercentile,
    recommendedAction,
    vulnerabilities,
  };
}
