import { Actor, ActorInputError, log } from 'apify';
import { fetchJobsForBoardSpec } from './ats.js';
import { safeCharge } from './billing.js';
import type { AtsJobsInput, NormalizedAtsJob } from './types.js';

await Actor.init();

try {
  let rawInput: AtsJobsInput = {
    boards: ['greenhouse:stripe', 'ashby:linear', 'lever:palantir'],
  };
  try {
    rawInput = (await Actor.getInput<AtsJobsInput>()) ?? rawInput;
  } catch (err) {
    if (!(err instanceof ActorInputError) || err.code !== 'NOT_FOUND') {
      throw err;
    }
  }

  const boards = Array.isArray(rawInput.boards)
    ? rawInput.boards.map((b) => String(b).trim()).filter(Boolean).slice(0, 100)
    : [];

  if (boards.length === 0) {
    throw new Error('Input "boards" must contain at least one ATS board identifier.');
  }

  const startCharge = await safeCharge('actor-start', 1);
  if (startCharge.limitReached) {
    await Actor.exit();
  }

  const maxTotalJobs = Math.min(Math.max(rawInput.maxTotalJobs ?? 200, 1), 2000);
  log.info(`Fetching public ATS job boards for ${boards.length} board(s)`);

  const allJobs: NormalizedAtsJob[] = [];
  const seen = new Set<string>();

  const concurrency = 4;
  let cursor = 0;

  const workers = Array.from({ length: Math.min(concurrency, boards.length) }, async () => {
    while (cursor < boards.length && allJobs.length < maxTotalJobs) {
      const idx = cursor++;
      if (idx >= boards.length) break;
      const jobs = await fetchJobsForBoardSpec(boards[idx], rawInput);
      for (const job of jobs) {
        const key = `${job.ats}:${job.companySlug}:${job.jobId}`;
        if (seen.has(key)) continue;
        seen.add(key);
        allJobs.push(job);
        if (allJobs.length >= maxTotalJobs) break;
      }
    }
  });

  await Promise.all(workers);

  let pushed = 0;
  const batchSize = 25;
  for (let i = 0; i < allJobs.length; i += batchSize) {
    const batch = allJobs.slice(i, i + batchSize);
    await Actor.pushData(batch);
    pushed += batch.length;

    const jobCharge = await safeCharge('job-record', batch.length);
    if (jobCharge.limitReached) {
      break;
    }
  }

  log.info(`Completed run. Pushed ${pushed} normalized ATS job record(s).`);
  await Actor.exit();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  log.exception(err as Error, 'public-ats-jobs-mcp failed');
  await Actor.fail(message);
}
