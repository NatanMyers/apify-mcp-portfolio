export interface CompaniesRegistryInput {
  query?: string;
  companyNumbers?: Array<string | number>;
  activeOnly?: boolean;
  excludeViolating?: boolean;
  city?: string;
  maxResults?: number;
}

export interface NormalizedIsraeliCompany {
  companyNumber: string;
  nameHe: string;
  nameEn: string | null;
  corporationType: string | null;
  status: string | null;
  isActive: boolean;
  isViolating: boolean;
  isGovernmentCompany: boolean;
  incorporationDate: string | null;
  lastAnnualReportYear: number | null;
  purpose: string | null;
  city: string | null;
  postalCode: string | null;
  country: string | null;
}

export interface CkanDatastoreResponse {
  success?: boolean;
  result?: {
    records?: Array<Record<string, unknown>>;
    total?: number;
  };
}
