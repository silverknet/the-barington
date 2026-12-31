import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { pendingApproval, recordApproval } from './approval.ts';

const root = process.argv[2] ?? join(import.meta.dirname, '..');
const pending = pendingApproval(root);

if (!process.stdin.isTTY) {
  console.error('Approval needs Martin at a terminal.');
  process.exitCode = 1;
} else if (pending.length === 0) {
  console.log('Nothing to approve.');
} else {
  console.log(pending.join('\n'));
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await ask.question('\nHave you read these changes, and do you approve them? Type yes: ');
  ask.close();
  if (answer.trim() === 'yes') {
    recordApproval(root);
    console.log('Approved. Commit guard/approved.json.');
  } else {
    console.log('Nothing was approved.');
    process.exitCode = 1;
  }
}
