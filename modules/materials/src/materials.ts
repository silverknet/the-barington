import type { Materials } from './contract.ts';
import { blade } from './blade.ts';
import { bladeGroove } from './bladeGroove.ts';
import { brass } from './brass.ts';
import { leather } from './leather.ts';
import { leatherLight } from './leatherLight.ts';
import { linen } from './linen.ts';
import { mail } from './mail.ts';
import { shadow } from './shadow.ts';
import { steel } from './steel.ts';
import { steelDark } from './steelDark.ts';
import { steelShaded } from './steelShaded.ts';
import { team } from './team.ts';
import { teamDark } from './teamDark.ts';

export const materials: Materials = { steel, steelShaded, steelDark, mail, brass, leather, leatherLight, linen, shadow, team, teamDark, blade, bladeGroove };
