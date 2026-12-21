// The subset of the simulation read by field, pause and radio expressions.
export interface Condition {
  p: { hp: number; tired?: boolean };
  t: number;
  dead: number;
  hurt: number;
  repair: number;
  amount?: number;
  incoming?: readonly { born: number; loss: number; bearing: number }[];
  aim: number;
}

export function injury(hp: number) {
  if (hp <= 25) return 'critical';
  if (hp < 35) return 'wounded';
  return null;
}

/** Read the simulation even when the portrait's idle animation is disabled. */
export function portraitMood(run: Condition) {
  const { p, hurt, t, repair, amount } = run;
  if (run.dead || p.hp <= 0) return 'down';
  // Incoming damage falls from 1 to 0 in 650 ms. A fresh impact restarts the flinch.
  if (hurt > 0.63) return 'hit';
  if (hurt > 0.05) return 'wince';
  // A real trauma kit can give relief. Ignore passive regen and interrupted heals.
  if ((amount ?? 0) > 0 && t >= repair && t - repair < 0.62 && (run.incoming?.at(-1)?.born ?? -1) < repair)
    return 'relief';
  const wound = injury(p.hp);
  if (wound) return wound;
  if (p.tired) return 'winded';
  if (run.aim > 0.5) return 'focused';
  return 'ready';
}
export type PortraitMood = ReturnType<typeof portraitMood>;
