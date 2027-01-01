// Wardrobe choices affect drawn bodies and portraits. Speech, service records
// and the first-person hand all keep using the original field identity.
import type { Sigil } from '../../../shared/union/types.ts';
import { style, type Look } from '../../../shared/crew/look.ts';
import { dressedLook, type Dress } from '../../../shared/union/uniform.ts';
import { fieldIdentity as actor, memberIdentity as member } from './fieldIdentity.ts';

type Identity = ReturnType<typeof actor>;
// The rig receives only a visual look. Keep embroidery with that particular
// dressed copy, never in the seven-field save or the service record.
const marks = new WeakMap<object, Sigil>();
export const embroideryOf = (look: object | null | undefined) => (look ? marks.get(look) : undefined);
/** `look` in a uniform. The copy carries the sigil of its coat to every figure and portrait drawn from it. */
export function worn(look: Look, uniform?: Dress): Look {
  const visual = dressedLook(look, uniform);
  if (uniform?.outfit && uniform.sigil) marks.set(visual, uniform.sigil);
  return visual;
}
const costumes = new WeakMap<Identity, { outfit: boolean; headgear: number; visual: Identity }>();

function dressed(base: Identity): Identity {
  const uniform = base.soldier?.uniform;
  if (!uniform || (!uniform.outfit && !uniform.headgear)) return base;
  const { outfit, headgear } = uniform;
  const mark = outfit ? uniform.sigil : undefined;
  const cached = costumes.get(base);
  if (cached && cached.outfit === outfit && cached.headgear === headgear && embroideryOf(cached.visual.look) === mark)
    return cached.visual;
  const visual = { ...base, look: worn(style(base.look), uniform) };
  costumes.set(base, { outfit, headgear, visual });
  return visual;
}

export const memberIdentity = (soldier: Parameters<typeof member>[0]) => dressed(member(soldier));
export const fieldIdentity = (profile: Parameters<typeof actor>[0]) => dressed(actor(profile));
