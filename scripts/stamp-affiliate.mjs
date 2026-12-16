import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { exit } from 'node:process';

const rootDir = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const fprCode = args.find((a) => !a.startsWith('--'));

if (!fprCode || !/^[a-zA-Z0-9_-]+$/.test(fprCode)) {
  console.error('Usage: node scripts/stamp-affiliate.mjs <fprCode> [--dry-run]');
  console.error('Example: node scripts/stamp-affiliate.mjs nathan88 --dry-run');
  exit(1);
}

const candidateFiles = [
  join(rootDir, 'README.md'),
  join(rootDir, 'templates', 'make', 'README.md'),
  join(rootDir, 'templates', 'clay', 'README.md'),
];

const n8nDir = join(rootDir, 'templates', 'n8n');
if (existsSync(n8nDir)) {
  for (const file of readdirSync(n8nDir)) {
    if (file.endsWith('.json')) {
      candidateFiles.push(join(n8nDir, file));
    }
  }
}

let updatedFiles = 0;
let totalReplacements = 0;

for (const filePath of candidateFiles) {
  if (!existsSync(filePath)) continue;
  const original = readFileSync(filePath, 'utf8');
  let fileCount = 0;
  const updated = original.replace(/(\??[^\s"'()<>]*)\{\{AFFILIATE_FPR\}\}/g, (full, prefix) => {
    fileCount++;
    const sep = prefix.includes('?') ? '&' : '?';
    return `${prefix}${sep}fpr=${fprCode}`;
  });

  if (fileCount > 0) {
    updatedFiles++;
    totalReplacements += fileCount;
    const rel = filePath.replace(`${rootDir}/`, '');
    if (!dryRun) {
      writeFileSync(filePath, updated, 'utf8');
    }
    console.log(`${dryRun ? '[DRY-RUN] ' : ''}${rel}: stamped ${fileCount} placeholder(s).`);
  }
}

console.log(
  JSON.stringify({
    dryRun,
    fprCode,
    updatedFiles,
    totalReplacements,
  }),
);
