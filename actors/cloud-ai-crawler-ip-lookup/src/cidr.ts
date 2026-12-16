import type { BotVerificationStatus, CidrEntry, IpCategory, IpClassificationResult, IpMatchInfo } from './types.js';

export interface ParsedIp {
  version: 4 | 6;
  value: bigint;
  normalized: string;
}

export function parseIpv4ToBigInt(ip: string): bigint | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let val = 0n;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    if (part.length > 1 && part.startsWith('0')) return null;
    val = (val << 8n) | BigInt(n);
  }
  return val;
}

export function parseIpv6ToBigInt(raw: string): bigint | null {
  let ip = raw.trim().toLowerCase();
  const zoneIdx = ip.indexOf('%');
  if (zoneIdx !== -1) ip = ip.slice(0, zoneIdx);

  // Handle embedded IPv4 suffix like ::ffff:104.16.0.1
  const lastColon = ip.lastIndexOf(':');
  if (lastColon !== -1 && ip.slice(lastColon + 1).includes('.')) {
    const v4Part = ip.slice(lastColon + 1);
    const v4Val = parseIpv4ToBigInt(v4Part);
    if (v4Val === null) return null;
    const hi = ((v4Val >> 16n) & 0xffffn).toString(16);
    const lo = (v4Val & 0xffffn).toString(16);
    ip = `${ip.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const dblParts = ip.split('::');
  if (dblParts.length > 2) return null;

  let groups: string[] = [];
  if (dblParts.length === 2) {
    const left = dblParts[0] ? dblParts[0].split(':') : [];
    const right = dblParts[1] ? dblParts[1].split(':') : [];
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    groups = [...left, ...Array<string>(missing).fill('0'), ...right];
  } else {
    groups = ip.split(':');
  }

  if (groups.length !== 8) return null;
  let val = 0n;
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    val = (val << 16n) | BigInt(Number.parseInt(g, 16));
  }
  return val;
}

export function parseIp(rawInput: string): ParsedIp | null {
  let s = rawInput.trim();
  if (!s) return null;

  // Strip [ipv6]:port or ipv4:port
  if (s.startsWith('[')) {
    const closeIdx = s.indexOf(']');
    if (closeIdx === -1) return null;
    s = s.slice(1, closeIdx);
  } else if (s.includes('.') && s.includes(':') && !s.includes('::')) {
    const colonIdx = s.lastIndexOf(':');
    s = s.slice(0, colonIdx);
  }

  const v4 = parseIpv4ToBigInt(s);
  if (v4 !== null) {
    return { version: 4, value: v4, normalized: s };
  }

  if (s.includes(':')) {
    const v6 = parseIpv6ToBigInt(s);
    if (v6 !== null) {
      // Unmap IPv4-mapped ::ffff:0:0/96 cleanly if needed, while preserving IPv6 value too
      return { version: 6, value: v6, normalized: s.toLowerCase() };
    }
  }

  return null;
}

interface TrieNode {
  b0: TrieNode | null;
  b1: TrieNode | null;
  entries: CidrEntry[] | null;
}

function makeNode(): TrieNode {
  return { b0: null, b1: null, entries: null };
}

export class CidrRadixIndex {
  private v4Root: TrieNode = makeNode();
  private v6Root: TrieNode = makeNode();
  public totalCidrs = 0;

  insert(entry: CidrEntry): boolean {
    const slashIdx = entry.cidr.indexOf('/');
    const ipPart = slashIdx === -1 ? entry.cidr.trim() : entry.cidr.slice(0, slashIdx).trim();
    const parsed = parseIp(ipPart);
    if (!parsed) return false;

    const maxBits = parsed.version === 4 ? 32 : 128;
    const prefixLen =
      slashIdx === -1 ? maxBits : Number.parseInt(entry.cidr.slice(slashIdx + 1).trim(), 10);
    if (!Number.isInteger(prefixLen) || prefixLen < 0 || prefixLen > maxBits) {
      return false;
    }

    let node = parsed.version === 4 ? this.v4Root : this.v6Root;
    for (let i = 0; i < prefixLen; i++) {
      const bit = Number((parsed.value >> BigInt(maxBits - 1 - i)) & 1n);
      if (bit === 0) {
        if (!node.b0) node.b0 = makeNode();
        node = node.b0;
      } else {
        if (!node.b1) node.b1 = makeNode();
        node = node.b1;
      }
    }

    if (!node.entries) node.entries = [];
    node.entries.push(entry);
    this.totalCidrs++;
    return true;
  }

  lookupParsed(parsed: ParsedIp): CidrEntry[] {
    const matches: CidrEntry[] = [];
    const maxBits = parsed.version === 4 ? 32 : 128;
    let node: TrieNode | null = parsed.version === 4 ? this.v4Root : this.v6Root;

    for (let i = 0; i <= maxBits && node; i++) {
      if (node.entries) {
        for (const e of node.entries) {
          matches.push(e);
        }
      }
      if (i === maxBits) break;
      const bit = Number((parsed.value >> BigInt(maxBits - 1 - i)) & 1n);
      node = bit === 0 ? node.b0 : node.b1;
    }

    // If IPv4-mapped IPv6 ::ffff:a.b.c.d, also check IPv4 radix tree
    if (parsed.version === 6 && (parsed.value >> 32n) === 0xffffn) {
      const v4Val = parsed.value & 0xffffffffn;
      let v4Node: TrieNode | null = this.v4Root;
      for (let i = 0; i <= 32 && v4Node; i++) {
        if (v4Node.entries) {
          for (const e of v4Node.entries) matches.push(e);
        }
        if (i === 32) break;
        const bit = Number((v4Val >> BigInt(31 - i)) & 1n);
        v4Node = bit === 0 ? v4Node.b0 : v4Node.b1;
      }
    }

    return matches;
  }
}

const VERIFIABLE_BOT_RULES: Array<{ token: string; matchTags: string[] }> = [
  { token: 'oai-searchbot', matchTags: ['oai-searchbot'] },
  { token: 'oai-adsbot', matchTags: ['oai-adsbot'] },
  { token: 'chatgpt-user', matchTags: ['chatgpt-user'] },
  { token: 'gptbot', matchTags: ['gptbot'] },
  { token: 'claudebot', matchTags: ['claudebot'] },
  { token: 'claude-user', matchTags: ['claudebot'] },
  { token: 'claude-searchbot', matchTags: ['claudebot'] },
  { token: 'perplexitybot', matchTags: ['perplexitybot'] },
  { token: 'perplexity-user', matchTags: ['perplexity-user'] },
  { token: 'googlebot', matchTags: ['googlebot', 'google-special-crawlers'] },
  { token: 'google-inspectiontool', matchTags: ['googlebot', 'google-special-crawlers'] },
  { token: 'google-extended', matchTags: ['google-special-crawlers', 'googlebot'] },
  { token: 'googleother', matchTags: ['google-special-crawlers', 'googlebot'] },
  { token: 'bingbot', matchTags: ['bingbot'] },
  { token: 'applebot', matchTags: ['applebot'] },
];

const CATEGORY_PRIORITY: Record<IpCategory, number> = {
  ai_crawler: 0,
  search_bot: 1,
  cdn: 2,
  cloud: 3,
  unknown: 4,
};

export function verifyBotClaim(claimedBot: string | undefined, matches: CidrEntry[]): BotVerificationStatus {
  if (!claimedBot || claimedBot.trim().length === 0) {
    return 'NOT_CLAIMED';
  }
  const lower = claimedBot.toLowerCase();
  const matchedRules = VERIFIABLE_BOT_RULES.filter((r) => lower.includes(r.token));
  if (matchedRules.length === 0) {
    return 'UNVERIFIABLE';
  }

  const requiredTags = new Set(matchedRules.flatMap((r) => r.matchTags));
  const verified = matches.some((m) => m.botTag && requiredTags.has(m.botTag));
  return verified ? 'VERIFIED' : 'SPOOFED';
}

export function classifyIp(
  index: CidrRadixIndex,
  rawIp: string,
  claimedBot?: string,
): IpClassificationResult {
  const parsed = parseIp(rawIp);
  if (!parsed) {
    return {
      ip: rawIp,
      ipVersion: null,
      isValidIp: false,
      primaryCategory: 'unknown',
      primaryProvider: null,
      isVerifiedAiCrawler: false,
      isVerifiedSearchBot: false,
      isCloudOrCdn: false,
      claimedBot: claimedBot?.trim() || null,
      botVerificationStatus: claimedBot?.trim() ? 'UNVERIFIABLE' : 'NOT_CLAIMED',
      matches: [],
    };
  }

  const entries = index.lookupParsed(parsed);
  // Deduplicate identical provider+service+cidr hits
  const dedupedMap = new Map<string, CidrEntry>();
  for (const e of entries) {
    const k = `${e.category}|${e.provider}|${e.service ?? ''}|${e.cidr}`;
    if (!dedupedMap.has(k)) dedupedMap.set(k, e);
  }
  const uniqueEntries = [...dedupedMap.values()].sort(
    (a, b) => CATEGORY_PRIORITY[a.category] - CATEGORY_PRIORITY[b.category],
  );

  const primaryCategory: IpCategory = uniqueEntries[0]?.category ?? 'unknown';
  const primaryProvider = uniqueEntries[0]?.provider ?? null;
  const isVerifiedAiCrawler = uniqueEntries.some((e) => e.category === 'ai_crawler');
  const isVerifiedSearchBot = uniqueEntries.some((e) => e.category === 'search_bot');
  const isCloudOrCdn = uniqueEntries.some((e) => e.category === 'cloud' || e.category === 'cdn');
  const botVerificationStatus = verifyBotClaim(claimedBot, uniqueEntries);

  const matches: IpMatchInfo[] = uniqueEntries.map((e) => ({
    cidr: e.cidr,
    category: e.category,
    provider: e.provider,
    service: e.service,
    region: e.region,
  }));

  return {
    ip: parsed.normalized,
    ipVersion: parsed.version,
    isValidIp: true,
    primaryCategory,
    primaryProvider,
    isVerifiedAiCrawler,
    isVerifiedSearchBot,
    isCloudOrCdn,
    claimedBot: claimedBot?.trim() || null,
    botVerificationStatus,
    matches,
  };
}
