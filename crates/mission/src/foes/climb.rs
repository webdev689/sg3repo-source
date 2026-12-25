//! How the Lattice and soldiers get over what stands in their way: they take hold of a lip as a pilot does, with the
//! same pull in the same time (`traversal.rs`), go on over its top and drop off its edge. A pilot up on something has
//! nowhere to stand that they cannot follow.

use super::navigation;
use crate::json::Writer;
use crate::land::{BODY, STEP};
use crate::maths::{hypot, max, min, mix};
use crate::parts::{Enemy, Status};
use crate::run::Run;
use crate::tables::Kind;
use crate::traversal::grip::{KNEES, RISE, Reach};
use crate::traversal::{GRAVITY, haul, pull};

/// How far off a lip one takes hold of it, metres.
const GRABS: f64 = 0.6;
/// Under somebody who is up on something, how far round to either side it feels for a lip, radians, and how near them
/// that is, metres.
const FEELS: [f64; 5] = [0., 0.5, -0.5, 1., -1.];
pub(super) const THERE: f64 = 3.;
/// How far off its top a body has left what it stood on, and how far over the ground whoever is up on something is.
const OFF: f64 = 0.1;
const UP: f64 = 0.5;
/// How fast it steps up on something low that it stands against, metres a second.
const STEPS: f64 = 2.5;
/// How far apart the places are that a way over things is judged at, metres.
const PACE: f64 = 0.4;

/// What has a body between two places to stand.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Climb {
    /// A pull up over a lip, and the seconds spent on it.
    Up { from: [f64; 3], to: [f64; 3], age: f64 },
    /// The drop off an edge, metres a second.
    Down(f64),
}

/// Where a pull has a body by now.
fn pulled(from: [f64; 3], to: [f64; 3], age: f64) -> [f64; 3] {
    let (high, takes) = pull(to[1] - from[1]);
    let [up, along] = haul(high, min(1., age / takes));
    [mix(from[0], to[0], along), mix(from[1], to[1], up), mix(from[2], to[2], along)]
}

impl Climb {
    /// How far through its pull it is, from nought to one, how high that is and which way it faces.
    pub(crate) fn write(self, out: &mut Writer<'_>) {
        let Self::Up { from, to, age } = self else { return };
        out.open("climb", "{");
        out.number("at", min(1., age / pull(to[1] - from[1]).1));
        out.number("rise", to[1] - from[1]);
        out.number("yaw", libm::atan2(to[0] - from[0], from[2] - to[2]));
        out.close("}");
    }
}

impl Run {
    /// Whether a body is up on something.
    pub(crate) fn perched(&self, foe: &Enemy) -> bool {
        foe.lift > self.footing(foe.x, foe.z) + OFF
    }

    /// The highest thing a body with its soles at `feet` can come to rest on here.
    pub(crate) fn under(&self, x: f64, z: f64, feet: f64) -> f64 {
        let ground = self.footing(x, z);
        let tops = [self.support_from(x, z, feet), self.surface(x, z, feet)];
        tops.into_iter().find(|&top| top > ground && top <= feet + STEP).unwrap_or(ground)
    }

    /// Whether open ground has room for one here.
    pub(super) fn clear(&self, x: f64, z: f64) -> bool {
        if self.land.is_some() || !self.outside() && z > -52.4 {
            navigation::free(self, x, z) && self.cover_at(x, z) == 0.
        } else {
            !self.apron_blocked(x, z, navigation::RADIUS) && self.cover_at(x, z) == 0.
        }
    }

    /// How high whoever is up on something, their soles at `feet`, stands once they have taken a step to here, or
    /// nothing where they cannot take it. Off the edge, or against something low, they are still as high as they
    /// were, and fall or step up from there.
    pub(crate) fn tread(&self, feet: f64, x: f64, z: f64) -> Option<f64> {
        let ground = self.footing(x, z);
        let top = max(ground, self.support_from(x, z, feet));
        if top > feet + STEP || self.land.as_ref().is_some_and(|land| !land.open(x, z)) {
            None
        } else if top >= feet - OFF {
            Some(min(top, feet))
        } else {
            (top > ground + OFF || self.clear(x, z)).then_some(feet)
        }
    }

    /// How high whoever it is after stands, where they are up on something over it. A hop does not bring them down.
    pub(crate) fn above(&self, foe: &Enemy) -> Option<f64> {
        let me = &self.player;
        if self.gunner.is_some() {
            return None;
        }
        let stand = self.under(me.x, me.z, me.motion.height);
        (stand > self.footing(me.x, me.z) + UP && stand > foe.lift + UP).then_some(stand)
    }

    /// Whether a body with its soles at `feet` can go straight to a place over whatever is in its way.
    pub(crate) fn over(&self, [x, z]: [f64; 2], mut feet: f64, [tx, tz]: [f64; 2]) -> bool {
        let paces = max(1., libm::ceil(hypot(&[tx - x, tz - z]) / PACE));
        let mut at = 1.;
        while at <= paces {
            let (x, z) = (x + (tx - x) * at / paces, z + (tz - z) * at / paces);
            let ground = self.footing(x, z);
            let top = max(ground, self.support_from(x, z, feet));
            if top > feet + RISE || self.land.as_ref().is_some_and(|land| !land.open(x, z)) {
                return false;
            }
            (feet, at) = (top, at + 1.);
        }
        true
    }

    /// Takes hold of a lip straight ahead: one as high as a pilot can, or over that up to where somebody stands. The
    /// lip they stand at is the first it reaches for, whatever is lower beside it.
    pub(crate) fn grabs(&self, foe: &mut Enemy, way: [f64; 2], stand: Option<f64>) -> bool {
        let span = max(1e-9, hypot(&way));
        let (at, feet, stands) = ([foe.x, foe.z], foe.lift, stand.unwrap_or(foe.lift));
        let (rise, head) = (stands - feet + RISE, max(feet + BODY, stands));
        let (knees, hulls) = (max(feet + KNEES, stands - UP), stand.is_some());
        let who = Reach { at, feet, far: GRABS, rise, head, knees, boots: false, hulls };
        let way = way.map(|part| part / span);
        let lip = self.lip(who, way, None);
        let Some(to) = lip.or_else(|| self.lip(Reach { knees: feet + KNEES, ..who }, way, None)) else { return false };
        foe.climb = Some(Climb::Up { from: [foe.x, foe.lift, foe.z], to, age: 0. });
        if foe.status == Status::Idle {
            (foe.status, foe.age) = (Status::Walk, 0.);
        }
        true
    }

    /// Takes hold of whatever is between it and somebody who stands `stand` high, `way` ahead.
    pub(crate) fn climbs_after(&self, foe: &mut Enemy, [dx, dz]: [f64; 2], stand: f64) -> bool {
        FEELS.iter().any(|&turn| {
            let (sin, cos) = (libm::sin(turn), libm::cos(turn));
            self.grabs(foe, [dx * cos - dz * sin, dx * sin + dz * cos], Some(stand))
        })
    }

    /// Takes hold of what a creature has come to, `far` from whom it is after: the face of what they are `up` on,
    /// `straight` ahead, or what its `way` goes over.
    pub(super) fn climbs(&self, foe: &mut Enemy, up: Option<f64>, far: f64, straight: [f64; 2], way: [f64; 2]) -> bool {
        // On its way round something it is not there yet.
        if let Some(stand) = up.filter(|_| far < THERE || self.land.is_some() && foe.course.straight())
            && self.climbs_after(foe, straight, stand)
        {
            return true;
        }
        let over = foe.course.over() || self.land.is_none() && self.perched(foe);
        over && self.grabs(foe, way, None)
    }

    /// The way out from under something with nothing below it, as a canopy is, whose top is no higher than `stand`:
    /// its lip is reached for from beside it.
    pub(crate) fn way_out(&self, foe: &Enemy, stand: f64) -> Option<[f64; 2]> {
        let land = self.land.as_ref()?;
        let mut parts = land.field.around(foe.x, foe.z, 0.);
        let part = parts.find(|part| part.base() > foe.lift + BODY && part.top() < stand + OFF)?;
        let (bounds, [cx, cz], [cos, sin]) = part.face();
        let (dx, dz) = (foe.x - cx, foe.z - cz);
        let (x, z) = (dx * cos - dz * sin, dz * cos + dx * sin);
        let (x, z) = if bounds.wx - x.abs() < bounds.wz - z.abs() {
            (libm::copysign(1., x), 0.)
        } else {
            (0., libm::copysign(1., z))
        };
        Some([x * cos + z * sin, z * cos - x * sin])
    }

    /// A tick of a pull, or of a fall. Whether that is all it does.
    pub(crate) fn scale(&self, foe: &mut Enemy, dt: f64) -> bool {
        let walks = matches!(foe.kind, Kind::Husk | Kind::Skitter | Kind::Soldier) && foe.flicker.is_none();
        if !walks || foe.t < 0. || foe.ordeal.aloft() {
            foe.climb = None;
            return false;
        }
        if let Some(Climb::Up { from, to, age }) = foe.climb {
            let [x, y, z] = pulled(from, to, age);
            // Whatever has moved it since has broken its hold, as a blow that kills it does.
            let holds = hypot(&[x - foe.x, y - foe.lift, z - foe.z]) < 0.05;
            if holds && foe.hp > 0. && self.can_perch(to) {
                [foe.x, foe.lift, foe.z] = pulled(from, to, age + dt);
                foe.climb = (age + dt < pull(to[1] - from[1]).1).then_some(Climb::Up { from, to, age: age + dt });
                return true;
            }
            foe.climb = Some(Climb::Down(0.));
        }
        if foe.climb.is_none() && !self.perched(foe) {
            return false;
        }
        let floor = self.under(foe.x, foe.z, foe.lift);
        if foe.lift <= floor + OFF {
            (foe.lift, foe.climb) = (min(floor, foe.lift + STEPS * dt), None);
            return false;
        }
        let speed = GRAVITY * dt + if let Some(Climb::Down(speed)) = foe.climb { speed } else { 0. };
        foe.lift = max(floor, foe.lift - speed * dt);
        foe.climb = (foe.lift > floor).then_some(Climb::Down(speed));
        true
    }
}
