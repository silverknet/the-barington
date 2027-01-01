import assert from 'node:assert/strict';
import { test } from 'node:test';
import { styles } from '@barington/style';

test('every colour is written as #rrggbb', () => {
  for (const { palette: { teams, ...rest }, painting: { earth }, filter: { shadows, lights } } of Object.values(styles))
    for (const colour of [...teams, ...Object.values(rest), earth, shadows, lights]) assert.match(String(colour), /^#[0-9a-f]{6}$/);
});

test('there are at least two teams, and none share a colour', () => {
  for (const { palette: { teams } } of Object.values(styles)) {
    assert.ok(teams.length >= 2);
    assert.equal(new Set(teams).size, teams.length);
  }
});

test('the ground can be painted and the picture can be filtered', () => {
  for (const { painting: { strokes, strokeLength, bare, spotSize, softness }, filter: { strength, vividness } } of Object.values(styles)) {
    for (const share of [strokes, bare, softness, strength]) assert.ok(share >= 0 && share <= 1);
    for (const value of [strokeLength, spotSize, vividness]) assert.ok(value > 0);
  }
});
