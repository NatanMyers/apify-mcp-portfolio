export type RiskTier = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'OK';

export interface ComponentInput {
  name: string;
  version?: string;
  ecosystem?: string;
  product?: string;
  purl?: string;
  cveIds?: string[];
}

export interface SbomAuditorInput {
  sbom?: unknown;
  sbomUrl?: string;
  components?: ComponentInput[];
  maxVulnLookupsPerComponent?: number;
}

export interface ParsedComponent {
  name: string;
  version: string | null;
  ecosystem: string | null;
  eolProduct: string | null;
  purl: string | null;
  explicitCves: string[];
  billable: boolean;
}

export interface KevHit {
  cveId: string;
  vulnerabilityName: string;
  dueDate: string;
  knownRansomwareCampaignUse: string;
  requiredAction: string;
}

export interface EpssScore {
  cveId: string;
  epss: number;
  percentile: number;
}

export interface EolStatus {
  matchedProduct: string | null;
  matchedCycle: string | null;
  isEol: boolean | null;
  eolDate: string | null;
  isLts: boolean | null;
  latestRelease: string | null;
}

export interface VulnerabilityFinding {
  osvId: string;
  cveIds: string[];
  summary: string | null;
  isKev: boolean;
  epss: number | null;
  epssPercentile: number | null;
}

export interface ComponentAuditResult {
  name: string;
  version: string | null;
  ecosystem: string | null;
  eolProduct: string | null;
  purl: string | null;
  billable: boolean;
  riskTier: RiskTier;
  priorityScore: number;
  isEol: boolean | null;
  eolDate: string | null;
  latestRelease: string | null;
  osvVulnCount: number;
  cveIds: string[];
  kevCves: string[];
  euCraArticle14Alert: boolean;
  kevHits: KevHit[];
  maxEpss: number | null;
  maxEpssPercentile: number | null;
  recommendedAction: string;
  vulnerabilities: VulnerabilityFinding[];
}
