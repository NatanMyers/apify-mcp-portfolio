import * as cheerio from 'cheerio';
import { describe, expect, it } from 'vitest';
import {
  analyzeAccessibilityBasics,
  analyzeTrackingAndPrivacy,
  analyzeUrl,
  extractPricingMentions,
} from '../src/analyzer.js';
import { assertSafePublicUrl, isPrivateOrReservedIp } from '../src/ssrf.js';

describe('web-preflight-mcp SSRF protection', () => {
  it('blocks private, loopback, link-local, and metadata IPs', () => {
    expect(isPrivateOrReservedIp('127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('10.0.0.5')).toBe(true);
    expect(isPrivateOrReservedIp('172.16.4.2')).toBe(true);
    expect(isPrivateOrReservedIp('192.168.1.1')).toBe(true);
    expect(isPrivateOrReservedIp('169.254.169.254')).toBe(true);
    expect(isPrivateOrReservedIp('::1')).toBe(true);
    expect(isPrivateOrReservedIp('fc00::1')).toBe(true);
    expect(isPrivateOrReservedIp('fe80::1')).toBe(true);
    expect(isPrivateOrReservedIp('93.184.216.34')).toBe(false);
  });

  it('rejects non-http protocols, localhost, and DNS resolving to private IP', async () => {
    await expect(assertSafePublicUrl('file:///etc/passwd')).rejects.toThrow();
    await expect(assertSafePublicUrl('http://localhost:3000')).rejects.toThrow();
    await expect(
      assertSafePublicUrl('https://internal.example.com', {
        lookupFn: (async () => [{ address: '10.1.2.3', family: 4 }]) as never,
      }),
    ).rejects.toThrow(/private\/reserved IP/);
  });
});

describe('web-preflight-mcp static HTML analyzers', () => {
  const sampleHtml = `
    <!doctype html>
    <html lang="he" dir="rtl">
      <head>
        <title>אתר בדיקה</title>
        <meta name="description" content="תיאור בדיקה" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta property="og:title" content="אתר בדיקה" />
        <script src="https://www.googletagmanager.com/gtag/js?id=G-123"></script>
        <script src="https://connect.facebook.net/en_US/fbevents.js"></script>
        <script src="https://cdn-cookieyes.com/client_data/abc/script.js"></script>
        <script type="application/ld+json">{"@type":"Organization","name":"Demo"}</script>
      </head>
      <body>
        <a href="#main-content">דלג לתוכן</a>
        <h1>כותרת ראשית</h1>
        <h3>כותרת מדלגת על H2</h3>
        <img src="/a.png" alt="לוגו" />
        <img src="/b.png" />
        <form>
          <input type="checkbox" name="marketing_consent" checked />
          <input type="email" id="email" />
        </form>
        <div class="pricing-card">
          <span>₪290 / חודש</span>
          <span>$49/mo</span>
        </div>
        <footer>
          <a href="/privacy-policy">מדיניות פרטיות</a>
          <a href="/accessibility">הצהרת נגישות</a>
        </footer>
      </body>
    </html>
  `;

  it('detects trackers, consent tools, Hebrew policy links, and pre-checked marketing boxes', () => {
    const $ = cheerio.load(sampleHtml);
    const tracking = analyzeTrackingAndPrivacy($, sampleHtml);

    expect(tracking.detectedTrackers).toContain('google-analytics');
    expect(tracking.detectedTrackers).toContain('meta-pixel');
    expect(tracking.detectedConsentOrOverlayTools).toContain('CookieYes');
    expect(tracking.hasPrivacyPolicyLink).toBe(true);
    expect(tracking.hasAccessibilityStatementLink).toBe(true);
    expect(tracking.preCheckedConsentCheckboxes).toBe(1);
    expect(tracking.formCount).toBe(1);
  });

  it('reports static accessibility issues accurately', () => {
    const $ = cheerio.load(sampleHtml);
    const a11y = analyzeAccessibilityBasics($);

    expect(a11y.missingHtmlLang).toBe(false);
    expect(a11y.h1Count).toBe(1);
    expect(a11y.headingHierarchySkips).toBe(1);
    expect(a11y.totalImages).toBe(2);
    expect(a11y.imagesMissingAlt).toBe(1);
    expect(a11y.inputsMissingLabels).toBe(2);
    expect(a11y.viewportDisablesZoom).toBe(false);
    expect(a11y.hasSkipLink).toBe(true);
  });

  it('extracts pricing mentions cleanly', () => {
    const $ = cheerio.load(sampleHtml);
    const prices = extractPricingMentions($);
    expect(prices.some((p) => p.includes('290'))).toBe(true);
    expect(prices.some((p) => p.includes('$49'))).toBe(true);
  });

  it('analyzes full HTTP response end-to-end with mocked public fetch', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith('/robots.txt')) {
        return new Response('User-agent: GPTBot\nDisallow: /\nSitemap: https://demo.test/sitemap.xml\n', {
          status: 200,
        });
      }
      if (url.endsWith('/sitemap.xml')) {
        return new Response('', { status: 200 });
      }
      if (url.endsWith('/llms.txt')) {
        return new Response('# Demo\n', { status: 200 });
      }
      return new Response(sampleHtml, {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'strict-transport-security': 'max-age=31536000',
          server: 'cloudflare',
        },
      });
    };

    const report = await analyzeUrl(
      'https://demo.test',
      {
        checkRobotsAndSitemaps: true,
        checkAccessibilityBasics: true,
        checkTrackingAndPrivacy: true,
        extractPricingSignals: true,
      },
      { fetchImpl: mockFetch, skipDnsLookup: true },
    );

    expect(report.error).toBeNull();
    expect(report.statusCode).toBe(200);
    expect(report.lang).toBe('he');
    expect(report.dir).toBe('rtl');
    expect(report.jsonLdTypes).toEqual(['Organization']);
    expect(report.robots?.robotsTxtPresent).toBe(true);
    expect(report.robots?.llmsTxtPresent).toBe(true);
    expect(report.robots?.aiCrawlerDirectives).toContain('User-agent: GPTBot');
  });
});
