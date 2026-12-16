import { CidrRadixIndex } from './cidr.js';
import type { CidrEntry } from './types.js';

export interface FeedSpec {
  id: string;
  providerKey: string;
  provider: string;
  category: CidrEntry['category'];
  url: string;
  parser: (text: string) => CidrEntry[];
}

function parsePrefixesJson(
  text: string,
  opts: {
    providerKey: string;
    provider: string;
    category: CidrEntry['category'];
    defaultService: string | null;
    botTag?: string | null;
  },
): CidrEntry[] {
  const json = JSON.parse(text) as {
    prefixes?: Array<{
      ip_prefix?: string;
      ipv6_prefix?: string;
      ipv4Prefix?: string;
      ipv6Prefix?: string;
      service?: string;
      region?: string;
      scope?: string;
    }>;
  };
  if (!json || !Array.isArray(json.prefixes)) {
    throw new Error(`Invalid prefixes JSON for ${opts.provider}`);
  }
  const out: CidrEntry[] = [];
  for (const p of json.prefixes) {
    const cidr = p.ipv4Prefix ?? p.ipv6Prefix ?? p.ip_prefix ?? p.ipv6_prefix;
    if (!cidr) continue;
    out.push({
      cidr,
      category: opts.category,
      providerKey: opts.providerKey,
      provider: opts.provider,
      service: p.service ?? opts.defaultService,
      region: p.region ?? p.scope ?? null,
      botTag: opts.botTag ?? null,
    });
  }
  return out;
}

export const OFFICIAL_IP_FEEDS: FeedSpec[] = [
  {
    id: 'aws',
    providerKey: 'aws',
    provider: 'Amazon Web Services (AWS)',
    category: 'cloud',
    url: 'https://ip-ranges.amazonaws.com/ip-ranges.json',
    parser: (text) => {
      const json = JSON.parse(text) as {
        prefixes?: Array<{ ip_prefix?: string; region?: string; service?: string }>;
        ipv6_prefixes?: Array<{ ipv6_prefix?: string; region?: string; service?: string }>;
      };
      if (!Array.isArray(json.prefixes)) throw new Error('Invalid AWS ip-ranges.json');
      const out: CidrEntry[] = [];
      for (const p of json.prefixes) {
        if (p.ip_prefix) {
          out.push({ cidr: p.ip_prefix, category: 'cloud', providerKey: 'aws', provider: 'Amazon Web Services (AWS)', service: p.service ?? null, region: p.region ?? null });
        }
      }
      for (const p of json.ipv6_prefixes ?? []) {
        if (p.ipv6_prefix) {
          out.push({ cidr: p.ipv6_prefix, category: 'cloud', providerKey: 'aws', provider: 'Amazon Web Services (AWS)', service: p.service ?? null, region: p.region ?? null });
        }
      }
      return out;
    },
  },
  {
    id: 'gcp',
    providerKey: 'gcp',
    provider: 'Google Cloud (GCP)',
    category: 'cloud',
    url: 'https://www.gstatic.com/ipranges/cloud.json',
    parser: (text) => parsePrefixesJson(text, { providerKey: 'gcp', provider: 'Google Cloud (GCP)', category: 'cloud', defaultService: 'Google Cloud' }),
  },
  {
    id: 'google-net',
    providerKey: 'google',
    provider: 'Google Services',
    category: 'cloud',
    url: 'https://www.gstatic.com/ipranges/goog.json',
    parser: (text) => parsePrefixesJson(text, { providerKey: 'google', provider: 'Google Services', category: 'cloud', defaultService: 'Google ASN' }),
  },
  {
    id: 'oracle-cloud',
    providerKey: 'oracle',
    provider: 'Oracle Cloud Infrastructure (OCI)',
    category: 'cloud',
    url: 'https://docs.oracle.com/en-us/iaas/tools/public_ip_ranges.json',
    parser: (text) => {
      const json = JSON.parse(text) as { regions?: Array<{ region?: string; cidrs?: Array<{ cidr?: string; tags?: string[] }> }> };
      if (!Array.isArray(json.regions)) throw new Error('Invalid Oracle public_ip_ranges.json');
      const out: CidrEntry[] = [];
      for (const reg of json.regions) {
        for (const c of reg.cidrs ?? []) {
          if (c.cidr) {
            out.push({
              cidr: c.cidr,
              category: 'cloud',
              providerKey: 'oracle',
              provider: 'Oracle Cloud Infrastructure (OCI)',
              service: Array.isArray(c.tags) && c.tags.length ? c.tags.join(',') : 'OCI',
              region: reg.region ?? null,
            });
          }
        }
      }
      return out;
    },
  },
  {
    id: 'digitalocean',
    providerKey: 'digitalocean',
    provider: 'DigitalOcean',
    category: 'cloud',
    url: 'https://www.digitalocean.com/geo/google.csv',
    parser: (text) => {
      const out: CidrEntry[] = [];
      for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const [cidr, country, region] = trimmed.split(',');
        if (cidr && cidr.includes('/')) {
          out.push({ cidr: cidr.trim(), category: 'cloud', providerKey: 'digitalocean', provider: 'DigitalOcean', service: 'Droplet/Cloud', region: region?.trim() || country?.trim() || null });
        }
      }
      if (out.length === 0) throw new Error('DigitalOcean geofeed parsed 0 CIDRs');
      return out;
    },
  },
  {
    id: 'linode',
    providerKey: 'linode',
    provider: 'Akamai / Linode',
    category: 'cloud',
    url: 'https://geoip.linode.com/',
    parser: (text) => {
      const out: CidrEntry[] = [];
      for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const [cidr, country, region] = trimmed.split(',');
        if (cidr && cidr.includes('/')) {
          out.push({ cidr: cidr.trim(), category: 'cloud', providerKey: 'linode', provider: 'Akamai / Linode', service: 'Linode Cloud', region: region?.trim() || country?.trim() || null });
        }
      }
      if (out.length === 0) throw new Error('Linode geofeed parsed 0 CIDRs');
      return out;
    },
  },
  {
    id: 'cloudflare-v4',
    providerKey: 'cloudflare',
    provider: 'Cloudflare',
    category: 'cdn',
    url: 'https://www.cloudflare.com/ips-v4',
    parser: (text) =>
      text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('#') && l.includes('/'))
        .map((cidr) => ({ cidr, category: 'cdn', providerKey: 'cloudflare', provider: 'Cloudflare', service: 'CDN / WAF', region: 'Global' })),
  },
  {
    id: 'cloudflare-v6',
    providerKey: 'cloudflare',
    provider: 'Cloudflare',
    category: 'cdn',
    url: 'https://www.cloudflare.com/ips-v6',
    parser: (text) =>
      text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('#') && l.includes('/'))
        .map((cidr) => ({ cidr, category: 'cdn', providerKey: 'cloudflare', provider: 'Cloudflare', service: 'CDN / WAF', region: 'Global' })),
  },
  {
    id: 'fastly',
    providerKey: 'fastly',
    provider: 'Fastly',
    category: 'cdn',
    url: 'https://api.fastly.com/public-ip-list',
    parser: (text) => {
      const json = JSON.parse(text) as { addresses?: string[]; ipv6_addresses?: string[] };
      if (!Array.isArray(json.addresses)) throw new Error('Invalid Fastly public-ip-list');
      return [...json.addresses, ...(json.ipv6_addresses ?? [])].map((cidr) => ({
        cidr,
        category: 'cdn',
        providerKey: 'fastly',
        provider: 'Fastly',
        service: 'Edge CDN',
        region: 'Global',
      }));
    },
  },
  {
    id: 'openai-gptbot',
    providerKey: 'openai',
    provider: 'OpenAI',
    category: 'ai_crawler',
    url: 'https://openai.com/gptbot.json',
    parser: (text) => parsePrefixesJson(text, { providerKey: 'openai', provider: 'OpenAI', category: 'ai_crawler', defaultService: 'GPTBot', botTag: 'gptbot' }),
  },
  {
    id: 'openai-searchbot',
    providerKey: 'openai',
    provider: 'OpenAI',
    category: 'ai_crawler',
    url: 'https://openai.com/searchbot.json',
    parser: (text) => parsePrefixesJson(text, { providerKey: 'openai', provider: 'OpenAI', category: 'ai_crawler', defaultService: 'OAI-SearchBot', botTag: 'oai-searchbot' }),
  },
  {
    id: 'openai-chatgpt-user',
    providerKey: 'openai',
    provider: 'OpenAI',
    category: 'ai_crawler',
    url: 'https://openai.com/chatgpt-user.json',
    parser: (text) => parsePrefixesJson(text, { providerKey: 'openai', provider: 'OpenAI', category: 'ai_crawler', defaultService: 'ChatGPT-User', botTag: 'chatgpt-user' }),
  },
  {
    id: 'openai-adsbot',
    providerKey: 'openai',
    provider: 'OpenAI',
    category: 'ai_crawler',
    url: 'https://openai.com/adsbot.json',
    parser: (text) => parsePrefixesJson(text, { providerKey: 'openai', provider: 'OpenAI', category: 'ai_crawler', defaultService: 'OAI-AdsBot', botTag: 'oai-adsbot' }),
  },
  {
    id: 'anthropic-claudebot',
    providerKey: 'anthropic',
    provider: 'Anthropic',
    category: 'ai_crawler',
    url: 'https://claude.com/crawling/bots.json',
    parser: (text) => parsePrefixesJson(text, { providerKey: 'anthropic', provider: 'Anthropic', category: 'ai_crawler', defaultService: 'ClaudeBot', botTag: 'claudebot' }),
  },
  {
    id: 'perplexity-bot',
    providerKey: 'perplexity',
    provider: 'Perplexity AI',
    category: 'ai_crawler',
    url: 'https://www.perplexity.ai/perplexitybot.json',
    parser: (text) => parsePrefixesJson(text, { providerKey: 'perplexity', provider: 'Perplexity AI', category: 'ai_crawler', defaultService: 'PerplexityBot', botTag: 'perplexitybot' }),
  },
  {
    id: 'perplexity-user',
    providerKey: 'perplexity',
    provider: 'Perplexity AI',
    category: 'ai_crawler',
    url: 'https://www.perplexity.ai/perplexity-user.json',
    parser: (text) => parsePrefixesJson(text, { providerKey: 'perplexity', provider: 'Perplexity AI', category: 'ai_crawler', defaultService: 'Perplexity-User', botTag: 'perplexity-user' }),
  },
  {
    id: 'googlebot',
    providerKey: 'googlebot',
    provider: 'Google',
    category: 'search_bot',
    url: 'https://developers.google.com/static/search/apis/ipranges/googlebot.json',
    parser: (text) => parsePrefixesJson(text, { providerKey: 'googlebot', provider: 'Google', category: 'search_bot', defaultService: 'Googlebot', botTag: 'googlebot' }),
  },
  {
    id: 'google-special-crawlers',
    providerKey: 'googlebot',
    provider: 'Google',
    category: 'search_bot',
    url: 'https://developers.google.com/static/search/apis/ipranges/special-crawlers.json',
    parser: (text) => parsePrefixesJson(text, { providerKey: 'googlebot', provider: 'Google', category: 'search_bot', defaultService: 'Google Special Crawlers', botTag: 'google-special-crawlers' }),
  },
  {
    id: 'google-user-triggered',
    providerKey: 'googlebot',
    provider: 'Google',
    category: 'ai_crawler',
    url: 'https://developers.google.com/static/search/apis/ipranges/user-triggered-fetchers.json',
    parser: (text) => parsePrefixesJson(text, { providerKey: 'googlebot', provider: 'Google', category: 'ai_crawler', defaultService: 'Google User-Triggered Fetchers', botTag: 'google-user-triggered' }),
  },
  {
    id: 'bingbot',
    providerKey: 'bingbot',
    provider: 'Microsoft Bing',
    category: 'search_bot',
    url: 'https://www.bing.com/toolbox/bingbot.json',
    parser: (text) => parsePrefixesJson(text, { providerKey: 'bingbot', provider: 'Microsoft Bing', category: 'search_bot', defaultService: 'Bingbot', botTag: 'bingbot' }),
  },
  {
    id: 'applebot',
    providerKey: 'applebot',
    provider: 'Apple',
    category: 'search_bot',
    url: 'https://search.developer.apple.com/applebot.json',
    parser: (text) => parsePrefixesJson(text, { providerKey: 'applebot', provider: 'Apple', category: 'search_bot', defaultService: 'Applebot', botTag: 'applebot' }),
  },
];

export interface LoadedFeedsReport {
  index: CidrRadixIndex;
  loadedFeedIds: string[];
  failedFeeds: Array<{ id: string; error: string }>;
  totalCidrs: number;
}

export async function loadCidrIndex(opts?: {
  includeProviders?: string[];
  fetchImpl?: typeof fetch;
}): Promise<LoadedFeedsReport> {
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const filterSet =
    Array.isArray(opts?.includeProviders) && opts.includeProviders.length > 0
      ? new Set(opts.includeProviders.map((s) => s.trim().toLowerCase()).filter(Boolean))
      : null;

  const selectedFeeds = filterSet
    ? OFFICIAL_IP_FEEDS.filter((f) => filterSet.has(f.providerKey) || filterSet.has(f.id))
    : OFFICIAL_IP_FEEDS;

  const index = new CidrRadixIndex();
  const loadedFeedIds: string[] = [];
  const failedFeeds: Array<{ id: string; error: string }> = [];

  await Promise.all(
    selectedFeeds.map(async (feed) => {
      try {
        const res = await fetchImpl(feed.url, {
          headers: {
            Accept: 'application/json, text/plain, text/csv',
            'User-Agent': 'cloud-ai-crawler-ip-lookup/1.0 (Apify Security Actor)',
          },
          signal: AbortSignal.timeout(12_000),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const text = await res.text();
        const entries = feed.parser(text);
        if (entries.length === 0) {
          throw new Error('Parsed 0 CIDRs');
        }
        for (const e of entries) {
          index.insert(e);
        }
        loadedFeedIds.push(feed.id);
      } catch (err) {
        failedFeeds.push({ id: feed.id, error: (err as Error).message });
      }
    }),
  );

  // Schema canary when running full feed suite
  if (!filterSet && (loadedFeedIds.length < 12 || index.totalCidrs < 1000)) {
    throw new Error(
      `Schema canary failed: loaded only ${loadedFeedIds.length} feeds and ${index.totalCidrs} CIDRs (expected >=12 feeds & >=1000 CIDRs).`,
    );
  }

  return {
    index,
    loadedFeedIds: loadedFeedIds.sort(),
    failedFeeds,
    totalCidrs: index.totalCidrs,
  };
}
