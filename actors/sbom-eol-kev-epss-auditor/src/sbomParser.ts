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
  '@angular/core': 'angular',
  angular: 'angular',
  next: 'nextjs',
  nextjs: 'nextjs',
  nuxt: 'nuxt',
  svelte: 'svelte',
  vue: 'vue',
  go: 'go',
  golang: 'go',
  ruby: 'ruby',
  php: 'php',
  openjdk: 'eclipse-temurin',
  java: 'eclipse-temurin',
  ubuntu: 'ubuntu',
  debian: 'debian',
  alpine: 'alpine',
  rhel: 'rhel',
  centos: 'centos',
  almalinux: 'almalinux',
  'rocky-linux': 'rocky-linux',
  kubernetes: 'kubernetes',
  django: 'django',
  rails: 'rails',
  'spring-boot': 'spring-boot',
  'spring-framework': 'spring-framework',
  tomcat: 'tomcat',
  apache: 'apache',
  httpd: 'apache',
  laravel: 'laravel',
  symfony: 'symfony',
  bootstrap: 'bootstrap',
  jquery: 'jquery',
  electron: 'electron',
  elixir: 'elixir',
  erlang: 'erlang',
  rust: 'rust',
  'docker-engine': 'docker-engine',
  istio: 'istio',
  envoy: 'envoy',
  haproxy: 'haproxy',
  kafka: 'kafka',
  elasticsearch: 'elasticsearch',
  opensearch: 'opensearch',
  rabbitmq: 'rabbitmq',
  grafana: 'grafana',
  prometheus: 'prometheus',
  jenkins: 'jenkins',
  gitlab: 'gitlab',
  wordpress: 'wordpress',
  drupal: 'drupal',
  magento: 'magento',
  curl: 'curl',
  sqlite: 'sqlite',
  mssql: 'mssql',
  mysql: 'mysql',
  mariadb: 'mariadb',
  mongodb: 'mongodb',
  dotnet: 'dotnet',
  quarkus: 'quarkus',
  keycloak: 'keycloak',
  terraform: 'terraform',
  ansible: 'ansible',
  flask: 'flask',
  express: 'express',
};

export function parsePurl(purl: string): { ecosystem: string | null; name: string; version: string | null } | null {
  const withoutSuffix = purl.trim().replace(/[?#].*$/, '');
  const m = withoutSuffix.match(/^pkg:([^/]+)\/(.+)$/i);
  if (!m) return null;

  const rawType = m[1].toLowerCase();
  const rest = m[2];
  const lastSlash = rest.lastIndexOf('/');
  const atIdx = rest.indexOf('@', lastSlash >= 0 ? lastSlash : 1);

  const rawPath = atIdx > 0 ? rest.slice(0, atIdx) : rest;
  const rawVer = atIdx > 0 ? rest.slice(atIdx + 1) : '';
  const decodedName = decodeURIComponent(rawPath);
  const name = rawType === 'maven' && decodedName.includes('/') ? decodedName.replace('/', ':') : decodedName;
  const version = rawVer ? decodeURIComponent(rawVer) : null;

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
    group?: unknown;
    version?: unknown;
    ecosystem?: unknown;
    product?: unknown;
    purl?: unknown;
    cveIds?: unknown;
  }): void => {
    const purlStr = typeof c.purl === 'string' && c.purl.trim() ? c.purl.trim() : null;
    const purlParsed = purlStr ? parsePurl(purlStr) : null;

    const rawGroup = typeof c.group === 'string' && c.group.trim() ? c.group.trim() : '';
    const baseName = typeof c.name === 'string' && c.name.trim() ? c.name.trim() : '';
    const combinedGroupName =
      rawGroup && baseName && !baseName.includes('/') && !baseName.includes(':')
        ? purlParsed?.ecosystem === 'Maven'
          ? `${rawGroup}:${baseName}`
          : `${rawGroup}/${baseName}`
        : baseName;

    const rawName = purlParsed?.name || combinedGroupName;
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
    // CycloneDX (never pass c.name as explicit product so unknown npm/Maven libs do not hit EOL 404s)
    if (Array.isArray(rec.components)) {
      for (const comp of rec.components) {
        if (comp && typeof comp === 'object') {
          const c = comp as Record<string, unknown>;
          pushComp({
            name: c.name,
            group: c.group,
            version: c.version,
            purl: c.purl,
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
