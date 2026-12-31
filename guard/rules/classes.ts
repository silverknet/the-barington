import type { Project, Violation } from '../project.ts';

/** We write functions that keep their state inside, never classes. Using a library's classes is fine. */
export function classes(project: Project): Violation[] {
  return project.modules.flatMap((module) => [...module.src, ...module.tests].flatMap((source) => source.nodes
    .filter((node) => /^Class(Declaration|Expression)$/.test(node.type))
    .map((node) => ({ rule: 'class', where: source.at(node), why: 'use a create function instead of a class' }))));
}
