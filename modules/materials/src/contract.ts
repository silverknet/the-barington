import type { Colour } from '@barington/style';

/** Which generated pattern covers the surface. */
export type Grain = 'plain' | 'brushed' | 'rings' | 'weave' | 'hide';

export interface Material {
  readonly colour: Colour;
  /** Multiplies the colour with the team's colour. */
  readonly team: boolean;
  /** How much of the sky it reflects, from 0 to 1. */
  readonly shine: number;
  readonly grain: Grain;
  /** Metres before the pattern repeats. */
  readonly grainSize: number;
  /** How strongly the pattern shows, from 0 to 1. */
  readonly grainDepth: number;
}

/** The order is the material's number, in the models and in the game. */
export interface Materials {
  readonly steel: Material;
  readonly steelShaded: Material;
  readonly steelDark: Material;
  readonly mail: Material;
  readonly brass: Material;
  readonly leather: Material;
  readonly leatherLight: Material;
  readonly linen: Material;
  readonly shadow: Material;
  readonly team: Material;
  readonly teamDark: Material;
  readonly blade: Material;
  readonly bladeGroove: Material;
}
