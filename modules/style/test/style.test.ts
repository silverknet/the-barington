import assert from 'node:assert/strict';
import { test } from 'node:test';
import { styles } from '@barington/style';

test('every colour is written as #rrggbb', () => {
  for (const { palette: { teams, ...rest }, paintBox: { paints, leaning: { dark, light: pale } }, light: { sun, above, below }, painting: { earth }, filter: { colours: { shadows, lights } } } of Object.values(styles))
    for (const colour of [...teams, ...Object.values(rest), ...Object.values(paints), dark, pale, sun, above, below, earth, shadows, lights]) assert.match(String(colour), /^#[0-9a-f]{6}$/);
});

test('there are at least two teams, and none share a colour', () => {
  for (const { palette: { teams } } of Object.values(styles)) {
    assert.ok(teams.length >= 2);
    assert.equal(new Set(teams).size, teams.length);
  }
});

test('shades lean somewhere between not at all and completely', () => {
  for (const { paintBox: { leaning: { strength } } } of Object.values(styles)) assert.ok(strength >= 0 && strength <= 1);
});

test('there is light', () => {
  for (const { light: { sunStrength, ambientStrength } } of Object.values(styles)) assert.ok(sunStrength >= 0 && ambientStrength >= 0 && sunStrength + ambientStrength > 0);
});

test('the ground can be painted', () => {
  for (const { painting: { strokes, strokeLength, bare, spotSize, softness } } of Object.values(styles)) {
    for (const share of [strokes, bare, softness]) assert.ok(share >= 0 && share <= 1);
    for (const value of [strokeLength, spotSize]) assert.ok(value > 0);
  }
});

test('the picture can be filtered', () => {
  for (const { filter: { colours, colours: { curves: { all, red, green, blue } }, glow, occlusion, focus, lens } } of Object.values(styles)) {
    for (const share of [colours.strength, glow.strength, glow.size, occlusion.strength, focus.blur, focus.depth, focus.swing, focus.sparkle, ...Object.values(lens)]) assert.ok(share >= 0 && share <= 1);
    for (const value of [colours.temperature, colours.gamma, occlusion.radius]) assert.ok(value > 0);
    for (const value of [colours.vividness, glow.threshold, focus.seconds]) assert.ok(value >= 0);
    for (const points of [all, red, green, blue]) for (const [i, [x, y]] of points.entries()) {
      assert.ok(y >= 0 && y <= 1 && x <= 1);
      assert.ok(x >= (points[i - 1]?.[0] ?? 0), 'points go from left to right');
    }
  }
});
