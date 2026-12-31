//! What a creature goes through that a gun does not do to it: thrown through the air by a blast, set alight, and
//! burnt or torn until nothing is left. Only what a piece of ordnance touched carries any of it.

use super::blast::girth;
use crate::json::Writer;
use crate::maths::{hypot, max, min};
use crate::parts::Enemy;
use crate::run::Run;
use crate::squad::Cause;
use crate::tables::Kind;

/// The harm a burning creature takes each second.
pub(crate) const BURN: f64 = 1.;
/// How long one thrown and still alive takes to find its feet.
const DAZED: f64 = 0.55;
/// What burning does to a soldier a second, and the longest they go on once out of it.
const ABLAZE: f64 = 9.;
const STILL: f64 = 1.6;

/// Through the air: its speed, how high over the ground it is, and how it turns.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Toss {
    speed: [f64; 3],
    up: f64,
    spin: f64,
}

/// What strikes do to a commander's own soldier: a blast's push over the ground, metres a second, and harm from heat
/// that is not yet settled, where it came from and when some last was.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) struct Brunt {
    shove: [f64; 2],
    singed: f64,
    from: [f64; 2],
    told: f64,
    /// How long they themselves still burn.
    pub(super) alight: f64,
}
impl Brunt {
    pub(crate) fn push(&mut self, x: f64, z: f64) {
        self.shove = [self.shove[0] + x, self.shove[1] + z];
    }
    /// Heat, told a few times a second.
    pub(crate) fn singe(&mut self, harm: f64, from: [f64; 2]) {
        (self.singed, self.from) = (self.singed + harm, from);
    }
    /// Fuel that burns on them, or under them, sets them alight.
    pub(crate) fn light(&mut self, harm: f64, from: [f64; 2]) {
        self.singe(harm, from);
        self.alight = min(STILL, self.alight + 0.16);
    }
    /// What burns and bites them does too.
    pub(crate) fn catch_fire(&mut self) {
        self.alight = max(self.alight, 1.1);
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Ordeal {
    pub toss: Option<Toss>,
    /// How far over it leans, radians.
    pub tilt: f64,
    /// From sound to black.
    pub char: f64,
    /// The seconds it goes on burning.
    pub burn: f64,
    /// When nothing was left of it, and whether it was ash.
    pub gone: Option<(f64, bool)>,
    /// When a thrown one last found the ground.
    dazed: Option<f64>,
    /// Harm from heat not yet settled, when some last was, and the seat of whoever's fire it is.
    pub(crate) owed: f64,
    pub(crate) told: f64,
    pub(crate) by: super::fire::Source,
}

impl Ordeal {
    pub(crate) fn throw(&mut self, speed: [f64; 3], spin: f64) {
        let up = self.toss.map_or(0., |toss| toss.up);
        self.toss = Some(Toss { speed, up, spin });
    }

    /// Whether it is in the air, or no more.
    pub(crate) fn aloft(&self) -> bool {
        self.toss.is_some() || self.gone.is_some()
    }

    /// A round's knock on one already falling.
    pub(crate) fn knock(&mut self, [x, y, z]: [f64; 3], spin: f64) {
        let toss = self.toss.get_or_insert_default();
        toss.speed = [toss.speed[0] + x, max(toss.speed[1], y), toss.speed[2] + z];
        toss.spin = crate::maths::clamp(toss.spin + spin, -7., 7.);
    }

    /// Metres above the ground it was thrown from.
    #[must_use]
    pub fn up(&self) -> f64 {
        self.toss.map_or(0., |toss| toss.up)
    }

    /// How fast it goes for what has been done to it.
    pub(crate) fn pace(&self) -> f64 {
        if self.burn > 0. {
            0.86
        } else if self.dazed.is_some() {
            0.8
        } else {
            1.
        }
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        if *self == Self::default() {
            return;
        }
        out.open("ordeal", "{");
        self.by.write(out);
        for (key, value) in [("up", self.up()), ("tilt", self.tilt), ("char", self.char), ("burn", self.burn)] {
            out.number(key, value);
        }
        if let Some((at, ash)) = self.gone {
            out.number("gone", at);
            out.flag("ash", ash);
        }
        out.close("}");
    }
}

impl Run {
    /// Where the ground under a creature is, craters and all.
    pub(crate) fn footing_of(&self, index: usize) -> f64 {
        self.soles(&self.host[index])
    }

    /// Moves on what a creature is going through. Whether that is all it does this tick.
    pub(crate) fn undergo(&mut self, foe: &mut Enemy, dt: f64) -> bool {
        if foe.ordeal == Ordeal::default() {
            return false;
        }
        if foe.ordeal.gone.is_some() {
            return true;
        }
        if foe.ordeal.burn > 0. {
            self.smoulder(foe, dt);
        }
        if let Some(toss) = foe.ordeal.toss {
            self.fly(foe, toss, dt);
            return true;
        }
        if foe.hp <= 0. || foe.ordeal.dazed.is_some_and(|at| self.t - at < DAZED) {
            return true;
        }
        if foe.ordeal.burn > 0. && foe.kind == Kind::Skitter && foe.shrike.is_none() {
            self.run_wild(foe, dt);
            return true;
        }
        false
    }

    fn smoulder(&mut self, foe: &mut Enemy, dt: f64) {
        let dead = foe.hp <= 0.;
        foe.ordeal.burn = max(0., foe.ordeal.burn - dt);
        foe.ordeal.char = min(1., foe.ordeal.char + dt * if dead { 0.55 } else { 0.2 });
        if !dead {
            foe.ordeal.owed += BURN * dt;
        }
    }

    fn fly(&mut self, foe: &mut Enemy, mut toss: Toss, dt: f64) {
        // It comes down on whatever is under it: a crate's top, or the ground.
        let ground = |run: &Self, x, z, feet| {
            let y = run.under(x, z, feet);
            y - run.ground_dig(x, z, y)
        };
        let from = foe.lift - self.ground_dig(foe.x, foe.z, foe.lift);
        toss.speed[1] -= 16. * dt;
        let (x, z) = (foe.x + toss.speed[0] * dt, foe.z + toss.speed[2] * dt);
        let open = self.land.as_ref().is_some_and(|land| {
            land.open(x, z) && !land.field.blocked([x, from + toss.up + 0.4, z], girth(foe.kind), 0.9)
        });
        let mut height = from + toss.up;
        if open && ground(self, x, z, height) <= height + 0.6 {
            (foe.x, foe.z) = (x, z);
        } else {
            toss.speed[0] *= -0.25;
            toss.speed[2] *= -0.25;
        }
        foe.lift = self.under(foe.x, foe.z, height);
        height += toss.speed[1] * dt;
        foe.ordeal.tilt += toss.spin * dt;
        let floor = foe.lift - self.ground_dig(foe.x, foe.z, foe.lift);
        toss.up = max(0., height - floor);
        // Soil thrown up in its way lifts it. Only one coming down lands.
        if height <= floor && toss.speed[1] <= 0. {
            let fall = -toss.speed[1];
            if fall > 3.2 {
                toss.speed = [toss.speed[0] * 0.5, fall * 0.22, toss.speed[2] * 0.5];
                toss.spin *= 0.3;
                self.happened("thud", [foe.x, floor, foe.z], [0., 1., 0.], "soil", fall);
            } else {
                let drag = max(0., 1. - 7. * dt);
                toss.speed = [toss.speed[0] * drag, 0., toss.speed[2] * drag];
                if hypot(&[toss.speed[0], toss.speed[2]]) < 0.35 {
                    foe.ordeal.toss = None;
                    foe.ordeal.dazed = Some(self.t);
                    if foe.hp <= 0. {
                        return;
                    }
                    foe.ordeal.tilt = 0.;
                    return;
                }
            }
            if foe.hp <= 0. {
                foe.ordeal.tilt *= max(0., 1. - 9. * dt);
            }
        }
        if foe.hp > 0. {
            foe.ordeal.tilt *= max(0., 1. - 6. * dt);
        }
        foe.ordeal.toss = Some(toss);
    }

    /// A burning Skitterling runs anywhere but at you, and passes the fire on.
    fn run_wild(&mut self, foe: &mut Enemy, dt: f64) {
        let phase = f64::from(foe.id) * 2.39;
        let bearing = phase * 7. + 2.6 * libm::sin(self.t * 1.9 + phase * 5.) + 1.3 * libm::sin(self.t * 4.3 + phase);
        let step = self.pace(foe, true) * 1.45 * dt;
        let Some(land) = &self.land else { return };
        let perched = self.perched(foe);
        for turn in [0., 0.5, -0.5, 1.05, -1.05, 1.7, -1.7] {
            let (dx, dz) = (libm::sin(bearing + turn), libm::cos(bearing + turn));
            let (x, z) = (foe.x + dx * step, foe.z + dz * step);
            let lift = if perched {
                self.tread(foe.lift, x, z)
            } else {
                let free = land.free(foe.x + dx * step * 5., foe.z + dz * step * 5., girth(foe.kind));
                free.then(|| self.grade(x, z))
            };
            if let Some(lift) = lift {
                (foe.x, foe.z, foe.lift) = (x, z, lift);
                return;
            }
        }
    }

    /// A tick of what the player's own soldier has of it. They slide on a blast's push, which dies off faster on the
    /// ground than in the air.
    pub(crate) fn bear(&mut self, dt: f64) {
        if self.fallen() || self.dead {
            self.brunt.alight = 0.;
        } else if self.brunt.alight > 0. {
            self.brunt.alight = max(0., self.brunt.alight - dt);
            self.brunt.singe(ABLAZE * dt, [self.player.x, self.player.z]);
        }
        let Brunt { shove: [x, z], singed, from, told, .. } = self.brunt;
        if singed > 0. && self.t - told >= 0.25 {
            self.brunt.singed = 0.;
            // A hull burns once, however many of those in it the fire reaches.
            if !self.crew().any(|own| self.t - own.brunt.told < 0.25) {
                self.brunt.told = self.t;
                self.harm(Cause::Fire, from[0], from[1], singed);
            }
        }
        if hypot(&[x, z]) < 0.05 {
            self.brunt.shove = [0.; 2];
            return;
        }
        let me = self.player;
        if !me.motion.climbing() {
            self.bound(me.x + x * dt, me.z + z * dt);
        }
        let drag = libm::exp(-dt * if me.motion.grounded() { 6. } else { 0.8 });
        self.brunt.shove = [x * drag, z * drag];
    }
}
