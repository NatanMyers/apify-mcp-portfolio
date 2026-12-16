import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '..');

function assertZeroPii(items, actorName) {
  const serialized = JSON.stringify(items);
  for (const forbidden of ['"contact":', '"contact_email":', 'MISPAR_TEL', '"EMAIL":', 'OVDIM', 'functionalEmailAddress', 'functionalName']) {
    if (serialized.includes(forbidden)) {
      throw new Error(`Forbidden PII marker ${forbidden} detected in ${actorName} output!`);
    }
  }
}

const smokeSpecs = [
  {
    name: 'israel-gov-tenders-api',
    input: {
      query: '2026',
      tenderTypes: ['office', 'central', 'exemptions'],
      maxResults: 5,
    },
    validate(items, kvDir) {
      if (items.length < 1) {
        throw new Error('Expected at least 1 tender/exemption record from live BudgetKey API.');
      }
      assertZeroPii(items, 'israel-gov-tenders-api');
      if (!items[0].pageTitle && !items[0].publicationId) {
        throw new Error('Tender record missing pageTitle and publicationId.');
      }
      if (!existsSync(join(kvDir, 'RUN_SUMMARY'))) {
        throw new Error('Missing RUN_SUMMARY in default KV store.');
      }
    },
  },
  {
    name: 'israel-companies-kyb-api',
    input: {
      registries: ['companies', 'amutot', 'contractors'],
      entityNumbers: ['510000011', '580000016', '6866'],
      maxResults: 10,
    },
    validate(items, kvDir) {
      const hasCompany = items.some((i) => i.registry === 'companies' && i.entityNumber === '510000011');
      const hasAmuta = items.some((i) => i.registry === 'amutot' && i.entityNumber === '580000016');
      const hasContractor = items.some((i) => i.registry === 'contractors' && i.entityNumber === '6866');
      if (!hasCompany || !hasAmuta || !hasContractor) {
        throw new Error('Expected live records across all 3 Israeli registries (companies, amutot, contractors).');
      }
      assertZeroPii(items, 'israel-companies-kyb-api');
      if (JSON.stringify(items).includes('office@a-rubin.co.il') || JSON.stringify(items).includes('526955965')) {
        throw new Error('Contractor PII leaked!');
      }
      if (!existsSync(join(kvDir, 'RUN_SUMMARY'))) {
        throw new Error('Missing RUN_SUMMARY in default KV store.');
      }
    },
  },
  {
    name: 'eudr-geojson-compliance-validator',
    input: {
      geoJson: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { productionplace: 'Smoke Cocoa Plot', producercountry: 'gh', area: '2.5' },
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [6.6885, -1.6244],
                  [6.6885, -1.621],
                  [6.6915, -1.621],
                  [6.6915, -1.6244],
                ],
              ],
            },
          },
        ],
      },
      autoFix: true,
      cnCodes: ['0901', '4104', '2101 11 00'],
    },
    validate(items, kvDir) {
      const geoItem = items.find((i) => i.recordType === 'geojson-validation');
      const leather = items.find((i) => i.recordType === 'annex1-cn-check' && i.normalizedDigits === '4104');
      const soluble = items.find((i) => i.recordType === 'annex1-cn-check' && i.normalizedDigits === '21011100');
      if (!geoItem || !geoItem.autoFixed || !geoItem.fixedIsValid) {
        throw new Error('Expected EUDR autoFixed GeoJSON to validate cleanly.');
      }
      if (!leather || leather.scopeStatus !== 'REMOVED' || !soluble || soluble.applicableFrom !== '2027-12-30') {
        throw new Error('Expected accurate Reg. 2026/2102 Annex I verdicts.');
      }
      if (!existsSync(join(kvDir, 'RUN_SUMMARY'))) {
        throw new Error('Missing RUN_SUMMARY in default KV store.');
      }
    },
  },
  {
    name: 'cloud-ai-crawler-ip-lookup',
    input: {
      checks: [
        { ip: '3.4.12.4', claimedBot: 'GPTBot/1.0' },
        { ip: '104.16.0.1' },
        { ip: '104.210.140.130', claimedBot: 'OAI-SearchBot' },
      ],
    },
    validate(items, kvDir) {
      if (items.length !== 3) {
        throw new Error(`Expected 3 IP results, got ${items.length}`);
      }
      if (items[0].primaryProvider !== 'Amazon Web Services (AWS)' || items[0].botVerificationStatus !== 'SPOOFED') {
        throw new Error('Expected AWS + SPOOFED GPTBot check.');
      }
      if (items[1].primaryProvider !== 'Cloudflare') {
        throw new Error('Expected Cloudflare attribution for 104.16.0.1.');
      }
      if (!items[2].isVerifiedAiCrawler || items[2].botVerificationStatus !== 'VERIFIED') {
        throw new Error('Expected verified OAI-SearchBot IP.');
      }
      if (!existsSync(join(kvDir, 'RUN_SUMMARY'))) {
        throw new Error('Missing RUN_SUMMARY in default KV store.');
      }
    },
  },
  {
    name: 'eu-ctis-clinical-trials',
    input: {
      query: 'diabetes',
      includeFullDetails: false,
      maxResults: 3,
    },
    validate(items, kvDir) {
      if (items.length < 1 || !String(items[0].ctNumber).includes('-')) {
        throw new Error('Expected live EU CTIS trial record.');
      }
      assertZeroPii(items, 'eu-ctis-clinical-trials');
      if (!existsSync(join(kvDir, 'RUN_SUMMARY'))) {
        throw new Error('Missing RUN_SUMMARY in default KV store.');
      }
    },
  },
  {
    name: 'commerce-edi-x12-edifact-api',
    input: {
      documents: [
        {
          name: 'po-gen.edi',
          mode: 'generate',
          generatePayload: {
            standard: 'X12',
            transactionSet: '850',
            documentNumber: 'PO-777',
            items: [{ quantity: 4, unitPrice: 25, sku: 'SKU-1' }],
          },
        },
        {
          name: 'hipaa-blocked.edi',
          ediText: 'ST*837*0001*005010X222A1~NM1*IL*1*PRIVATE*PATIENT~SE*2*0001~',
        },
      ],
    },
    validate(items, kvDir) {
      if (items.length !== 2 || !items[0].isValid || items[0].status !== 'GENERATED') {
        throw new Error('Expected generated valid X12 850 document.');
      }
      if (items[1].status !== 'REJECTED_HIPAA_PHI_BLOCKED' || items[1].billable !== false) {
        throw new Error('Expected upfront HIPAA PHI rejection without billing.');
      }
      if (!existsSync(join(kvDir, 'RUN_SUMMARY'))) {
        throw new Error('Missing RUN_SUMMARY in default KV store.');
      }
    },
  },
  {
    name: 'sbom-eol-kev-epss-auditor',
    input: {
      components: [
        { name: 'nodejs', product: 'nodejs', version: '18.19.0', ecosystem: 'npm' },
        { name: 'lodash', version: '4.17.20', ecosystem: 'npm' },
      ],
    },
    validate(items, kvDir) {
      if (items.length !== 2) {
        throw new Error(`Expected 2 audited components, got ${items.length}`);
      }
      const nodeItem = items.find((i) => i.name === 'nodejs');
      const lodashItem = items.find((i) => i.name === 'lodash');
      if (!nodeItem || nodeItem.isEol !== true) {
        throw new Error('Expected nodejs 18.19.0 to be flagged isEol=true.');
      }
      if (!lodashItem || lodashItem.osvVulnCount < 1) {
        throw new Error('Expected lodash 4.17.20 to have live OSV findings.');
      }
      if (!existsSync(join(kvDir, 'RUN_SUMMARY'))) {
        throw new Error('Missing RUN_SUMMARY in default KV store.');
      }
    },
  },
];

function runActorSmoke(actorName, inputObj, label) {
  const actorDir = join(rootDir, 'actors', actorName);
  const storageDir = mkdtempSync(join(tmpdir(), `apify-smoke-${actorName}-`));
  const defaultKeyValueDir = join(storageDir, 'key_value_stores', 'default');
  const defaultDatasetDir = join(storageDir, 'datasets', 'default');

  try {
    console.log(`\n=== [smoke:${label}] actors/${actorName} ===`);
    mkdirSync(defaultKeyValueDir, { recursive: true });
    if (inputObj !== null) {
      writeFileSync(join(defaultKeyValueDir, 'INPUT.json'), JSON.stringify(inputObj, null, 2), 'utf8');
    }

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
      throw new Error(`Smoke run (${label}) failed with exit code ${res.status}`);
    }

    const files = readdirSync(defaultDatasetDir)
      .filter((f) => f.endsWith('.json') && f !== '__metadata__.json')
      .sort();
    const items = files.map((f) => JSON.parse(readFileSync(join(defaultDatasetDir, f), 'utf8')));
    return { items, defaultKeyValueDir };
  } finally {
    // caller cleans up or handled via returned dir check below
  }
}

for (const spec of smokeSpecs) {
  const storageDir1 = mkdtempSync(join(tmpdir(), `apify-smoke-param-${spec.name}-`));
  try {
    const kvDir = join(storageDir1, 'key_value_stores', 'default');
    const dsDir = join(storageDir1, 'datasets', 'default');
    console.log(`\n=== [smoke:param] actors/${spec.name} ===`);
    mkdirSync(kvDir, { recursive: true });
    writeFileSync(join(kvDir, 'INPUT.json'), JSON.stringify(spec.input, null, 2), 'utf8');
    const res = spawnSync(process.execPath, [join(rootDir, 'actors', spec.name, 'dist', 'main.js')], {
      cwd: join(rootDir, 'actors', spec.name),
      stdio: 'inherit',
      env: { ...process.env, CRAWLEE_STORAGE_DIR: storageDir1, CRAWLEE_PURGE_ON_START: '0' },
    });
    if (res.status !== 0) throw new Error(`Param smoke failed in ${spec.name} (${res.status})`);
    const files = readdirSync(dsDir).filter((f) => f.endsWith('.json') && f !== '__metadata__.json').sort();
    const items = files.map((f) => JSON.parse(readFileSync(join(dsDir, f), 'utf8')));
    spec.validate(items, kvDir);
    console.log(`Passed [smoke:param] actors/${spec.name}: ${items.length} record(s).`);
  } finally {
    rmSync(storageDir1, { recursive: true, force: true });
  }

  // Zero-argument `{}` smoke run (ensures Apify daily QA & empty MCP calls always pass cleanly)
  const storageDir0 = mkdtempSync(join(tmpdir(), `apify-smoke-zeroarg-${spec.name}-`));
  try {
    const kvDir0 = join(storageDir0, 'key_value_stores', 'default');
    const dsDir0 = join(storageDir0, 'datasets', 'default');
    console.log(`=== [smoke:zero-arg {}] actors/${spec.name} ===`);
    mkdirSync(kvDir0, { recursive: true });
    writeFileSync(join(kvDir0, 'INPUT.json'), '{}', 'utf8');
    const res0 = spawnSync(process.execPath, [join(rootDir, 'actors', spec.name, 'dist', 'main.js')], {
      cwd: join(rootDir, 'actors', spec.name),
      stdio: 'inherit',
      env: { ...process.env, CRAWLEE_STORAGE_DIR: storageDir0, CRAWLEE_PURGE_ON_START: '0' },
    });
    if (res0.status !== 0) throw new Error(`Zero-arg smoke failed in ${spec.name} (${res0.status})`);
    const files0 = readdirSync(dsDir0).filter((f) => f.endsWith('.json') && f !== '__metadata__.json').sort();
    const items0 = files0.map((f) => JSON.parse(readFileSync(join(dsDir0, f), 'utf8')));
    if (items0.length < 1) throw new Error(`Zero-arg {} produced 0 dataset items for ${spec.name}`);
    if (!existsSync(join(kvDir0, 'RUN_SUMMARY'))) throw new Error(`Zero-arg {} missing RUN_SUMMARY for ${spec.name}`);
    assertZeroPii(items0, `${spec.name}:zero-arg`);
    console.log(`Passed [smoke:zero-arg {}] actors/${spec.name}: ${items0.length} record(s).`);
  } finally {
    rmSync(storageDir0, { recursive: true, force: true });
  }
}

console.log('\nAll 7 actor live & zero-arg smoke tests passed.');
