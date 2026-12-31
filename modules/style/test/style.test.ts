import assert from 'node:assert/strict';
import { test } from 'node:test';
import { palettes } from '@barington/style';

test('every colour is written as #rrggbb', () => {
  for (const { teams, ...rest } of Object.values(palettes))
    for (const colour of [...teams, ...Object.values(rest)]) assert.match(String(colour), /^#[0-9a-f]{6}$/);
});

test('there are at least two teams, and none share a colour', () => {
  for (const { teams } of Object.values(palettes)) {
    assert.ok(teams.length >= 2);
    assert.equal(new Set(teams).size, teams.length);
  }
});
