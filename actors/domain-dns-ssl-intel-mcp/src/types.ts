export interface DomainIntelInput {
  domains: string[];
  checkDnsAndEmailAuth?: boolean;
  checkTlsCertificate?: boolean;
  checkRdap?: boolean;
  timeoutMs?: number;
}

export interface MxRecordInfo {
  exchange: string;
  priority: number;
}

export interface TlsCertificateInfo {
  valid: boolean;
  issuer: string | null;
  subject: string | null;
  validFrom: string | null;
  validTo: string | null;
  daysUntilExpiry: number | null;
  sanCount: number;
  error: string | null;
}

export interface RdapDomainInfo {
  registrar: string | null;
  statuses: string[];
  registrationDate: string | null;
  expirationDate: string | null;
  lastChangedDate: string | null;
  error: string | null;
}

export interface DomainIntelReport {
  domain: string;
  aRecords: string[];
  aaaaRecords: string[];
  nsRecords: string[];
  mxRecords: MxRecordInfo[];
  emailProvider: string | null;
  spfRecord: string | null;
  hasSpf: boolean;
  dmarcRecord: string | null;
  dmarcPolicy: string | null;
  tls: TlsCertificateInfo | null;
  rdap: RdapDomainInfo | null;
  error: string | null;
}
