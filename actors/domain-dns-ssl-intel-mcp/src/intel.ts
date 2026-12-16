import dns from 'node:dns/promises';
import { isIP } from 'node:net';
import tls from 'node:tls';
import type {
  DomainIntelInput,
  DomainIntelReport,
  MxRecordInfo,
  RdapDomainInfo,
  TlsCertificateInfo,
} from './types.js';

const USER_AGENT = 'domain-dns-ssl-intel-mcp/1.0 (Apify Pure-Node Domain Intel MCP)';

const BLOCKED_DOMAINS = new Set(['localhost', 'localhost.localdomain', 'ip6-localhost', 'ip6-loopback']);

export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase().split('%')[0];
  if (clean.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(clean.slice(7));
  }
  const version = isIP(clean);
  if (version === 4) {
    const [a, b, c] = clean.split('.').map((p) => Number.parseInt(p, 10));
    if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 0 && c === 0) return true;
    if (a === 192 && b === 168) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    return false;
  }
  if (version === 6) {
    if (clean === '::' || clean === '::1') return true;
    if (clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('ff')) return true;
    if (/^fe[89ab][0-9a-f]/i.test(clean)) return true;
    return false;
  }
  return true;
}

export function normalizeDomainInput(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) throw new Error('Empty domain input');

  let host = trimmed;
  if (/^[a-z]+:\/\//i.test(trimmed)) {
    host = new URL(trimmed).hostname.toLowerCase();
  } else {
    host = trimmed.split('/')[0].split(':')[0].toLowerCase();
  }

  host = host.replace(/\.+$/, '');
  if (!host || BLOCKED_DOMAINS.has(host) || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error(`Blocked local/private domain: ${host}`);
  }
  if (isIP(host) !== 0) {
    throw new Error(`IP literals are not permitted; provide a public domain name: ${host}`);
  }
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(host)) {
    throw new Error(`Invalid domain format: ${raw}`);
  }
  return host;
}

export function inferEmailProvider(mxRecords: MxRecordInfo[]): string | null {
  const joined = mxRecords.map((m) => m.exchange.toLowerCase()).join(' ');
  if (!joined) return null;
  if (/aspmx\.l\.google\.com|googlemail\.com|smtp\.google\.com/.test(joined)) return 'Google Workspace';
  if (/protection\.outlook\.com|mail\.eo\.outlook\.com/.test(joined)) return 'Microsoft 365';
  if (/protonmail\.ch|proton\.me/.test(joined)) return 'Proton Mail';
  if (/zoho\.com|zoho\.eu/.test(joined)) return 'Zoho Mail';
  if (/mimecast\.com/.test(joined)) return 'Mimecast';
  if (/pphosted\.com|proofpoint/.test(joined)) return 'Proofpoint';
  if (/fastmail\.com|messagingengine\.com/.test(joined)) return 'Fastmail';
  if (/cloudflare\.net/.test(joined)) return 'Cloudflare Email Routing';
  if (/emailsrvr\.com/.test(joined)) return 'Rackspace';
  if (/amazonses\.com/.test(joined)) return 'Amazon SES';
  return 'Custom / Other';
}

export function parseDmarcPolicy(dmarcRecord: string | null): string | null {
  if (!dmarcRecord) return null;
  const match = dmarcRecord.match(/\bp\s*=\s*(none|quarantine|reject)\b/i);
  return match ? match[1].toLowerCase() : null;
}

export function parseRdapZeroPii(payload: Record<string, unknown>): RdapDomainInfo {
  const statuses = Array.isArray(payload.status)
    ? payload.status.filter((s): s is string => typeof s === 'string')
    : [];

  let registrar: string | null = null;
  if (Array.isArray(payload.entities)) {
    for (const ent of payload.entities as Array<{ roles?: unknown[]; vcardArray?: unknown[] }>) {
      if (!Array.isArray(ent?.roles) || !ent.roles.includes('registrar')) continue;
      const vcard = ent.vcardArray;
      if (Array.isArray(vcard) && Array.isArray(vcard[1])) {
        for (const prop of vcard[1] as Array<unknown[]>) {
          if (Array.isArray(prop) && prop[0] === 'fn' && typeof prop[3] === 'string') {
            registrar = prop[3].trim();
            break;
          }
        }
      }
      if (registrar) break;
    }
  }

  let registrationDate: string | null = null;
  let expirationDate: string | null = null;
  let lastChangedDate: string | null = null;

  if (Array.isArray(payload.events)) {
    for (const ev of payload.events as Array<{ eventAction?: string; eventDate?: string }>) {
      if (typeof ev?.eventDate !== 'string') continue;
      if (ev.eventAction === 'registration') registrationDate = ev.eventDate;
      if (ev.eventAction === 'expiration') expirationDate = ev.eventDate;
      if (ev.eventAction === 'last changed') lastChangedDate = ev.eventDate;
    }
  }

  return {
    registrar,
    statuses,
    registrationDate,
    expirationDate,
    lastChangedDate,
    error: null,
  };
}

async function inspectTlsCertificate(domain: string, timeoutMs: number): Promise<TlsCertificateInfo> {
  return await new Promise((resolve) => {
    let settled = false;
    const finish = (info: TlsCertificateInfo) => {
      if (settled) return;
      settled = true;
      resolve(info);
    };

    const socket = tls.connect(
      {
        host: domain,
        port: 443,
        servername: domain,
        rejectUnauthorized: false,
      },
      () => {
        try {
          const cert = socket.getPeerCertificate(false);
          if (!cert || Object.keys(cert).length === 0) {
            socket.destroy();
            finish({
              valid: false,
              issuer: null,
              subject: null,
              validFrom: null,
              validTo: null,
              daysUntilExpiry: null,
              sanCount: 0,
              error: 'No peer certificate presented',
            });
            return;
          }

          const validToMs = cert.valid_to ? Date.parse(cert.valid_to) : Number.NaN;
          const daysUntilExpiry = Number.isFinite(validToMs)
            ? Math.floor((validToMs - Date.now()) / (1000 * 60 * 60 * 24))
            : null;
          const sanList = typeof cert.subjectaltname === 'string'
            ? cert.subjectaltname.split(',').map((s) => s.trim()).filter(Boolean)
            : [];

          const issuerStr = cert.issuer
            ? (cert.issuer.O || cert.issuer.CN || null)
            : null;
          const subjectStr = cert.subject ? (cert.subject.CN || null) : null;

          const valid = socket.authorized && (daysUntilExpiry === null || daysUntilExpiry >= 0);
          socket.destroy();
          finish({
            valid,
            issuer: typeof issuerStr === 'string' ? issuerStr : null,
            subject: typeof subjectStr === 'string' ? subjectStr : null,
            validFrom: cert.valid_from ?? null,
            validTo: cert.valid_to ?? null,
            daysUntilExpiry,
            sanCount: sanList.length,
            error: socket.authorized ? null : (socket.authorizationError ? String(socket.authorizationError) : null),
          });
        } catch (err) {
          socket.destroy();
          finish({
            valid: false,
            issuer: null,
            subject: null,
            validFrom: null,
            validTo: null,
            daysUntilExpiry: null,
            sanCount: 0,
            error: (err as Error).message,
          });
        }
      },
    );

    socket.setTimeout(timeoutMs, () => {
      socket.destroy();
      finish({
        valid: false,
        issuer: null,
        subject: null,
        validFrom: null,
        validTo: null,
        daysUntilExpiry: null,
        sanCount: 0,
        error: 'TLS handshake timeout',
      });
    });

    socket.on('error', (err) => {
      finish({
        valid: false,
        issuer: null,
        subject: null,
        validFrom: null,
        validTo: null,
        daysUntilExpiry: null,
        sanCount: 0,
        error: err.message,
      });
    });
  });
}

async function fetchRdapInfo(
  domain: string,
  timeoutMs: number,
  fetchImpl: typeof fetch,
): Promise<RdapDomainInfo> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
      method: 'GET',
      headers: {
        Accept: 'application/rdap+json, application/json',
        'User-Agent': USER_AGENT,
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        registrar: null,
        statuses: [],
        registrationDate: null,
        expirationDate: null,
        lastChangedDate: null,
        error: `RDAP returned HTTP ${res.status}`,
      };
    }
    const payload = (await res.json()) as Record<string, unknown>;
    return parseRdapZeroPii(payload);
  } catch (err) {
    return {
      registrar: null,
      statuses: [],
      registrationDate: null,
      expirationDate: null,
      lastChangedDate: null,
      error: (err as Error).message,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function inspectDomain(
  rawDomain: string,
  input: Omit<DomainIntelInput, 'domains'>,
  fetchImpl: typeof fetch = fetch,
): Promise<DomainIntelReport> {
  const timeoutMs = Math.min(Math.max(input.timeoutMs ?? 8000, 2000), 20_000);

  let domain: string;
  try {
    domain = normalizeDomainInput(rawDomain);
  } catch (err) {
    return {
      domain: rawDomain,
      aRecords: [],
      aaaaRecords: [],
      nsRecords: [],
      mxRecords: [],
      emailProvider: null,
      spfRecord: null,
      hasSpf: false,
      dmarcRecord: null,
      dmarcPolicy: null,
      tls: null,
      rdap: null,
      error: (err as Error).message,
    };
  }

  const aRecords = await dns.resolve4(domain).catch(() => [] as string[]);
  const aaaaRecords = await dns.resolve6(domain).catch(() => [] as string[]);

  if ([...aRecords, ...aaaaRecords].some(isPrivateOrReservedIp)) {
    return {
      domain,
      aRecords: [],
      aaaaRecords: [],
      nsRecords: [],
      mxRecords: [],
      emailProvider: null,
      spfRecord: null,
      hasSpf: false,
      dmarcRecord: null,
      dmarcPolicy: null,
      tls: null,
      rdap: null,
      error: 'Blocked domain resolving to private or reserved IP address.',
    };
  }

  let nsRecords: string[] = [];
  let mxRecords: MxRecordInfo[] = [];
  let spfRecord: string | null = null;
  let dmarcRecord: string | null = null;

  if (input.checkDnsAndEmailAuth !== false) {
    const [ns, mx, txt, dmarcTxt] = await Promise.all([
      dns.resolveNs(domain).catch(() => [] as string[]),
      dns.resolveMx(domain).catch(() => [] as MxRecordInfo[]),
      dns.resolveTxt(domain).catch(() => [] as string[][]),
      dns.resolveTxt(`_dmarc.${domain}`).catch(() => [] as string[][]),
    ]);
    nsRecords = ns;
    mxRecords = [...mx].sort((a, b) => a.priority - b.priority);
    const flatTxt = txt.map((parts) => parts.join(''));
    spfRecord = flatTxt.find((t) => /^v=spf1\b/i.test(t.trim())) ?? null;
    const flatDmarc = dmarcTxt.map((parts) => parts.join(''));
    dmarcRecord = flatDmarc.find((t) => /^v=DMARC1\b/i.test(t.trim())) ?? null;
  }

  const [tlsInfo, rdapInfo] = await Promise.all([
    input.checkTlsCertificate !== false ? inspectTlsCertificate(domain, timeoutMs) : Promise.resolve(null),
    input.checkRdap !== false ? fetchRdapInfo(domain, timeoutMs, fetchImpl) : Promise.resolve(null),
  ]);

  return {
    domain,
    aRecords,
    aaaaRecords,
    nsRecords,
    mxRecords,
    emailProvider: inferEmailProvider(mxRecords),
    spfRecord,
    hasSpf: spfRecord !== null,
    dmarcRecord,
    dmarcPolicy: parseDmarcPolicy(dmarcRecord),
    tls: tlsInfo,
    rdap: rdapInfo,
    error: null,
  };
}
