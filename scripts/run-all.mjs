import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '..');
const actors = [
  'israel-gov-tenders-api',
  'israel-companies-kyb-api',
  'eudr-geojson-compliance-validator',
  'cloud-ai-crawler-ip-lookup',
  'eu-ctis-clinical-trials',
  'commerce-edi-x12-edifact-api',
  'sbom-eol-kev-epss-auditor',
];
const command = process.argv[2];

const commands = {
  install: ['npm', ['install', '--no-audit', '--no-fund']],
  typecheck: ['npm', ['run', 'typecheck']],
  build: ['npm', ['run', 'build']],
  test: ['npm', ['run', 'test']],
};

if (!command || !commands[command]) {
  console.error(`Usage: node scripts/run-all.mjs <${Object.keys(commands).join('|')}>`);
  process.exit(1);
}

const [bin, args] = commands[command];
const isWindows = process.platform === 'win32';

for (const actor of actors) {
  const actorDir = join(rootDir, 'actors', actor);
  if (!existsSync(actorDir)) {
    console.error(`Missing actor directory: ${actorDir}`);
    process.exit(1);
  }
  console.log(`\n=== [${command}] actors/${actor} ===`);
  const res = isWindows
    ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `${bin}.cmd ${args.join(' ')}`], {
        cwd: actorDir,
        stdio: 'inherit',
      })
    : spawnSync(bin, args, {
        cwd: actorDir,
        stdio: 'inherit',
      });
  if (res.status !== 0) {
    console.error(`Failed [${command}] in actors/${actor} with exit code ${res.status}`);
    process.exit(res.status ?? 1);
  }
}

console.log(`\nAll actors passed [${command}].`);
