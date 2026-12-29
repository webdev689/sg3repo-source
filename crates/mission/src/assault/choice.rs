//! Decide once, from what the attacker can see when it is free to commit. A soldier
//! changing direction after that can beat even a Scout's prediction.
use super::library::Move::{self, *};
use crate::maths::{Random, hypot};
use crate::parts::{Enemy, Player};
use crate::rank::{Class, Rank};
use crate::tables::{Gun, Kind};
use crate::traversal::Travel;

#[derive(Clone, Copy, Debug)]
pub(crate) struct Context<'a> {
    pub(crate) foe: &'a Enemy,
    pub(crate) target: &'a Player,
    pub(crate) level: usize,
    /// Unique to this decision. A rejected choice must not advance the mission's other rolls.
    pub(crate) seed: u32,
    pub(crate) last: Option<Move>,
    /// Continuous seconds in view of this foe.
    pub(crate) exposed: f64,
    /// Nearby friends of the attacker and whether the target has company.
    pub(crate) allies: u8,
    pub(crate) clustered: bool,
    /// An actual surface for a return leap.
    pub(crate) wall: bool,
    /// The attacker is outside the soldier's view.
    pub(crate) hidden: bool,
    /// Already held or protected from a second hold.
    pub(crate) restrained: bool,
    /// The attacker's band is after somebody. A nest hatches for no other.
    pub(crate) roused: bool,
}

// At most one move survives the weighted draw. Offer only this actor's moves, so the
// cost of a whole horde's decisions does not grow with the size of the catalogue.
struct Draw {
    random: Random,
    gap: f64,
    last: Option<Move>,
    chosen: Option<Move>,
    total: u32,
}

impl Draw {
    fn offer(&mut self, action: Move, weight: u32) {
        let spec = action.spec();
        if weight == 0 || !(spec.min..=spec.max).contains(&self.gap) {
            return;
        }
        if self.last == Some(action) {
            // A lone option can recur after its cooldown. Any other legal choice
            // takes precedence, including one offered later in this draw.
            if self.total == 0 && self.random.draw() < 0.25 {
                self.chosen = Some(action);
            }
            return;
        }
        self.total += weight;
        if self.random.draw() * f64::from(self.total) < f64::from(weight) {
            self.chosen = Some(action);
        }
    }
}

/// Keep ordinary attacks in the mix at every difficulty. Rank and difficulty change
/// how often a special is attempted without moving the moment of impact.
fn initiative(ctx: &Context<'_>) -> f64 {
    let rank = match ctx.foe.rank {
        Rank::Lesser => -0.05,
        Rank::Minor | Rank::Boss => 0.,
        Rank::Major => 0.04,
        Rank::Elite => 0.07,
        Rank::Miniboss => 0.10,
    };
    let pressure = if ctx.exposed >= 2. { 0.06 } else { 0. };
    [0.15, 0.21, 0.26, 0.31, 0.36][ctx.level.min(4)] + rank + pressure
}

pub(crate) fn select(ctx: &Context<'_>) -> Option<Move> {
    let foe = ctx.foe;
    let me = ctx.target;
    if foe.hp <= 0. || me.hp <= 0. || foe.t < 0. || foe.climb.is_some() || foe.ordeal.aloft() {
        return None;
    }
    let state = ctx.seed.wrapping_add(1).wrapping_mul(0x9e37_79b9) ^ foe.id.wrapping_mul(0x85eb_ca6b);
    let mut random = Random { state };
    let draw = random.draw();
    if !foe.intent.follow && draw >= initiative(ctx) {
        return None;
    }

    let (dx, dz) = (me.x - foe.x, me.z - foe.z);
    let gap = hypot(&[dx, dz]);
    let mut roll = Draw { random, gap, last: ctx.last, chosen: None, total: 0 };
    let across = (dx * me.vz - dz * me.vx).abs() > gap * 1.5;
    let retreating = dx * me.vx + dz * me.vz > gap * 1.2;
    let planted = me.vx * me.vx + me.vz * me.vz < 0.64 && ctx.exposed >= 0.65;
    let grounded = matches!(me.motion.kind, Travel::Ground | Travel::Slide);
    let can_hold = grounded && !ctx.restrained && !ctx.hidden;
    let wounded = foe.hp <= foe.full * 0.40;
    match foe.kind {
        Kind::Skitter => {
            roll.offer(Pounce, if retreating { 9 } else { 4 });
            roll.offer(Rake, if across { 8 } else { 4 });
            if can_hold {
                roll.offer(Latch, if planted { 5 } else { 2 });
            }
            if ctx.hidden || foe.lift > me.motion.height + 0.8 {
                roll.offer(Ambush, 9);
            }
        }
        Kind::Husk if foe.flicker.is_some() => {
            roll.offer(Discharge, 8);
            roll.offer(Sweep, if across || ctx.clustered { 9 } else { 3 });
            roll.offer(Pulse, if retreating { 8 } else { 4 });
            roll.offer(Eruption, if planted || ctx.clustered { 8 } else { 2 });
            roll.offer(FlankShot, if wounded || ctx.allies > 0 { 6 } else { 3 });
        }
        Kind::Husk => {
            if foe.intent.disabled & 1 == 0 {
                roll.offer(Flurry, if across { 7 } else { 4 });
                if can_hold {
                    roll.offer(Grab, if planted { 5 } else { 2 });
                }
            }
            if foe.intent.disabled & 2 == 0 {
                roll.offer(Charge, 6);
            }
            roll.offer(Slam, if ctx.clustered || planted { 8 } else { 3 });
            if wounded {
                roll.offer(Desperation, 12);
            }
        }
        Kind::Bulwark => {
            // Keep a damaged guardian dangerous while retiring attacks for which it
            // needs an intact shoulder. The core remains vulnerable during recovery.
            let arm = foe.mask & 3 != 3;
            match foe.form {
                0 => {
                    if arm && can_hold {
                        roll.offer(Throw, 5);
                    }
                    roll.offer(Stomp, if ctx.clustered { 9 } else { 4 });
                    roll.offer(Debris, if planted || !arm { 9 } else { 3 });
                }
                1 => {
                    roll.offer(ChainRush, if retreating { 9 } else { 4 });
                    if ctx.wall {
                        roll.offer(WallRebound, if across { 10 } else { 6 });
                    }
                    if arm && !ctx.restrained {
                        roll.offer(Execution, if me.hp <= 40. || wounded { 8 } else { 3 });
                    }
                }
                2 => {
                    if arm && can_hold {
                        roll.offer(Tendril, if retreating { 9 } else { 4 });
                    }
                    roll.offer(Detonate, if ctx.clustered { 8 } else { 4 });
                    roll.offer(Corruption, if planted { 9 } else { 3 });
                }
                3 => {
                    if ctx.allies > 0 {
                        roll.offer(Order, if ctx.allies >= 3 { 8 } else { 4 });
                    }
                    roll.offer(Barrage, if ctx.clustered || planted { 9 } else { 5 });
                    if arm {
                        roll.offer(Guard, if foe.hurt > 0. || foe.mask != 0 { 7 } else { 2 });
                    }
                }
                _ => return None,
            }
        }
        Kind::Nest => {
            roll.offer(Whip, 5);
            if ctx.roused && ctx.allies < 5 {
                roll.offer(Hatch, if ctx.allies == 0 { 8 } else { 3 });
            }
            roll.offer(Rupture, if wounded || ctx.clustered { 9 } else { 2 });
        }
        Kind::Soldier => {
            let gun = foe.rifle?;
            if gun.reloading || gun.blade || gun.suppressed > 0. {
                return None;
            }
            let agile = !foe.fallout.limping();
            let threatened = foe.hurt > 0. || wounded || ctx.exposed >= 2.;
            match gun.class {
                Class::Light => {
                    roll.offer(Grenade, if ctx.clustered || planted { 9 } else { 3 });
                    if agile {
                        roll.offer(Advance, if retreating && gap > 13. { 7 } else { 2 });
                        roll.offer(Flank, if ctx.allies > 0 { 6 } else { 3 });
                        roll.offer(Roll, if threatened || gap < 6. { 7 } else { 2 });
                    }
                }
                Class::Heavy => {
                    roll.offer(Suppress, if across || ctx.allies > 0 { 8 } else { 4 });
                    roll.offer(Brace, if planted || !agile { 8 } else { 4 });
                    roll.offer(Bash, 6);
                    if agile {
                        roll.offer(Breach, if me.motion.low { 8 } else { 5 });
                    }
                }
                Class::Scout => {
                    if agile {
                        roll.offer(Relocate, if gap < 10. || threatened { 7 } else { 2 });
                    }
                    if ctx.allies > 0 {
                        roll.offer(Mark, if ctx.exposed >= 1. { 8 } else { 4 });
                    }
                    if me.vx * me.vx + me.vz * me.vz > 1. {
                        roll.offer(Predict, if across { 10 } else { 6 });
                    }
                    roll.offer(Trap, if !retreating { 6 } else { 2 });
                }
            }

            // A faction drill belongs to the gun actually issued. No fallback to a
            // different foundry for an ordnance piece or an unknown issue.
            match gun.faction {
                Gun::Crimson => roll.offer(Photon, if across { 5 } else { 3 }),
                Gun::Jovian => roll.offer(Torrent, if gap < 8. { 6 } else { 3 }),
                Gun::Saturnian => roll.offer(Lance, if planted { 6 } else { 3 }),
                Gun::Dorset => roll.offer(Salvo, if ctx.clustered { 6 } else { 3 }),
                Gun::Gatling | Gun::Flamethrower | Gun::Lobber => {}
            }
        }
    }
    if foe.intent.follow {
        // A roll may lead into a burst and a displacement into a ranged attack. Never shortcut
        // either warning. If the window has gone, let the normal action take over.
        let follow = match ctx.last {
            Some(Roll) => Advance,
            Some(Relocate | Mark) if across => Predict,
            Some(Relocate | Mark) => Trap,
            Some(Guard | Order) => Barrage,
            Some(Discharge) => Pulse,
            Some(Rake) => Pounce,
            Some(Flank) => Grenade,
            _ => return roll.chosen,
        };
        let spec = follow.spec();
        return (spec.min..=spec.max).contains(&gap).then_some(follow);
    }
    roll.chosen
}

#[cfg(test)]
mod tests;

#[cfg(test)]
mod commitment;
