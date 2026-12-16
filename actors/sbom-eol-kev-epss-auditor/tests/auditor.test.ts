import { describe, expect, it } from 'vitest';
import { buildOsvQueryBody, fetchFirstEpssScores, loadCisaKevMap, matchEolCycle } from '../src/feeds.js';
import { parseInputComponents, parsePurl } from '../src/sbomParser.js';
import { computePriorityAndTier } from '../src/scorer.js';

describe('sbom-eol-kev-epss-auditor', () => {
  it('parses CycloneDX, SPDX, and PURL strings cleanly (including scoped npm and Maven)', () => {
    expect(parsePurl('pkg:npm/lodash@4.17.20')).toEqual({
      ecosystem: 'npm',
      name: 'lodash',
      version: '4.17.20',
    });
    expect(parsePurl('pkg:npm/%40angular/core@16.2.0')).toEqual({
      ecosystem: 'npm',
      name: '@angular/core',
      version: '16.2.0',
    });
    expect(parsePurl('pkg:maven/org.apache.logging.log4j/log4j-core@2.14.1')).toEqual({
      ecosystem: 'Maven',
      name: 'org.apache.logging.log4j:log4j-core',
      version: '2.14.1',
    });

    const cdx = parseInputComponents({
      sbom: {
        bomFormat: 'CycloneDX',
        components: [
          { name: 'lodash', version: '4.17.20', purl: 'pkg:npm/lodash@4.17.20' },
          { name: 'nodejs', version: '18.19.0' },
          { group: '@angular', name: 'core', version: '16.2.0', purl: 'pkg:npm/%40angular/core@16.2.0' },
        ],
      },
    });
    expect(cdx).toHaveLength(3);
    expect(cdx[0].ecosystem).toBe('npm');
    expect(cdx[0].eolProduct).toBeNull(); // Regular library does not hit endoflife.date 404
    expect(cdx[1].eolProduct).toBe('nodejs');
    expect(cdx[2].eolProduct).toBe('angular');
    expect(buildOsvQueryBody(cdx[0])).toEqual({ package: { purl: 'pkg:npm/lodash@4.17.20' } });

    const spdx = parseInputComponents({
      sbom: {
        spdxVersion: 'SPDX-2.3',
        packages: [
          {
            name: 'requests',
            versionInfo: '2.31.0',
            externalRefs: [{ referenceType: 'purl', referenceLocator: 'pkg:pypi/requests@2.31.0' }],
          },
        ],
      },
    });
    expect(spdx[0].ecosystem).toBe('PyPI');
    expect(spdx[0].eolProduct).toBeNull();
  });

  it('matches endoflife.date cycles and computes CRITICAL EU CRA Art. 14 alert even when EPSS is low', () => {
    const releasesMap = new Map([
      [
        'nodejs',
        [
          { name: '22', isEol: false, isMaintained: true, eolFrom: '2027-04-30', latest: { name: '22.12.0' } },
          { name: '18', isEol: true, isMaintained: false, eolFrom: '2025-04-30', latest: { name: '18.20.8' } },
        ],
      ],
    ]);

    const eol = matchEolCycle('nodejs', '18.19.0', releasesMap);
    expect(eol.isEol).toBe(true);
    expect(eol.latestRelease).toBe('22.12.0');

    const kevMap = new Map([
      [
        'CVE-2024-0001',
        {
          cveId: 'CVE-2024-0001',
          vulnerabilityName: 'Critical RCE',
          dueDate: '2026-01-15',
          knownRansomwareCampaignUse: 'Known',
          requiredAction: 'Apply update',
        },
      ],
    ]);
    const lowEpssMap = new Map([['CVE-2024-0001', { cveId: 'CVE-2024-0001', epss: 0.002, percentile: 0.25 }]]);

    const result = computePriorityAndTier({
      comp: {
        name: 'nodejs',
        version: '18.19.0',
        ecosystem: 'npm',
        eolProduct: 'nodejs',
        purl: null,
        explicitCves: ['CVE-2024-0001'],
        billable: true,
      },
      eol,
      osvVulnCount: 1,
      allCves: ['CVE-2024-0001'],
      kevMap,
      epssMap: lowEpssMap,
      vulnDetailsMap: new Map(),
      osvIds: ['CVE-2024-0001'],
    });

    expect(result.riskTier).toBe('CRITICAL');
    expect(result.euCraArticle14Alert).toBe(true);
    expect(result.kevCves).toEqual(['CVE-2024-0001']);
    expect(result.recommendedAction).toContain('EU CRA Art. 14');
  });

  it('chunks FIRST EPSS queries to keep encoded URL parameter <= 1800 chars and triggers KEV schema canary', async () => {
    const requestedUrls: string[] = [];
    const mockEpssFetch: typeof fetch = async (inputUrl) => {
      const url = String(inputUrl);
      requestedUrls.push(url);
      expect(url.split('cve=')[1].length).toBeLessThanOrEqual(1800);
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    };
    const manyLongCves = Array.from({ length: 130 }, (_, i) => `CVE-2026-${String(1000000 + i)}`);
    await fetchFirstEpssScores(manyLongCves, mockEpssFetch);
    expect(requestedUrls.length).toBeGreaterThanOrEqual(2);

    const badFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ vulnerabilities: [] }), { status: 200 });
    await expect(loadCisaKevMap(badFetch)).rejects.toThrow(/Schema canary/);
  });
});
