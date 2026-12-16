import * as cheerio from 'cheerio';
import { assertSafePublicUrl, type SsrfValidationOptions } from './ssrf.js';
import type {
  AccessibilityBasicsResult,
  PreflightInput,
  PreflightReport,
  RobotsAndSitemapsResult,
  SecurityHeadersResult,
  TrackingAndPrivacyResult,
} from './types.js';

const MAX_HTML_BYTES = 3 * 1024 * 1024;
const USER_AGENT = 'web-preflight-mcp/1.0 (+https://apify.com; Pure-HTTP Preflight Inspector)';

const TECH_SIGNATURES: Array<{ name: string; pattern: RegExp }> = [
  { name: 'WordPress', pattern: /wp-content|wp-includes|name="generator"[^>]*WordPress/i },
  { name: 'Elementor', pattern: /elementor-widget|elementor-section|\/wp-content\/plugins\/elementor/i },
  { name: 'Shopify', pattern: /cdn\.shopify\.com|Shopify\.theme|shopify-section/i },
  { name: 'Wix', pattern: /static\.wixstatic\.com|wix-warmup-data|X-Wix-/i },
  { name: 'Webflow', pattern: /assets\.website-files\.com|data-wf-page|Webflow/i },
  { name: 'Next.js', pattern: /_next\/static|__NEXT_DATA__/i },
  { name: 'Nuxt', pattern: /_nuxt\/|__NUXT__/i },
  { name: 'Astro', pattern: /astro-island|name="generator"[^>]*Astro/i },
  { name: 'React', pattern: /data-reactroot|__REACT_DEVTOOLS/i },
  { name: 'Cloudflare', pattern: /cdn-cgi\/|cf-ray/i },
];

const TRACKER_SIGNATURES: Array<{ name: string; pattern: RegExp }> = [
  { name: 'google-analytics', pattern: /google-analytics\.com\/(?:analytics|g\/collect)|googletagmanager\.com\/gtag\/js|gtag\(/i },
  { name: 'google-tag-manager', pattern: /googletagmanager\.com\/gtm\.js/i },
  { name: 'meta-pixel', pattern: /connect\.facebook\.net\/[^"']*fbevents\.js|fbq\(/i },
  { name: 'tiktok-pixel', pattern: /analytics\.tiktok\.com\/i18n\/pixel/i },
  { name: 'linkedin-insight', pattern: /snap\.licdn\.com\/li\.lms-analytics/i },
  { name: 'hotjar', pattern: /static\.hotjar\.com\/c\/hotjar/i },
  { name: 'microsoft-clarity', pattern: /clarity\.ms\/tag\//i },
  { name: 'hubspot', pattern: /js\.hs-scripts\.com|js\.hsforms\.net/i },
  { name: 'intercom', pattern: /widget\.intercom\.io/i },
  { name: 'stripe', pattern: /js\.stripe\.com/i },
  { name: 'paddle', pattern: /cdn\.paddle\.com/i },
  { name: 'polar', pattern: /polar\.sh/i },
  { name: 'lemon-squeezy', pattern: /assets\.lemonsqueezy\.com\/lemon\.js/i },
];

const CONSENT_AND_OVERLAY_SIGNATURES: Array<{ name: string; pattern: RegExp }> = [
  { name: 'CookieYes', pattern: /cdn-cookieyes\.com|cookieyes/i },
  { name: 'Cookiebot', pattern: /consent\.cookiebot\.com|cookiebot/i },
  { name: 'OneTrust', pattern: /cdn\.cookielaw\.org|onetrust/i },
  { name: 'Complianz', pattern: /complianz-gdpr|cmplz-/i },
  { name: 'accessiBe', pattern: /acsbapp\.com|accessibe/i },
  { name: 'UserWay', pattern: /cdn\.userway\.org|userway/i },
  { name: 'NagishLi', pattern: /nagishli/i },
  { name: 'Enable', pattern: /enable\.co\.il/i },
];

export interface AnalyzeOptions extends SsrfValidationOptions {
  fetchImpl?: typeof fetch;
}

async function readBodyLimited(res: Response, maxBytes: number): Promise<string> {
  if (!res.body) {
    return await res.text();
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      const remaining = maxBytes - total;
      if (remaining <= 0) {
        await reader.cancel().catch(() => {});
        break;
      }
      if (value.byteLength > remaining) {
        chunks.push(value.subarray(0, remaining));
        total += remaining;
        await reader.cancel().catch(() => {});
        break;
      }
      chunks.push(value);
      total += value.byteLength;
    }
  }

  return Buffer.concat(chunks).toString('utf8');
}

async function fetchWithSafeRedirects(
  rawUrl: string,
  timeoutMs: number,
  options: AnalyzeOptions,
): Promise<{ response: Response; finalUrl: string; redirectCount: number }> {
  const fetchImpl = options.fetchImpl ?? fetch;
  let currentUrl = (await assertSafePublicUrl(rawUrl, options)).toString();
  let redirectCount = 0;

  for (let hop = 0; hop <= 5; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await fetchImpl(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        return { response, finalUrl: currentUrl, redirectCount };
      }
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = (await assertSafePublicUrl(nextUrl, options)).toString();
      redirectCount++;
      continue;
    }

    return { response, finalUrl: currentUrl, redirectCount };
  }

  throw new Error('Exceeded maximum redirect limit (5)');
}

export function extractSecurityHeaders(headers: Headers): SecurityHeadersResult {
  return {
    strictTransportSecurity: headers.get('strict-transport-security'),
    contentSecurityPolicy: headers.get('content-security-policy'),
    xFrameOptions: headers.get('x-frame-options'),
    xContentTypeOptions: headers.get('x-content-type-options'),
    referrerPolicy: headers.get('referrer-policy'),
    server: headers.get('server'),
  };
}

export function extractJsonLdTypes($: cheerio.CheerioAPI): string[] {
  const types = new Set<string>();
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).text().trim();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as unknown;
      const visit = (node: unknown) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) {
          node.forEach(visit);
          return;
        }
        const rec = node as Record<string, unknown>;
        const t = rec['@type'];
        if (typeof t === 'string') types.add(t);
        if (Array.isArray(t)) {
          t.forEach((v) => {
            if (typeof v === 'string') types.add(v);
          });
        }
        if (Array.isArray(rec['@graph'])) {
          rec['@graph'].forEach(visit);
        }
      };
      visit(parsed);
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  });
  return [...types];
}

export function analyzeTrackingAndPrivacy(
  $: cheerio.CheerioAPI,
  html: string,
): TrackingAndPrivacyResult {
  const detectedTrackers = TRACKER_SIGNATURES.filter((sig) => sig.pattern.test(html)).map(
    (sig) => sig.name,
  );
  const detectedConsentOrOverlayTools = CONSENT_AND_OVERLAY_SIGNATURES.filter((sig) =>
    sig.pattern.test(html),
  ).map((sig) => sig.name);

  let hasPrivacyPolicyLink = false;
  let hasAccessibilityStatementLink = false;

  $('a[href]').each((_, el) => {
    const href = ($(el).attr('href') ?? '').toLowerCase();
    const text = $(el).text().trim().toLowerCase();
    const combined = `${href} ${text}`;

    if (
      /privacy|פרטיות|מדיניות-פרטיות|מדיניות פרטיות/.test(combined)
    ) {
      hasPrivacyPolicyLink = true;
    }
    if (
      /accessibility|נגישות|הצהרת-נגישות|הצהרת נגישות/.test(combined)
    ) {
      hasAccessibilityStatementLink = true;
    }
  });

  let preCheckedConsentCheckboxes = 0;
  $('input[type="checkbox"][checked]').each((_, el) => {
    const attrs = `${$(el).attr('name') ?? ''} ${$(el).attr('id') ?? ''} ${$(el).parent().text()}`.toLowerCase();
    if (/marketing|newsletter|promo|consent|agree|privacy|דיוור|שיווק|אישור|תקנון/.test(attrs)) {
      preCheckedConsentCheckboxes++;
    }
  });

  return {
    detectedTrackers,
    detectedConsentOrOverlayTools,
    hasPrivacyPolicyLink,
    hasAccessibilityStatementLink,
    preCheckedConsentCheckboxes,
    formCount: $('form').length,
  };
}

export function analyzeAccessibilityBasics($: cheerio.CheerioAPI): AccessibilityBasicsResult {
  const htmlLang = ($('html').attr('lang') ?? '').trim();
  const missingHtmlLang = htmlLang.length === 0;
  const h1Count = $('h1').length;

  const headingLevels: number[] = [];
  $('h1, h2, h3, h4, h5, h6').each((_, el) => {
    const tag = el.tagName?.toLowerCase() ?? '';
    const level = Number.parseInt(tag.slice(1), 10);
    if (!Number.isNaN(level)) headingLevels.push(level);
  });

  let headingHierarchySkips = 0;
  for (let i = 1; i < headingLevels.length; i++) {
    if (headingLevels[i] - headingLevels[i - 1] > 1) {
      headingHierarchySkips++;
    }
  }

  let totalImages = 0;
  let imagesMissingAlt = 0;
  $('img').each((_, el) => {
    totalImages++;
    const alt = $(el).attr('alt');
    const role = ($(el).attr('role') ?? '').toLowerCase();
    const ariaHidden = ($(el).attr('aria-hidden') ?? '').toLowerCase();
    if (alt === undefined && role !== 'presentation' && ariaHidden !== 'true') {
      imagesMissingAlt++;
    }
  });

  const labelForIds = new Set<string>();
  $('label[for]').each((_, el) => {
    const target = $(el).attr('for')?.trim();
    if (target) labelForIds.add(target);
  });

  let inputsMissingLabels = 0;
  $('input, select, textarea').each((_, el) => {
    const type = ($(el).attr('type') ?? '').toLowerCase();
    if (['hidden', 'submit', 'button', 'reset', 'image'].includes(type)) return;
    const id = $(el).attr('id')?.trim();
    const ariaLabel = $(el).attr('aria-label')?.trim();
    const ariaLabelledBy = $(el).attr('aria-labelledby')?.trim();
    const wrappedInLabel = $(el).closest('label').length > 0;
    if (!ariaLabel && !ariaLabelledBy && !wrappedInLabel && (!id || !labelForIds.has(id))) {
      inputsMissingLabels++;
    }
  });

  const viewport = ($('meta[name="viewport"]').attr('content') ?? '').toLowerCase();
  const viewportDisablesZoom =
    /user-scalable\s*=\s*(no|0)/.test(viewport) || /maximum-scale\s*=\s*1(\.0+)?\b/.test(viewport);

  let hasSkipLink = false;
  $('a[href^="#"]').slice(0, 5).each((_, el) => {
    const text = $(el).text().toLowerCase();
    const href = ($(el).attr('href') ?? '').toLowerCase();
    if (/skip|main|content|דילוג|תוכן/.test(`${text} ${href}`)) {
      hasSkipLink = true;
    }
  });

  let score = 100;
  if (missingHtmlLang) score -= 15;
  if (h1Count === 0) score -= 15;
  if (h1Count > 1) score -= 5;
  score -= Math.min(headingHierarchySkips * 5, 20);
  score -= Math.min(imagesMissingAlt * 4, 25);
  score -= Math.min(inputsMissingLabels * 5, 20);
  if (viewportDisablesZoom) score -= 15;

  return {
    missingHtmlLang,
    h1Count,
    headingHierarchySkips,
    totalImages,
    imagesMissingAlt,
    inputsMissingLabels,
    viewportDisablesZoom,
    hasSkipLink,
    accessibilityScoreHint: Math.max(0, score),
    disclaimer:
      'Static HTML pre-flight indicator only; not a WCAG/IS-5568 legal compliance certification.',
  };
}

export function extractPricingMentions($: cheerio.CheerioAPI): string[] {
  const mentions = new Set<string>();
  const priceRegex = /(?:USD|EUR|ILS|NIS|\$|€|₪)\s*\d[\d,]*(?:\.\d{1,2})?(?:\s*\/\s*(?:mo|month|yr|year|חודש|שנה))?|\d[\d,]*(?:\.\d{1,2})?\s*(?:₪|USD|EUR|ILS|ש"ח)/gi;

  const candidates = $('[class*="price" i], [id*="price" i], [class*="plan" i], [class*="tier" i], h1, h2, h3, strong, span');
  candidates.each((_, el) => {
    if (mentions.size >= 20) return false;
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (text.length === 0 || text.length > 140) return;
    const matches = text.match(priceRegex);
    if (matches) {
      for (const m of matches) {
        mentions.add(m.trim());
        if (mentions.size >= 20) break;
      }
    }
  });

  return [...mentions];
}

async function checkRobotsAndSitemaps(
  finalUrl: string,
  timeoutMs: number,
  options: AnalyzeOptions,
): Promise<RobotsAndSitemapsResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const origin = new URL(finalUrl).origin;

  const fetchSafeSmall = async (path: string, method: 'GET' | 'HEAD') => {
    const targetUrl = `${origin}${path}`;
    await assertSafePublicUrl(targetUrl, options);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(timeoutMs, 6000));
    try {
      const res = await fetchImpl(targetUrl, {
        method,
        headers: { 'User-Agent': USER_AGENT },
        signal: controller.signal,
      });
      const text = method === 'GET' && res.ok ? await readBodyLimited(res, 128 * 1024) : '';
      return { status: res.status, ok: res.ok, text };
    } catch {
      return { status: null, ok: false, text: '' };
    } finally {
      clearTimeout(timer);
    }
  };

  const [robotsRes, sitemapRes, llmsRes] = await Promise.all([
    fetchSafeSmall('/robots.txt', 'GET'),
    fetchSafeSmall('/sitemap.xml', 'HEAD'),
    fetchSafeSmall('/llms.txt', 'GET'),
  ]);

  const sitemapsDeclared: string[] = [];
  const aiCrawlerDirectives: string[] = [];

  if (robotsRes.ok && robotsRes.text) {
    for (const line of robotsRes.text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (/^sitemap:/i.test(trimmed)) {
        const val = trimmed.replace(/^sitemap:\s*/i, '').trim();
        if (val) sitemapsDeclared.push(val);
      }
      if (/^(user-agent:\s*(gptbot|claudebot|anthropic-ai|oai-searchbot|perplexitybot|ccbot|google-extended))/i.test(trimmed)) {
        aiCrawlerDirectives.push(trimmed);
      }
    }
  }

  return {
    robotsTxtPresent: robotsRes.ok,
    robotsTxtStatus: robotsRes.status,
    sitemapsDeclared: sitemapsDeclared.slice(0, 20),
    aiCrawlerDirectives: aiCrawlerDirectives.slice(0, 20),
    sitemapXmlStatus: sitemapRes.status,
    llmsTxtPresent: llmsRes.ok && llmsRes.text.trim().length > 0,
    llmsTxtBytes: llmsRes.ok ? Buffer.byteLength(llmsRes.text, 'utf8') : null,
  };
}

export async function analyzeUrl(
  rawUrl: string,
  input: Omit<PreflightInput, 'urls'>,
  options: AnalyzeOptions = {},
): Promise<PreflightReport> {
  const timeoutMs = Math.min(Math.max(input.timeoutMs ?? 12_000, 2000), 30_000);
  const start = Date.now();

  try {
    const { response, finalUrl, redirectCount } = await fetchWithSafeRedirects(
      rawUrl,
      timeoutMs,
      options,
    );
    const responseTimeMs = Date.now() - start;
    const html = await readBodyLimited(response, MAX_HTML_BYTES);
    const $ = cheerio.load(html);

    const openGraph: Record<string, string> = {};
    $('meta[property^="og:"]').each((_, el) => {
      const prop = $(el).attr('property')?.trim();
      const content = $(el).attr('content')?.trim();
      if (prop && content) openGraph[prop] = content;
    });

    const headersText = [
      response.headers.get('server') ?? '',
      response.headers.get('x-powered-by') ?? '',
      response.headers.get('cf-ray') ? 'cf-ray' : '',
    ].join(' ');
    const combinedTechText = `${html}\n${headersText}`;
    const detectedTech = TECH_SIGNATURES.filter((sig) => sig.pattern.test(combinedTechText)).map(
      (sig) => sig.name,
    );

    const robots =
      input.checkRobotsAndSitemaps !== false
        ? await checkRobotsAndSitemaps(finalUrl, timeoutMs, options)
        : null;

    return {
      inputUrl: rawUrl,
      finalUrl,
      statusCode: response.status,
      responseTimeMs,
      redirectCount,
      title: $('title').first().text().trim() || null,
      metaDescription: $('meta[name="description"]').attr('content')?.trim() || null,
      canonical: $('link[rel="canonical"]').attr('href')?.trim() || null,
      lang: $('html').attr('lang')?.trim() || null,
      dir: $('html').attr('dir')?.trim() || null,
      openGraph,
      detectedTech,
      jsonLdTypes: extractJsonLdTypes($),
      securityHeaders: extractSecurityHeaders(response.headers),
      tracking:
        input.checkTrackingAndPrivacy !== false ? analyzeTrackingAndPrivacy($, html) : null,
      accessibility:
        input.checkAccessibilityBasics !== false ? analyzeAccessibilityBasics($) : null,
      robots,
      pricingMentions: input.extractPricingSignals !== false ? extractPricingMentions($) : [],
      error: null,
    };
  } catch (err) {
    return {
      inputUrl: rawUrl,
      finalUrl: rawUrl,
      statusCode: 0,
      responseTimeMs: Date.now() - start,
      redirectCount: 0,
      title: null,
      metaDescription: null,
      canonical: null,
      lang: null,
      dir: null,
      openGraph: {},
      detectedTech: [],
      jsonLdTypes: [],
      securityHeaders: {
        strictTransportSecurity: null,
        contentSecurityPolicy: null,
        xFrameOptions: null,
        xContentTypeOptions: null,
        referrerPolicy: null,
        server: null,
      },
      tracking: null,
      accessibility: null,
      robots: null,
      pricingMentions: [],
      error: (err as Error).message,
    };
  }
}
