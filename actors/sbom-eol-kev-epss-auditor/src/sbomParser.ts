import type { ComponentInput, ParsedComponent } from './types.js';

const PURL_ECOSYSTEM_MAP: Record<string, string> = {
  npm: 'npm',
  pypi: 'PyPI',
  maven: 'Maven',
  golang: 'Go',
  go: 'Go',
  cargo: 'crates.io',
  nuget: 'NuGet',
  composer: 'Packagist',
  gem: 'RubyGems',
  rubygems: 'RubyGems',
  apk: 'Alpine',
  deb: 'Debian',
  rpm: 'Red Hat',
};

const EOL_PRODUCT_ALIASES: Record<string, string> = {
  node: 'nodejs',
  nodejs: 'nodejs',
  'node.js': 'nodejs',
  postgres: 'postgresql',
  postgresql: 'postgresql',
  python: 'python',
  cpython: 'python',
  redis: 'redis',
  nginx: 'nginx',
  openssl: 'openssl',
  react: 'react',
  next: 'nextjs',
  nextjs: 'nextjs',
  go: 'go',
  golang: 'go',
  ruby: 'ruby',
  php: 'php',
  openjdk: 'eclipse-temurin',
  java: 'eclipse-temurin',
  ubuntu: 'ubuntu',
  debian: 'debian',
  alpine: 'alpine',
  kubernetes: 'kubernetes',
  django: 'django',
  rails: 'rails',
  'spring-boot': 'spring-boot',
  angular: 'angular',
  vue: 'vue',
  mysql: 'mysql',
  mariadb: 'mariadb',
  mongodb: 'mongodb',
  dotnet: 'dotnet',
};

export function parsePurl(purl: string): { ecosystem: string | null; name: string; version: string | null } | null {
  const m = purl.trim().match(/^pkg:([^/]+)\/([^@#?]+)(?:@([^?#]+))?/i);
  if (!m) return null;
  const rawType = m[1].toLowerCase();
  const rawName = decodeURIComponent(m[2]);
  const name = rawType === 'maven' && rawName.includes('/') ? rawName.replace('/', ':') : rawName;
  const version = m[3] ? decodeURIComponent(m[3]) : null;
  return {
    ecosystem: PURL_ECOSYSTEM_MAP[rawType] ?? null,
    name,
    version,
  };
}

export function resolveEolProductSlug(name: string, explicitProduct?: string): string | null {
  if (explicitProduct && explicitProduct.trim()) {
    const clean = explicitProduct.trim().toLowerCase();
    return EOL_PRODUCT_ALIASES[clean] ?? clean;
  }
  const lower = name.trim().toLowerCase();
  const bare = lower.includes('/') ? lower.split('/').pop()! : lower;
  return EOL_PRODUCT_ALIASES[lower] ?? EOL_PRODUCT_ALIASES[bare] ?? null;
}

export function parseInputComponents(params: {
  sbom?: unknown;
  components?: ComponentInput[];
}): ParsedComponent[] {
  const out: ParsedComponent[] = [];
  const seen = new Set<string>();

  const pushComp = (c: {
    name?: unknown;
    version?: unknown;
    ecosystem?: unknown;
    product?: unknown;
    purl?: unknown;
    cveIds?: unknown;
  }): void => {
    const purlStr = typeof c.purl === 'string' && c.purl.trim() ? c.purl.trim() : null;
    const purlParsed = purlStr ? parsePurl(purlStr) : null;

    const rawName = typeof c.name === 'string' && c.name.trim() ? c.name.trim() : purlParsed?.name ?? '';
    const version =
      typeof c.version === 'string' && c.version.trim()
        ? c.version.trim().replace(/^v/i, '')
        : purlParsed?.version?.replace(/^v/i, '') ?? null;
    const ecosystem =
      typeof c.ecosystem === 'string' && c.ecosystem.trim()
        ? c.ecosystem.trim()
        : purlParsed?.ecosystem ?? null;
    const eolProduct = rawName
      ? resolveEolProductSlug(rawName, typeof c.product === 'string' ? c.product : undefined)
      : null;

    if (!rawName) {
      out.push({
        name: '(invalid-empty-component)',
        version: null,
        ecosystem: null,
        eolProduct: null,
        purl: purlStr,
        explicitCves: [],
        billable: false,
      });
      return;
    }

    const key = `${ecosystem ?? ''}|${rawName}|${version ?? ''}|${eolProduct ?? ''}`;
    if (seen.has(key)) return;
    seen.add(key);

    const explicitCves = Array.isArray(c.cveIds)
      ? c.cveIds.map((x) => String(x).trim().toUpperCase()).filter((x) => /^CVE-\d{4}-\d+$/.test(x))
      : [];

    out.push({
      name: rawName,
      version,
      ecosystem,
      eolProduct,
      purl: purlStr,
      explicitCves,
      billable: true,
    });
  };

  let sbomObj: unknown = params.sbom;
  if (typeof sbomObj === 'string' && sbomObj.trim()) {
    try {
      sbomObj = JSON.parse(sbomObj);
    } catch {
      sbomObj = null;
    }
  }

  if (sbomObj && typeof sbomObj === 'object' && !Array.isArray(sbomObj)) {
    const rec = sbomObj as Record<string, unknown>;
    // CycloneDX
    if (Array.isArray(rec.components)) {
      for (const comp of rec.components) {
        if (comp && typeof comp === 'object') {
          const c = comp as Record<string, unknown>;
          pushComp({
            name: c.name,
            version: c.version,
            purl: c.purl,
            product: c.name,
          });
        }
      }
    }
    // SPDX
    if (Array.isArray(rec.packages)) {
      for (const pkg of rec.packages) {
        if (pkg && typeof pkg === 'object') {
          const p = pkg as Record<string, unknown>;
          const extRefs = Array.isArray(p.externalRefs) ? p.externalRefs : [];
          const purlRef = extRefs.find(
            (r) => r && typeof r === 'object' && (r as Record<string, unknown>).referenceType === 'purl',
          ) as Record<string, unknown> | undefined;
          pushComp({
            name: p.name,
            version: p.versionInfo,
            purl: purlRef?.referenceLocator,
            product: p.name,
          });
        }
      }
    }
  }

  if (Array.isArray(params.components)) {
    for (const comp of params.components) {
      if (comp && typeof comp === 'object') {
        pushComp(comp as unknown as Record<string, unknown>);
      }
    }
  }

  return out;
}
