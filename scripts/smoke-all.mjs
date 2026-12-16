import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '..');

const smokeSpecs = [
  {
    name: 'il-gov-tenders-mcp',
    input: {
      query: '2026',
      tenderTypes: ['central', 'office'],
      maxResults: 5,
    },
    validate(items) {
      if (items.length < 1) {
        throw new Error('Expected at least 1 tender record from live BudgetKey API.');
      }
      for (const item of items) {
        if ('contact' in item || 'contact_email' in item || 'contactEmail' in item) {
          throw new Error('PII field detected in tender output!');
        }
        if (!item.pageTitle && !item.publicationId) {
          throw new Error('Tender record missing pageTitle and publicationId.');
        }
      }
    },
  },
  {
    name: 'web-preflight-mcp',
    input: {
      urls: ['https://example.com'],
      checkRobotsAndSitemaps: true,
      checkAccessibilityBasics: true,
      checkTrackingAndPrivacy: true,
    },
    validate(items) {
      if (items.length !== 1) {
        throw new Error(`Expected 1 audit record, got ${items.length}`);
      }
      const item = items[0];
      if (item.statusCode !== 200) {
        throw new Error(`Expected statusCode 200, got ${item.statusCode}`);
      }
      if (!item.title || !item.accessibility || !item.tracking || !item.robots) {
        throw new Error('Missing expected preflight output sections.');
      }
    },
  },
  {
    name: 'public-ats-jobs-mcp',
    input: {
      boards: ['greenhouse:stripe', 'ashby:linear', 'lever:palantir'],
      maxJobsPerBoard: 3,
      maxTotalJobs: 9,
      includeDescription: false,
    },
    validate(items) {
      if (items.length < 1) {
        throw new Error('Expected at least 1 live ATS job record.');
      }
      const seenAts = new Set(items.map((x) => x.ats));
      for (const expected of ['greenhouse', 'ashby', 'lever']) {
        if (!seenAts.has(expected)) {
          throw new Error(`Missing live jobs from ATS provider: ${expected}`);
        }
      }
    },
  },
  {
    name: 'il-companies-registry-mcp',
    input: {
      companyNumbers: ['510000011'],
      maxResults: 3,
    },
    validate(items) {
      if (items.length < 1 || items[0].companyNumber !== '510000011') {
        throw new Error('Expected live Israeli company record 510000011.');
      }
    },
  },
  {
    name: 'us-sec-filings-mcp',
    input: {
      tickers: ['AAPL'],
      forms: ['10-K', '10-Q'],
      maxFilingsPerTicker: 3,
    },
    validate(items) {
      if (items.length < 1 || !items[0].filingUrl) {
        throw new Error('Expected at least 1 live AAPL SEC filing with filingUrl.');
      }
    },
  },
  {
    name: 'eu-vat-gleif-kyb-mcp',
    input: {
      vatNumbers: ['IE6388047V'],
      companyNames: ['Apple'],
      maxLeiPerName: 1,
    },
    validate(items) {
      const hasVat = items.some((i) => i.checkType === 'eu-vat' && i.isValid === true);
      const hasLei = items.some((i) => i.checkType === 'gleif-lei' && Boolean(i.registrationId));
      if (!hasVat || !hasLei) {
        throw new Error('Expected both valid EU VAT and GLEIF LEI records.');
      }
    },
  },
  {
    name: 'us-clinical-trials-mcp',
    input: {
      mode: 'clinical-trials',
      condition: 'diabetes',
      maxResults: 3,
    },
    validate(items) {
      if (items.length < 1 || !String(items[0].recordId).startsWith('NCT')) {
        throw new Error('Expected at least 1 live NCT clinical trial record.');
      }
    },
  },
  {
    name: 'domain-dns-ssl-intel-mcp',
    input: {
      domains: ['example.com'],
      checkDnsAndEmailAuth: true,
      checkTlsCertificate: true,
      checkRdap: true,
    },
    validate(items) {
      if (items.length !== 1 || !items[0].tls || !items[0].rdap) {
        throw new Error('Expected valid DNS/TLS/RDAP domain report for example.com.');
      }
    },
  },
];

for (const spec of smokeSpecs) {
  const actorDir = join(rootDir, 'actors', spec.name);
  const storageDir = mkdtempSync(join(tmpdir(), `apify-smoke-${spec.name}-`));
  const defaultKeyValueDir = join(storageDir, 'key_value_stores', 'default');
  const defaultDatasetDir = join(storageDir, 'datasets', 'default');

  try {
    console.log(`\n=== [smoke] actors/${spec.name} ===`);
    mkdirSync(defaultKeyValueDir, { recursive: true });
    writeFileSync(
      join(defaultKeyValueDir, 'INPUT.json'),
      JSON.stringify(spec.input, null, 2),
      'utf8',
    );

    const res = spawnSync(process.execPath, [join(actorDir, 'dist', 'main.js')], {
      cwd: actorDir,
      stdio: 'inherit',
      env: {
        ...process.env,
        CRAWLEE_STORAGE_DIR: storageDir,
        CRAWLEE_PURGE_ON_START: '0',
      },
    });

    if (res.status !== 0) {
      throw new Error(`Smoke run failed with exit code ${res.status}`);
    }

    const files = readdirSync(defaultDatasetDir)
      .filter((f) => f.endsWith('.json') && f !== '__metadata__.json')
      .sort();
    const items = files.map((f) => JSON.parse(readFileSync(join(defaultDatasetDir, f), 'utf8')));
    spec.validate(items);
    console.log(`Passed [smoke] actors/${spec.name}: ${items.length} dataset record(s) validated.`);
  } finally {
    rmSync(storageDir, { recursive: true, force: true });
  }
}

console.log('\nAll actor live smoke tests passed.');
