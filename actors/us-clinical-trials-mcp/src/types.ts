export type TrialsMode = 'clinical-trials' | 'fda-recalls';

export interface ClinicalTrialsInput {
  mode?: TrialsMode;
  condition?: string;
  intervention?: string;
  sponsor?: string;
  statuses?: string[];
  phases?: string[];
  recallQuery?: string;
  maxResults?: number;
}

export interface NormalizedBioRecord {
  recordType: TrialsMode;
  recordId: string;
  title: string;
  status: string | null;
  sponsorOrFirm: string | null;
  phases: string[];
  conditions: string[];
  interventions: string[];
  countries: string[];
  enrollmentCount: number | null;
  startDate: string | null;
  completionOrReportDate: string | null;
  reasonOrSummary: string | null;
  sourceUrl: string | null;
}
