import { describe, expect, it } from 'vitest';
import {
  fetchJobsForBoardSpec,
  filterAtsJobs,
  normalizeAshbyJobs,
  normalizeGreenhouseJobs,
  normalizeLeverJobs,
  parseBoardSpec,
  stripHtmlToSnippet,
} from '../src/ats.js';

describe('public-ats-jobs-mcp', () => {
  it('parses explicit ats:slug and bare slug specs', () => {
    expect(parseBoardSpec('greenhouse:stripe')).toEqual({ provider: 'greenhouse', slug: 'stripe' });
    expect(parseBoardSpec('LEVER:palantir')).toEqual({ provider: 'lever', slug: 'palantir' });
    expect(parseBoardSpec('ashby:linear')).toEqual({ provider: 'ashby', slug: 'linear' });
    expect(parseBoardSpec('openai')).toEqual({ provider: 'auto', slug: 'openai' });
    expect(parseBoardSpec('unknown:foo')).toBeNull();
  });

  it('strips HTML and encoded HTML entities into clean snippets', () => {
    const encoded = '&lt;div&gt;&lt;p&gt;Build &lt;strong&gt;AI&lt;/strong&gt; systems.&lt;/p&gt;&lt;/div&gt;';
    expect(stripHtmlToSnippet(encoded)).toBe('Build AI systems.');
  });

  it('normalizes Greenhouse, Lever, and Ashby payloads uniformly', () => {
    const gh = normalizeGreenhouseJobs(
      'stripe',
      {
        jobs: [
          {
            id: 123,
            title: 'Staff Engineer',
            absolute_url: 'https://stripe.com/jobs/123',
            first_published: '2026-11-01T00:00:00Z',
            updated_at: '2026-12-01T00:00:00Z',
            location: { name: 'Remote - US' },
            departments: [{ name: 'Engineering' }],
            content: '<p>TypeScript &amp; Node.js</p>',
          },
        ],
      },
      true,
    );
    expect(gh[0].ats).toBe('greenhouse');
    expect(gh[0].isRemote).toBe(true);
    expect(gh[0].department).toBe('Engineering');
    expect(gh[0].descriptionSnippet).toContain('TypeScript & Node.js');

    const lv = normalizeLeverJobs(
      'palantir',
      [
        {
          id: 'abc',
          text: 'Forward Deployed Engineer',
          applyUrl: 'https://jobs.lever.co/palantir/abc/apply',
          createdAt: 1700000000000,
          workplaceType: 'hybrid',
          categories: { location: 'Tel Aviv', team: 'Deployments', commitment: 'Full-time' },
          descriptionPlain: 'Work with enterprise data pipelines.',
        },
      ],
      true,
    );
    expect(lv[0].ats).toBe('lever');
    expect(lv[0].location).toBe('Tel Aviv');
    expect(lv[0].isRemote).toBe(false);
    expect(lv[0].employmentType).toBe('Full-time');

    const ab = normalizeAshbyJobs(
      'linear',
      {
        jobs: [
          {
            id: 'xyz',
            title: 'Product Engineer',
            department: 'Product',
            team: 'Core',
            employmentType: 'FullTime',
            location: 'Europe',
            isRemote: true,
            publishedAt: '2026-10-01T00:00:00Z',
            applyUrl: 'https://jobs.ashbyhq.com/linear/xyz/application',
          },
        ],
      },
      false,
    );
    expect(ab[0].ats).toBe('ashby');
    expect(ab[0].isRemote).toBe(true);
    expect(ab[0].descriptionSnippet).toBeUndefined();
  });

  it('filters jobs by keywords, location, and remoteOnly', () => {
    const jobs = [
      {
        ats: 'ashby' as const,
        companySlug: 'linear',
        jobId: '1',
        title: 'Backend TypeScript Engineer',
        department: 'Engineering',
        team: null,
        location: 'Europe',
        isRemote: true,
        employmentType: 'FullTime',
        publishedAt: null,
        updatedAt: null,
        applyUrl: 'https://example.com/1',
      },
      {
        ats: 'lever' as const,
        companySlug: 'palantir',
        jobId: '2',
        title: 'Account Executive',
        department: 'Sales',
        team: null,
        location: 'Tel Aviv',
        isRemote: false,
        employmentType: 'Full-time',
        publishedAt: null,
        updatedAt: null,
        applyUrl: 'https://example.com/2',
      },
    ];

    expect(
      filterAtsJobs(jobs, { boards: [], keywords: ['typescript'], remoteOnly: true }),
    ).toHaveLength(1);
    expect(
      filterAtsJobs(jobs, { boards: [], locationFilter: 'tel aviv' }),
    ).toHaveLength(1);
  });

  it('auto-probes bare slugs across ATS providers', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('api.ashbyhq.com')) {
        return new Response(
          JSON.stringify({
            jobs: [
              {
                id: 'a1',
                title: 'AI Systems Engineer',
                location: 'Remote',
                isRemote: true,
                applyUrl: 'https://jobs.ashbyhq.com/acme/a1/application',
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response('Not Found', { status: 404 });
    };

    const jobs = await fetchJobsForBoardSpec('acme', { boards: ['acme'] }, mockFetch);
    expect(jobs).toHaveLength(1);
    expect(jobs[0].ats).toBe('ashby');
    expect(jobs[0].title).toBe('AI Systems Engineer');
  });
});
