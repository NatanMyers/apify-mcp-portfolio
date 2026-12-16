export type AtsProvider = 'greenhouse' | 'lever' | 'ashby';

export interface AtsJobsInput {
  boards: string[];
  keywords?: string[];
  locationFilter?: string;
  remoteOnly?: boolean;
  includeDescription?: boolean;
  maxJobsPerBoard?: number;
  maxTotalJobs?: number;
}

export interface NormalizedAtsJob {
  ats: AtsProvider;
  companySlug: string;
  jobId: string;
  title: string;
  department: string | null;
  team: string | null;
  location: string | null;
  isRemote: boolean;
  employmentType: string | null;
  publishedAt: string | null;
  updatedAt: string | null;
  applyUrl: string;
  descriptionSnippet?: string | null;
}

export interface BoardSpec {
  provider: AtsProvider | 'auto';
  slug: string;
}
