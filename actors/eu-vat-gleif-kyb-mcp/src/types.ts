export interface KybInput {
  vatNumbers?: string[];
  leiCodes?: string[];
  companyNames?: string[];
  maxLeiPerName?: number;
}

export interface NormalizedKybRecord {
  checkType: 'eu-vat' | 'gleif-lei';
  query: string;
  isValid: boolean;
  legalName: string | null;
  countryCode: string | null;
  registrationId: string | null;
  status: string | null;
  jurisdiction: string | null;
  address: string | null;
  checkedAt: string;
  error: string | null;
}
