import { describe, expect, it } from 'vitest';
import {
  inferEmailProvider,
  isPrivateOrReservedIp,
  normalizeDomainInput,
  parseDmarcPolicy,
  parseRdapZeroPii,
} from '../src/intel.js';

describe('domain-dns-ssl-intel-mcp', () => {
  it('normalizes URLs/domains and blocks local/IP targets', () => {
    expect(normalizeDomainInput('https://WWW.Example.com/path')).toBe('www.example.com');
    expect(normalizeDomainInput('apify.com.')).toBe('apify.com');
    expect(() => normalizeDomainInput('localhost')).toThrow();
    expect(() => normalizeDomainInput('127.0.0.1')).toThrow();
    expect(() => normalizeDomainInput('printer.local')).toThrow();
    expect(isPrivateOrReservedIp('169.254.169.254')).toBe(true);
    expect(isPrivateOrReservedIp('93.184.216.34')).toBe(false);
  });

  it('infers email provider from MX and parses DMARC policies', () => {
    expect(inferEmailProvider([{ exchange: 'aspmx.l.google.com', priority: 1 }])).toBe(
      'Google Workspace',
    );
    expect(inferEmailProvider([{ exchange: 'acme-com.mail.protection.outlook.com', priority: 0 }])).toBe(
      'Microsoft 365',
    );
    expect(parseDmarcPolicy('v=DMARC1; p=reject; rua=mailto:dmarc@example.com')).toBe('reject');
    expect(parseDmarcPolicy(null)).toBeNull();
  });

  it('extracts RDAP registrar and dates while stripping registrant PII', () => {
    const parsed = parseRdapZeroPii({
      status: ['client transfer prohibited'],
      events: [
        { eventAction: 'registration', eventDate: '1995-08-14T04:00:00Z' },
        { eventAction: 'expiration', eventDate: '2027-08-13T04:00:00Z' },
      ],
      entities: [
        {
          roles: ['registrar'],
          vcardArray: ['vcard', [['fn', {}, 'text', 'Example Registrar Inc.'], ['email', {}, 'text', 'abuse@registrar.test']]],
        },
        {
          roles: ['registrant'],
          vcardArray: ['vcard', [['fn', {}, 'text', 'Private Person'], ['email', {}, 'text', 'owner@private.test']]],
        },
      ],
    });

    expect(parsed.registrar).toBe('Example Registrar Inc.');
    expect(parsed.registrationDate).toBe('1995-08-14T04:00:00Z');
    expect(JSON.stringify(parsed)).not.toContain('Private Person');
    expect(JSON.stringify(parsed)).not.toContain('owner@private.test');
  });
});
