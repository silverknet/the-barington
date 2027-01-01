import assert from 'node:assert/strict';
import { test } from 'node:test';
import { grade, listLooks, type Rgb } from '@barington/grading';
import type { Colours } from '@barington/style';

/** The same colours and looks in Blender 5.3, in thousandths. They come from tools/colours/ask_blender.py. */
const LIGHT: readonly Rgb[] = [
  [0.001, 0.001, 0.001], [0.02, 0.02, 0.02], [0.18, 0.18, 0.18], [1, 1, 1], [6, 6, 6],
  [0.16, 0.33, 0.06], [0.24, 0.16, 0.07], [0.5, 0.05, 0.04], [0.05, 0.16, 0.45], [3, 0.3, 0.2], [0.4, 0.9, 5], [2.5, 1.6, 0.3],
];
const BLENDER = {
  standard: [[13, 13, 13],[152, 152, 152],[461, 461, 461],[1000, 1000, 1000],[1000, 1000, 1000],[437, 610, 272],[527, 437, 293],[735, 248, 221],[248, 437, 701],[1000, 584, 485],[665, 955, 1000],[1000, 1000, 584]],
  agx: [[3, 3, 3],[125, 125, 125],[461, 461, 461],[771, 771, 771],[943, 943, 943],[451, 574, 272],[524, 425, 279],[703, 258, 204],[251, 460, 664],[953, 649, 604],[724, 794, 957],[888, 812, 676]],
  filmic: [[16, 16, 16],[159, 159, 159],[500, 500, 500],[807, 807, 807],[972, 972, 972],[477, 618, 301],[556, 477, 326],[695, 273, 241],[273, 477, 676],[929, 600, 521],[654, 792, 963],[914, 868, 600]],
  aces: [[0, 0, 0],[41, 41, 41],[356, 356, 356],[812, 812, 812],[974, 974, 974],[340, 521, 179],[423, 328, 186],[582, 134, 122],[94, 325, 602],[1000, 625, 465],[734, 800, 974],[934, 883, 643]],
  neutral: [[0, 0, 0],[33, 33, 33],[411, 411, 411],[936, 936, 936],[995, 995, 995],[386, 579, 165],[487, 384, 194],[718, 153, 101],[133, 391, 678],[989, 575, 552],[676, 720, 994],[987, 844, 548]],
  'punchy': [[2, 2, 2],[40, 40, 40],[346, 346, 346],[692, 692, 692],[909, 909, 909],[337, 453, 164],[400, 316, 182],[567, 157, 93],[132, 352, 546],[910, 539, 481],[632, 721, 924],[838, 745, 571]],
  'very high contrast': [[0, 0, 0],[41, 41, 41],[461, 461, 461],[879, 879, 879],[1000, 1000, 1000],[447, 626, 154],[543, 407, 192],[760, 107, 6],[122, 452, 726],[1000, 746, 706],[843, 900, 1000],[991, 919, 798]],
  'high contrast': [[0, 0, 0],[61, 61, 61],[461, 461, 461],[851, 851, 851],[1000, 1000, 1000],[445, 613, 184],[541, 411, 214],[755, 148, 42],[143, 455, 716],[1000, 713, 671],[811, 872, 1000],[971, 891, 760]],
  'medium high contrast': [[0, 0, 0],[90, 90, 90],[461, 461, 461],[814, 814, 814],[985, 985, 985],[444, 595, 217],[536, 418, 240],[739, 199, 130],[176, 457, 698],[999, 679, 633],[767, 834, 996],[935, 854, 715]],
  'medium low contrast': [[8, 8, 8],[145, 145, 145],[461, 461, 461],[747, 747, 747],[918, 918, 918],[449, 565, 281],[522, 428, 291],[696, 274, 223],[274, 462, 654],[931, 627, 582],[697, 769, 936],[864, 788, 648]],
  'low contrast': [[16, 16, 16],[168, 168, 168],[461, 461, 461],[722, 722, 722],[889, 889, 889],[449, 555, 292],[519, 431, 304],[685, 293, 245],[290, 463, 643],[904, 608, 561],[669, 743, 912],[836, 762, 619]],
  'very low contrast': [[33, 33, 33],[194, 194, 194],[461, 461, 461],[695, 695, 695],[856, 856, 856],[448, 545, 307],[515, 434, 318],[671, 312, 267],[305, 464, 629],[874, 587, 542],[639, 716, 883],[805, 732, 593]],
} as const;

/** How far off a formula may be. ACES is a fit of something much longer. */
const MARGIN = { standard: 0.002, agx: 0.01, filmic: 0.006, aces: 0.03, neutral: 0.006 } as const;
const PLAIN: Colours = {
  exposure: 0, temperature: 6500, tint: 0, shadows: '#808080', lights: '#808080', strength: 0, vividness: 1, look: 'none', view: 'standard', gamma: 1,
  curves: { all: [], red: [], green: [], blue: [] },
};

/** Every colour that differs more than the margin, and how. */
const differences = (colours: Colours, wanted: readonly Rgb[], margin: number) => LIGHT.flatMap((light, i) => {
  const shown = grade(colours, light), goal = (wanted[i] ?? [NaN, NaN, NaN]).map((value) => value / 1000);
  return goal.every((value, part) => Math.abs(value - (shown[part] ?? NaN)) <= margin) ? [] : [`${light.join()} became ${shown.map((value) => value.toFixed(3)).join()}, in Blender ${goal.join()}`];
});

for (const view of ['standard', 'agx', 'filmic', 'aces', 'neutral'] as const)
  test(`the ${view} view matches Blender`, () => assert.deepEqual(differences({ ...PLAIN, view }, BLENDER[view], MARGIN[view]), []));

for (const look of ['punchy', 'very high contrast', 'high contrast', 'medium high contrast', 'medium low contrast', 'low contrast', 'very low contrast'] as const)
  test(`the look ${look} matches Blender`, () => assert.deepEqual(differences({ ...PLAIN, view: 'agx', look }, BLENDER[look], 0.012), []));

test('every look was compared', () => assert.deepEqual(listLooks().filter((look) => !(look in BLENDER)), ['none']));
