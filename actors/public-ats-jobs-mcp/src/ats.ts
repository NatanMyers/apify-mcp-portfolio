import * as cheerio from 'cheerio';
import type { AtsJobsInput, AtsProvider, BoardSpec, NormalizedAtsJob } from './types.js';

const USER_AGENT = 'public-ats-jobs-mcp/1.0 (Pure-HTTP Public ATS MCP Actor)';

export function parseBoardSpec(raw: string): BoardSpec | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;

  const colonIdx = trimmed.indexOf(':');
  if (colonIdx > 0) {
    const prefix = trimmed.slice(0, colonIdx);
    const slug = trimmed.slice(colonIdx + 1).replace(/[^a-z0-9_-]/g, '');
    if (!slug) return null;
    if (prefix === 'greenhouse' || prefix === 'lever' || prefix === 'ashby') {
      return { provider: prefix, slug };
    }
    return null;
  }

  const slug = trimmed.replace(/[^a-z0-9_-]/g, '');
  if (!slug) return null;
  return { provider: 'auto', slug };
}

export function stripHtmlToSnippet(rawHtmlOrText: string | null | undefined, maxLen = 2000): string | null {
  if (!rawHtmlOrText || typeof rawHtmlOrText !== 'string') return null;
  // Greenhouse often double-encodes HTML entities inside `content`
  const $ = cheerio.load(rawHtmlOrText);
  let text = $.text().replace(/\s+/g, ' ').trim();
  if (/<[a-z][\s\S]*>/i.test(text)) {
    text = cheerio.load(text).text().replace(/\s+/g, ' ').trim();
  }
  if (!text) return null;
  return text.length > maxLen ? `${text.slice(0, maxLen - 3)}...` : text;
}

function detectRemote(location: string | null, workplaceType?: string | null, explicit?: boolean): boolean {
  if (explicit === true) return true;
  if (workplaceType && /remote/i.test(workplaceType)) return true;
  if (location && /\bremote\b/i.test(location)) return true;
  return false;
}

export function normalizeGreenhouseJobs(
  slug: string,
  payload: unknown,
  includeDescription: boolean,
): NormalizedAtsJob[] {
  const jobs = (payload as { jobs?: unknown[] })?.jobs;
  if (!Array.isArray(jobs)) return [];

  return jobs.map((raw) => {
    const j = raw as Record<string, unknown>;
    const locObj = j.location as { name?: string } | undefined;
    const location = typeof locObj?.name === 'string' ? locObj.name.trim() : null;
    const depts = Array.isArray(j.departments)
      ? (j.departments as Array<{ name?: string }>).map((d) => d?.name).filter((n): n is string => Boolean(n))
      : [];

    const normalized: NormalizedAtsJob = {
      ats: 'greenhouse',
      companySlug: slug,
      jobId: String(j.id ?? ''),
      title: typeof j.title === 'string' ? j.title.trim() : '',
      department: depts[0] ?? null,
      team: depts.length > 1 ? depts[1] : null,
      location,
      isRemote: detectRemote(location),
      employmentType: null,
      publishedAt: typeof j.first_published === 'string' ? j.first_published : null,
      updatedAt: typeof j.updated_at === 'string' ? j.updated_at : null,
      applyUrl: typeof j.absolute_url === 'string' ? j.absolute_url : '',
    };

    if (includeDescription) {
      normalized.descriptionSnippet = stripHtmlToSnippet(j.content as string | undefined);
    }

    return normalized;
  });
}

export function normalizeLeverJobs(
  slug: string,
  payload: unknown,
  includeDescription: boolean,
): NormalizedAtsJob[] {
  if (!Array.isArray(payload)) return [];

  return payload.map((raw) => {
    const j = raw as Record<string, unknown>;
    const categories = (j.categories ?? {}) as Record<string, unknown>;
    const location = typeof categories.location === 'string' ? categories.location.trim() : null;
    const workplaceType = typeof j.workplaceType === 'string' ? j.workplaceType : null;
    const createdAt =
      typeof j.createdAt === 'number' && Number.isFinite(j.createdAt)
        ? new Date(j.createdAt).toISOString()
        : null;

    const normalized: NormalizedAtsJob = {
      ats: 'lever',
      companySlug: slug,
      jobId: String(j.id ?? ''),
      title: typeof j.text === 'string' ? j.text.trim() : '',
      department: typeof categories.department === 'string' ? categories.department : null,
      team: typeof categories.team === 'string' ? categories.team : null,
      location,
      isRemote: detectRemote(location, workplaceType),
      employmentType: typeof categories.commitment === 'string' ? categories.commitment : null,
      publishedAt: createdAt,
      updatedAt: null,
      applyUrl:
        typeof j.applyUrl === 'string'
          ? j.applyUrl
          : typeof j.hostedUrl === 'string'
            ? j.hostedUrl
            : '',
    };

    if (includeDescription) {
      const desc =
        typeof j.descriptionPlain === 'string' && j.descriptionPlain.trim()
          ? j.descriptionPlain
          : (j.description as string | undefined);
      normalized.descriptionSnippet = stripHtmlToSnippet(desc);
    }

    return normalized;
  });
}

export function normalizeAshbyJobs(
  slug: string,
  payload: unknown,
  includeDescription: boolean,
): NormalizedAtsJob[] {
  const jobs = (payload as { jobs?: unknown[] })?.jobs;
  if (!Array.isArray(jobs)) return [];

  return jobs.map((raw) => {
    const j = raw as Record<string, unknown>;
    const location = typeof j.location === 'string' ? j.location.trim() : null;
    const workplaceType = typeof j.workplaceType === 'string' ? j.workplaceType : null;

    const normalized: NormalizedAtsJob = {
      ats: 'ashby',
      companySlug: slug,
      jobId: String(j.id ?? ''),
      title: typeof j.title === 'string' ? j.title.trim() : '',
      department: typeof j.department === 'string' ? j.department : null,
      team: typeof j.team === 'string' ? j.team : null,
      location,
      isRemote: detectRemote(location, workplaceType, j.isRemote === true),
      employmentType: typeof j.employmentType === 'string' ? j.employmentType : null,
      publishedAt: typeof j.publishedAt === 'string' ? j.publishedAt : null,
      updatedAt: null,
      applyUrl:
        typeof j.applyUrl === 'string'
          ? j.applyUrl
          : typeof j.jobUrl === 'string'
            ? j.jobUrl
            : '',
    };

    if (includeDescription) {
      const desc =
        typeof j.descriptionPlain === 'string' && j.descriptionPlain.trim()
          ? j.descriptionPlain
          : (j.descriptionHtml as string | undefined);
      normalized.descriptionSnippet = stripHtmlToSnippet(desc);
    }

    return normalized;
  });
}

export function filterAtsJobs(jobs: NormalizedAtsJob[], input: AtsJobsInput): NormalizedAtsJob[] {
  const keywords = (input.keywords ?? [])
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);
  const locationFilter = (input.locationFilter ?? '').trim().toLowerCase();
  const remoteOnly = input.remoteOnly === true;

  return jobs.filter((job) => {
    if (remoteOnly && !job.isRemote) {
      return false;
    }

    if (locationFilter) {
      const loc = (job.location ?? '').toLowerCase();
      if (!loc.includes(locationFilter)) {
        return false;
      }
    }

    if (keywords.length > 0) {
      const haystack = [
        job.title,
        job.department ?? '',
        job.team ?? '',
        job.descriptionSnippet ?? '',
      ]
        .join(' ')
        .toLowerCase();

      const hasAny = keywords.some((kw) => haystack.includes(kw));
      if (!hasAny) {
        return false;
      }
    }

    return true;
  });
}

async function fetchProviderBoard(
  provider: AtsProvider,
  slug: string,
  includeDescription: boolean,
  fetchImpl: typeof fetch,
): Promise<NormalizedAtsJob[] | null> {
  let url: string;
  if (provider === 'greenhouse') {
    url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs?content=${includeDescription ? 'true' : 'false'}`;
  } else if (provider === 'lever') {
    url = `https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`;
  } else {
    url = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      return null;
    }
    const payload = (await res.json()) as unknown;

    if (provider === 'greenhouse') {
      return normalizeGreenhouseJobs(slug, payload, includeDescription);
    }
    if (provider === 'lever') {
      return normalizeLeverJobs(slug, payload, includeDescription);
    }
    return normalizeAshbyJobs(slug, payload, includeDescription);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchJobsForBoardSpec(
  rawSpec: string,
  input: AtsJobsInput,
  fetchImpl: typeof fetch = fetch,
): Promise<NormalizedAtsJob[]> {
  const spec = parseBoardSpec(rawSpec);
  if (!spec) return [];

  const includeDescription = input.includeDescription === true;
  const maxJobsPerBoard = Math.min(Math.max(input.maxJobsPerBoard ?? 50, 1), 500);

  let rawJobs: NormalizedAtsJob[] = [];
  if (spec.provider !== 'auto') {
    rawJobs = (await fetchProviderBoard(spec.provider, spec.slug, includeDescription, fetchImpl)) ?? [];
  } else {
    const attempts = await Promise.all([
      fetchProviderBoard('greenhouse', spec.slug, includeDescription, fetchImpl),
      fetchProviderBoard('lever', spec.slug, includeDescription, fetchImpl),
      fetchProviderBoard('ashby', spec.slug, includeDescription, fetchImpl),
    ]);
    const hit = attempts.find((arr) => Array.isArray(arr) && arr.length > 0) ?? attempts.find(Array.isArray);
    rawJobs = hit ?? [];
  }

  // Note: if keywords are set and includeDescription is false, keywords still match title/dept/team
  const filtered = filterAtsJobs(rawJobs, input);
  return filtered.slice(0, maxJobsPerBoard);
}
