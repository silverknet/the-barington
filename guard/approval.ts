import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { listFiles } from './project.ts';

const RECORD = 'guard/approved.json';
/** Files that only change with Martin's approval. */
const LOCKED = [
  /^CLAUDE\.md$/,
  /^\.claude\/(rules\/|settings\.json$)/,
  /^(package|tsconfig(\.base)?)\.json$/,
  /^guard\/(?!approved\.json$)/,
  /^\.github\//,
  /^modules\/[^/]+\/(package|tsconfig|budget)\.json$/,
  /^modules\/[^/]+\/src\/contract\.ts$/,
  /^modules\/[^/]+\/test\//,
];

type Hashes = Record<string, string>;

function lockedNow(root: string): Hashes {
  const files = listFiles(root).filter((file) => LOCKED.some((pattern) => pattern.test(file)));
  return Object.fromEntries(files.map((file) => [file, createHash('sha256').update(readFileSync(join(root, file))).digest('hex')]));
}

export function pendingApproval(root: string): string[] {
  const now = lockedNow(root);
  const record = join(root, RECORD);
  const approved: Hashes = existsSync(record) ? JSON.parse(readFileSync(record, 'utf8')) : {};
  return [...new Set([...Object.keys(now), ...Object.keys(approved)])].sort().flatMap((file) => {
    if (now[file] === approved[file]) return [];
    return [`${!approved[file] ? 'added' : !now[file] ? 'deleted' : 'changed'} ${file}`];
  });
}

export function recordApproval(root: string): void {
  const record = join(root, RECORD);
  mkdirSync(dirname(record), { recursive: true });
  writeFileSync(record, JSON.stringify(lockedNow(root), null, 2) + '\n');
}
