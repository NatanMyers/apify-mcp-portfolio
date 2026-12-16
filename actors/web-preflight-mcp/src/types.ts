export interface PreflightInput {
  urls: string[];
  checkRobotsAndSitemaps?: boolean;
  checkAccessibilityBasics?: boolean;
  checkTrackingAndPrivacy?: boolean;
  extractPricingSignals?: boolean;
  timeoutMs?: number;
}

export interface SecurityHeadersResult {
  strictTransportSecurity: string | null;
  contentSecurityPolicy: string | null;
  xFrameOptions: string | null;
  xContentTypeOptions: string | null;
  referrerPolicy: string | null;
  server: string | null;
}

export interface TrackingAndPrivacyResult {
  detectedTrackers: string[];
  detectedConsentOrOverlayTools: string[];
  hasPrivacyPolicyLink: boolean;
  hasAccessibilityStatementLink: boolean;
  preCheckedConsentCheckboxes: number;
  formCount: number;
}

export interface AccessibilityBasicsResult {
  missingHtmlLang: boolean;
  h1Count: number;
  headingHierarchySkips: number;
  totalImages: number;
  imagesMissingAlt: number;
  inputsMissingLabels: number;
  viewportDisablesZoom: boolean;
  hasSkipLink: boolean;
  accessibilityScoreHint: number;
  disclaimer: string;
}

export interface RobotsAndSitemapsResult {
  robotsTxtPresent: boolean;
  robotsTxtStatus: number | null;
  sitemapsDeclared: string[];
  aiCrawlerDirectives: string[];
  sitemapXmlStatus: number | null;
  llmsTxtPresent: boolean;
  llmsTxtBytes: number | null;
}

export interface PreflightReport {
  inputUrl: string;
  finalUrl: string;
  statusCode: number;
  responseTimeMs: number;
  redirectCount: number;
  title: string | null;
  metaDescription: string | null;
  canonical: string | null;
  lang: string | null;
  dir: string | null;
  openGraph: Record<string, string>;
  detectedTech: string[];
  jsonLdTypes: string[];
  securityHeaders: SecurityHeadersResult;
  tracking: TrackingAndPrivacyResult | null;
  accessibility: AccessibilityBasicsResult | null;
  robots: RobotsAndSitemapsResult | null;
  pricingMentions: string[];
  error: string | null;
}
