// The stowed row and its touch target show what Switch draws next. A personal weapon is
// identified by slot, since two copies can share the same foundry and even the same model.
import { weaponClass } from '../../platform/armory.ts';
import { carriedHeavy, isHeavy } from '../../rules/ordnance.ts';
import type { Profile, Run } from '../run.ts';
import { equip } from './firearmMotion.ts';
import { guns, type WeaponState } from './guns.ts';

/** Match Run::select_paired's primary → secondary → support → primary order. */
export function nextWeapon(run: Pick<Run, 'gun' | 'ammo' | 'armory' | 'otherArmory'>, starter: Profile['starter']) {
  const { gun, ammo, armory, otherArmory } = run;
  const support = carriedHeavy(ammo);
  const fitted = isHeavy(gun)
    ? armory?.secondaryActive
      ? otherArmory
      : armory
    : armory?.secondaryActive && support
      ? undefined
      : otherArmory;
  const secondary = fitted?.foundry ?? (isHeavy(gun) ? starter : (support ?? null));
  return {
    secondary,
    secondaryAmmo: fitted?.rounds ?? (secondary ? (ammo[secondary] ?? 0) : 0),
    ...(fitted && { secondaryArmory: fitted }),
  };
}

export function panelGun(key: WeaponState['gun'] | undefined, armory: WeaponState['armory']) {
  const base = key && guns[key];
  if (!base) return;
  const fitted = equip(key, armory);
  if (!fitted) return { ...base, fitted };
  return {
    ...base,
    fitted,
    name: fitted.weapon,
    type: weaponClass(fitted.variant),
    mag: fitted.mag,
    interval: fitted.interval,
    reload: fitted.reload,
    commit: fitted.commit,
  };
}
