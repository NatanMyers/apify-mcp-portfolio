import { describe, expect, it } from 'vitest';
import { CidrRadixIndex, classifyIp, parseIp } from '../src/cidr.js';
import { loadCidrIndex, OFFICIAL_IP_FEEDS } from '../src/feeds.js';

describe('cloud-ai-crawler-ip-lookup', () => {
  it('parses IPv4, IPv6, bracketed IPv6, and IPv4-mapped IPv6 addresses', () => {
    expect(parseIp('104.16.0.1')?.version).toBe(4);
    expect(parseIp('104.16.0.1:443')?.normalized).toBe('104.16.0.1');
    expect(parseIp('2001:4860:4801:10::1')?.version).toBe(6);
    expect(parseIp('[2001:4860:4801:10::1]:8080')?.version).toBe(6);
    expect(parseIp('::ffff:104.16.0.1')?.version).toBe(6);
    expect(parseIp('not-an-ip')).toBeNull();
    expect(parseIp('999.1.1.1')).toBeNull();
  });

  it('classifies overlapping cloud + AI crawler CIDRs and detects spoofed bots', () => {
    const idx = new CidrRadixIndex();
    idx.insert({
      cidr: '104.210.0.0/16',
      category: 'cloud',
      providerKey: 'azure',
      provider: 'Azure',
      service: 'AzureCloud',
      region: 'eastus',
    });
    idx.insert({
      cidr: '104.210.140.128/28',
      category: 'ai_crawler',
      providerKey: 'openai',
      provider: 'OpenAI',
      service: 'OAI-SearchBot',
      region: null,
      botTag: 'oai-searchbot',
    });
    idx.insert({
      cidr: '2001:4860:4801:10::/64',
      category: 'search_bot',
      providerKey: 'googlebot',
      provider: 'Google',
      service: 'Googlebot',
      region: null,
      botTag: 'googlebot',
    });

    const verified = classifyIp(idx, '104.210.140.130', 'Mozilla/5.0 OAI-SearchBot/1.0');
    expect(verified.isValidIp).toBe(true);
    expect(verified.primaryCategory).toBe('ai_crawler');
    expect(verified.primaryProvider).toBe('OpenAI');
    expect(verified.isVerifiedAiCrawler).toBe(true);
    expect(verified.isCloudOrCdn).toBe(true);
    expect(verified.botVerificationStatus).toBe('VERIFIED');
    expect(verified.matches).toHaveLength(2);

    const spoofed = classifyIp(idx, '104.210.140.130', 'Googlebot/2.1');
    expect(spoofed.botVerificationStatus).toBe('SPOOFED');

    const gbotV6 = classifyIp(idx, '2001:4860:4801:10::42', 'Googlebot/2.1');
    expect(gbotV6.isVerifiedSearchBot).toBe(true);
    expect(gbotV6.botVerificationStatus).toBe('VERIFIED');

    const invalid = classifyIp(idx, 'invalid_ip', 'GPTBot');
    expect(invalid.isValidIp).toBe(false);
    expect(invalid.primaryCategory).toBe('unknown');
  });

  it('triggers schema canary if fewer than 12 feeds or 1000 CIDRs load and includes Anthropic + OpenAI AdsBot feeds', async () => {
    const emptyFetch: typeof fetch = async () => new Response('invalid', { status: 500 });
    await expect(loadCidrIndex({ fetchImpl: emptyFetch })).rejects.toThrow(/Schema canary/);
    expect(OFFICIAL_IP_FEEDS.length).toBeGreaterThanOrEqual(21);
    expect(OFFICIAL_IP_FEEDS.some((f) => f.id === 'anthropic-claudebot')).toBe(true);
    expect(OFFICIAL_IP_FEEDS.some((f) => f.id === 'openai-adsbot')).toBe(true);

    const idx = new CidrRadixIndex();
    idx.insert({
      cidr: '216.73.216.0/22',
      category: 'ai_crawler',
      providerKey: 'anthropic',
      provider: 'Anthropic',
      service: 'ClaudeBot',
      region: null,
      botTag: 'claudebot',
    });
    const claudeRes = classifyIp(idx, '216.73.216.10', 'Mozilla/5.0 ClaudeBot/1.0');
    expect(claudeRes.isVerifiedAiCrawler).toBe(true);
    expect(claudeRes.primaryProvider).toBe('Anthropic');
    expect(claudeRes.botVerificationStatus).toBe('VERIFIED');
  });
});
