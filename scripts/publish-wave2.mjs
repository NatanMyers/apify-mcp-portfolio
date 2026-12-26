import { exit } from 'node:process';

const API_BASE = 'https://api.apify.com/v2';
const TOKEN = process.env.APIFY_TOKEN;

if (!TOKEN) {
  console.error('Missing APIFY_TOKEN environment variable.');
  exit(1);
}

const WAVE2_ACTORS = [
  {
    id: 'fgHpmXVHa3T5Q72f9',
    slug: 'commerce-edi-x12-edifact-api',
  },
  {
    id: 'XU5It4kEyP2TNHmFb',
    slug: 'sbom-eol-kev-epss-auditor',
  },
];

async function api(path, method = 'GET', body = undefined) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { ok: res.ok, status: res.status, json };
}

const existingTasksRes = await api('/actor-tasks?limit=100');
const tasksByActId = new Map();
for (const task of existingTasksRes.json?.data?.items || []) {
  const list = tasksByActId.get(task.actId) || [];
  list.push(task);
  tasksByActId.set(task.actId, list);
}

let capLimited = false;
let publishedActorCount = 0;
let publishedTaskCount = 0;

for (const actor of WAVE2_ACTORS) {
  const getRes = await api(`/acts/${actor.id}`);
  if (!getRes.ok) {
    console.error(`Failed to read Actor ${actor.slug} (${actor.id}): HTTP ${getRes.status}`, getRes.json);
    exit(1);
  }

  const current = getRes.json.data;
  if (current.actorPermissionLevel !== 'LIMITED_PERMISSIONS') {
    console.error(`Refusing to publish ${actor.slug}: actorPermissionLevel is ${current.actorPermissionLevel}, expected LIMITED_PERMISSIONS.`);
    exit(1);
  }

  let isPublic = Boolean(current.isPublic);
  if (isPublic) {
    console.log(`ALREADY PUBLIC: nathanmyers/${actor.slug} (${actor.id})`);
  } else {
    const pubRes = await api(`/acts/${actor.id}`, 'PUT', {
      isPublic: true,
      actorPermissionLevel: 'LIMITED_PERMISSIONS',
    });
    if (pubRes.ok) {
      isPublic = true;
      publishedActorCount++;
      console.log(`PUBLISHED: nathanmyers/${actor.slug} (${actor.id})`);
    } else if (pubRes.status === 429) {
      capLimited = true;
      console.log(`DEFERRED (HTTP 429 daily publication cap active): ${actor.slug} (${actor.id}) — ${pubRes.json?.error?.message || 'retry after 24h cap resets'}`);
    } else {
      console.error(`Failed to publish ${actor.slug} (${actor.id}): HTTP ${pubRes.status}`, pubRes.json);
      exit(1);
    }
  }

  if (!isPublic) {
    continue;
  }

  for (const task of tasksByActId.get(actor.id) || []) {
    if (task.isPublic) {
      console.log(`TASK ALREADY PUBLIC: ${task.name} (${task.id})`);
      continue;
    }
    const taskPubRes = await api(`/actor-tasks/${task.id}`, 'PUT', { isPublic: true });
    if (taskPubRes.ok) {
      publishedTaskCount++;
      console.log(`TASK PUBLISHED: ${task.name} (${task.id})`);
    } else {
      console.error(`Failed to publish task ${task.name} (${task.id}): HTTP ${taskPubRes.status}`, taskPubRes.json);
    }
  }
}

console.log(JSON.stringify({ publishedActorCount, publishedTaskCount, capLimited }));
