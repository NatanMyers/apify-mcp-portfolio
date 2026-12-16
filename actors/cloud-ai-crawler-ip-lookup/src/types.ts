export type IpCategory = 'ai_crawler' | 'search_bot' | 'cdn' | 'cloud' | 'unknown';

export type BotVerificationStatus = 'VERIFIED' | 'SPOOFED' | 'UNVERIFIABLE' | 'NOT_CLAIMED';

export interface IpCheckInputItem {
  ip: string;
  claimedBot?: string;
}

export interface IpLookupInput {
  ips?: string[];
  checks?: IpCheckInputItem[];
  includeProviders?: string[];
}

export interface CidrEntry {
  cidr: string;
  category: Exclude<IpCategory, 'unknown'>;
  providerKey: string;
  provider: string;
  service: string | null;
  region: string | null;
  botTag?: string | null;
}

export interface IpMatchInfo {
  cidr: string;
  category: Exclude<IpCategory, 'unknown'>;
  provider: string;
  service: string | null;
  region: string | null;
}

export interface IpClassificationResult {
  ip: string;
  ipVersion: 4 | 6 | null;
  isValidIp: boolean;
  primaryCategory: IpCategory;
  primaryProvider: string | null;
  isVerifiedAiCrawler: boolean;
  isVerifiedSearchBot: boolean;
  isCloudOrCdn: boolean;
  claimedBot: string | null;
  botVerificationStatus: BotVerificationStatus;
  matches: IpMatchInfo[];
}
