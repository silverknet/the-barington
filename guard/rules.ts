import { readProject, type Project, type Violation } from './project.ts';
import { classes } from './rules/classes.ts';
import { config } from './rules/config.ts';
import { contract } from './rules/contract.ts';
import { duplicates } from './rules/duplicates.ts';
import { imports } from './rules/imports.ts';
import { kinds } from './rules/kinds.ts';
import { state } from './rules/state.ts';
import { tests } from './rules/tests.ts';
import { types } from './rules/types.ts';

const rules: readonly ((project: Project) => Violation[])[] = [classes, config, contract, duplicates, imports, kinds, state, tests, types];

export function checkRules(root: string): Violation[] {
  const project = readProject(root);
  return rules.flatMap((rule) => rule(project));
}
