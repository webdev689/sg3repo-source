//! What an explosion from the sky does to all that is near it: the creatures by how far off they stood, the player,
//! the cover, and the ground it digs. Metres, metres a second, and the game's own health.

use crate::Event;
use crate::casualty::Blast as Source;
use crate::conquest::Side;
use crate::destruction::Pit;
use crate::destruction::field::building::Blow;
use crate::maths::{hypot, max, min, unit};
use crate::parts::{HitKind, Stain};
use crate::run::Run;
use crate::squad::Cause;
use crate::tables::Kind;

/// One kind of round and how it bursts.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Charge {
    /// All its harm falls within `core`, dying away to `edge`. Past that it still throws them down, as far as `push`.
    pub core: f64,
    pub edge: f64,
    pub push: f64,
    pub power: f64,
    pub least: f64,
    /// What it takes of a vehicle's hull at its middle, dying away to `edge`.
    pub hull: f64,
    /// How hard it hits a building, dying away from `core` to `edge`.
    pub fells: u8,
    /// A creature killed this close to the middle is torn apart.
    pub gone: f64,
    /// How hard it throws a creature over the ground and up, at its edge and as much again at its middle.
    pub out: [f64; 2],
    pub up: [f64; 2],
    /// The same for the player.
    pub shove: [f64; 2],
    pub lift: [f64; 2],
    /// The hole it leaves: how wide, how deep, and how high its lip stands.
    pub pit: [f64; 3],
    /// How hard the view shakes beside it, and how far off that is still felt.
    pub shake: [f64; 2],
}

/// The single bomb can fell even a miniboss Husk at the beacon.
pub(crate) const ARTILLERY: Charge = Charge {
    core: 6.,
    edge: 12.,
    push: 12.,
    power: 36.,
    least: 2.5,
    hull: 500.,
    fells: 40,
    gone: 3.4,
    out: [4.5, 13.],
    up: [2.6, 8.5],
    shove: [4., 12.],
    lift: [3., 5.],
    pit: [6.2, 1.5, 0.3],
    shake: [1., 60.],
};
/// A broad salvo clears Skitters to the rim. It takes a direct hit to break a nest.
pub(crate) const ORBITAL_SHELL: Charge = Charge {
    core: 4.,
    edge: 12.,
    push: 18.,
    power: 24.,
    least: 2.5,
    hull: 300.,
    fells: 16,
    gone: 2.6,
    out: [3., 14.],
    up: [2., 9.],
    shove: [2., 13.],
    lift: [1.5, 6.],
    pit: [4.5, 1.25, 0.26],
    shake: [0.8, 60.],
};
/// A walking salvo trades some of that grazing damage for an elite Flicker in its path.
pub(crate) const WALKING_SHELL: Charge = Charge { power: 27., least: 1.5, ..ORBITAL_SHELL };
/// Even the largest exposed Flicker falls to the slug. A nearby Husk can survive a glancing hit.
pub(crate) const SLUG: Charge = Charge {
    core: 2.5,
    edge: 4.,
    push: 10.,
    power: 80.,
    least: 2.,
    hull: 900.,
    fells: 60,
    gone: 2.6,
    out: [2.4, 11.2],
    up: [1.6, 7.2],
    shove: [2., 13.],
    lift: [1.5, 6.],
    pit: [1.75, 1.3, 0.24],
    shake: [0.9, 48.],
};

impl Charge {
    /// How far a point is from where it bursts. It reaches twice as far up and down as along the ground.
    pub(crate) fn gap(&self, burst: [f64; 3], at: [f64; 3]) -> f64 {
        hypot(&[at[0] - burst[0], (at[1] - burst[1]) * 0.5, at[2] - burst[2]])
    }

    /// What it does to a creature `far` off, in the game's health.
    pub(crate) fn harm(&self, far: f64) -> f64 {
        if far > self.edge {
            0.
        } else if far <= self.core {
            self.power
        } else {
            let left = 1. - (far - self.core) / (self.edge - self.core);
            self.least + (self.power - self.least) * left * left
        }
    }

    /// What it does to the player, of their hundred.
    pub(crate) fn hurt(&self, far: f64) -> f64 {
        if far > self.edge {
            0.
        } else if far <= self.core {
            100.
        } else {
            let left = 1. - (far - self.core) / (self.edge - self.core);
            10. + 90. * left * left
        }
    }
}

/// Vertical distance to the nearest point on the body, whether the blast is above it or below it.
pub(crate) fn vertical_gap(y: f64, foot: f64, top: f64) -> f64 {
    max(0., max(foot - y, y - top))
}

/// Half a creature's width.
pub(crate) const fn girth(kind: Kind) -> f64 {
    match kind {
        Kind::Skitter => 0.36,
        Kind::Bulwark => 1.6,
        Kind::Husk | Kind::Soldier => 0.42,
        Kind::Nest => 0.9,
    }
}
/// How tall it stands to a round.
pub(crate) const fn height(kind: Kind) -> f64 {
    match kind {
        Kind::Skitter => 0.75,
        Kind::Bulwark => 4.,
        Kind::Husk => 1.9,
        Kind::Soldier => 1.8,
        Kind::Nest => 1.4,
    }
}
/// How far a blast is heard, and the guns of a jet's pass, metres.
const HEARD: f64 = 95.;

pub(crate) const fn mass(kind: Kind) -> f64 {
    if matches!(kind, Kind::Skitter) { 0.62 } else { 1. }
}

impl Run {
    /// Bursts a charge at a point. Walls do not shelter a creature from one this size.
    pub(crate) fn strike_charge(&mut self, [x, y, z]: [f64; 3], charge: &Charge, army: Option<Side>) {
        self.blast_works([x, y + 0.6, z], charge.edge);
        self.blast_land([x, y + 0.6, z], charge.edge);
        self.pummel([x, y, z], Blow::of(charge.fells, charge.core, charge.edge));
        if let Some(side) = army {
            self.army_charge(side, [x, y, z], charge);
        } else {
            self.with_operation(|op, run| {
                if let crate::operation::Operation::Conquest(fight) = op {
                    fight.shell_sections(run, Side::Ours, [x, y, z], charge.edge, &|at| {
                        charge.harm(charge.gap([x, y, z], at))
                    });
                }
            });
            self.blow(y, [x, z], charge);
            self.blast_hulls([x, y, z], charge.edge, charge.hull);
        }
        let [wide, deep, lip] = charge.pit;
        if y - self.grade(x, z) < 1.75 && self.land.as_ref().is_some_and(|land| land.digs(x, z)) {
            self.damage.dig_pit(Pit { x, z, radius: wide, depth: deep, lip, to: None });
        }
        self.stain(x, z, Stain::Scorch, wide * 0.9);
        self.loud([x, y, z]);
        let affect = |run: &mut Self| {
            // An army round is paid for by a manned hull already. Never hit its crew twice.
            if army.is_none() {
                run.feel_charge([x, y, z], charge);
            } else {
                run.shake = max(run.shake, charge.shake[0] * (1. - unit(run.near(x, z) / charge.shake[1])));
            }
        };
        affect(self);
        self.others_too(affect);
    }

    /// Everything within earshot hears it.
    pub(crate) fn loud(&mut self, at: [f64; 3]) {
        self.works.noises.push((at, HEARD));
    }

    /// What a charge does to a player near it, whoever called it.
    fn feel_charge(&mut self, [x, y, z]: [f64; 3], charge: &Charge) {
        let foot = self.feet();
        let off = hypot(&[self.near(x, z), vertical_gap(y, foot, foot + 1.77)]);
        self.shake = max(self.shake, charge.shake[0] * (1. - unit(off / charge.shake[1])));
        if self.gunner.is_some() {
            if off <= charge.edge {
                self.harm(Cause::Blast, x, z, charge.hurt(off));
            }
        } else if off < charge.push {
            let (near, gap) = (1. - off / charge.push, max(0.5, off));
            let [dx, dz] = [(self.player.x - x) / gap, (self.player.z - z) / gap];
            let speed = charge.shove[0] + charge.shove[1] * near;
            self.brunt.push(dx * speed, dz * speed);
            self.player.motion.thrown(charge.lift[0] + charge.lift[1] * near);
            let hurt = charge.hurt(off);
            if hurt > 0. {
                self.harm(Cause::Blast, x, z, hurt);
            }
        }
    }

    fn blow(&mut self, y: f64, [x, z]: [f64; 2], charge: &Charge) {
        for index in 0..self.host.len() {
            let foe = &self.host[index];
            if foe.phased() || foe.t < 0. || foe.kind == Kind::Bulwark || foe.ordeal.gone.is_some() {
                continue;
            }
            let [dx, dz] = [foe.x - x, foe.z - z];
            let foot = self.footing_of(index) + foe.ordeal.up();
            let rise = vertical_gap(y, foot, foot + height(foe.kind));
            let far = max(0., hypot(&[dx, dz, rise]) - girth(foe.kind) * 0.5);
            if far > charge.push {
                continue;
            }
            let (kind, stood) = (foe.kind, foe.hp > 0.);
            let harm = charge.harm(far);
            if kind == Kind::Nest {
                // It stands where it was dug, whatever becomes of it.
                self.pound(index, harm);
                continue;
            }
            if kind == Kind::Soldier {
                if harm > 0. {
                    self.splash_soldier(index, far, harm, Source::Strike);
                }
                continue;
            }
            let (near, flat) = (1. - far / charge.push, max(0.4, hypot(&[dx, dz])));
            let [a, b] = [0.8 + 0.4 * self.random.draw(), 0.8 + 0.4 * self.random.draw()];
            let speed = (charge.out[0] + charge.out[1] * near) / mass(kind) * a;
            let up = (charge.up[0] + charge.up[1] * near * near) * b;
            let push = [dx / flat * speed, up, dz / flat * speed];
            let spin = self.random.draw();
            let ordeal = &mut self.host[index].ordeal;
            if !stood {
                if ordeal.toss.is_none() {
                    ordeal.throw(push.map(|part| part * 0.75), spin * 6. - 3.);
                }
                continue;
            }
            ordeal.char = max(ordeal.char, min(1., unit(1.25 - far / charge.edge)));
            let spin = (if spin < 0.5 { -1. } else { 1. }) * (1.4 + 6. * (spin % 0.5)) * min(1., harm / 6.);
            ordeal.throw(push, spin);
            if harm == 0. {
                continue;
            }
            self.pound(index, harm);
            if far < charge.gone && self.host[index].hp <= 0. {
                self.leave(index, false);
            }
        }
    }

    /// Harm from a piece of ordnance to a creature that is not a soldier, reported and settled as the player's own.
    pub(crate) fn pound(&mut self, index: usize, harm: f64) {
        let foe = &self.host[index];
        if foe.hp <= 0. || harm <= 0. {
            return;
        }
        let at =
            [foe.x, foe.lift + foe.ordeal.up() + foe.size() * 0.78 - self.ground_dig(foe.x, foe.z, foe.lift), foe.z];
        self.lattice_hit(index, harm, at);
        self.hit = 1.;
        self.hit_kind = HitKind::Hit;
        if self.host[index].hp <= 0. {
            self.kill(index);
            self.hit_kind = HitKind::Kill;
        }
    }

    /// Nothing whole is left of it: torn apart, or burnt to ash where it stood.
    pub(crate) fn leave(&mut self, index: usize, ash: bool) {
        let (t, floor) = (self.t, self.footing_of(index));
        let foe = &mut self.host[index];
        if foe.ordeal.gone.is_some() {
            return;
        }
        let (at, size) = ([foe.x, floor + foe.ordeal.up() + foe.size() * 0.4, foe.z], foe.size());
        foe.ordeal.gone = Some((t, ash));
        foe.ordeal.toss = foe.ordeal.toss.filter(|_| !ash);
        self.happened(if ash { "ash" } else { "gore" }, at, [0., 1., 0.], "flesh", size);
    }

    /// Tells the page of something it draws and sounds: `what`, where, which way it went or faced, on what, how big.
    pub(crate) fn happened(&mut self, what: &'static str, at: [f64; 3], way: [f64; 3], on: &'static str, size: f64) {
        self.events.push(Event::Ordnance { what, at, way, on, size, born: self.t, vehicle: None });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Options, Profile};

    #[test]
    fn a_charge_has_limited_vertical_reach_for_players_and_nests() {
        let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
        let nest = run.spawn(Kind::Nest, 0., 0., 0.);
        run.host[nest].lift = 16.;
        run.player.motion.height = 16.;
        run.player.y = 17.6;
        let before = (run.host[nest].hp, run.player.hp);
        run.strike_charge([0., 0., 0.], &ARTILLERY, None);
        assert_eq!((run.host[nest].hp, run.player.hp), before);
        assert!(run.player.motion.grounded());
        run.strike_charge([0., 16., 0.], &ARTILLERY, None);
        assert_eq!(run.host[nest].hp, 0.);
        assert!(run.player.hp < before.1);
        assert!(!run.player.motion.grounded());
    }
}
