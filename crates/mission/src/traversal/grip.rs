//! Hands reach the first exposed edge. Feet need room on its top and a clear path there.

use super::RADIUS;
use crate::Run;
use crate::destruction::Bounds;
use crate::land::{BODY, STEP};
use crate::maths::{clamp, ease, max, min};
use crate::maze::Wall;
use crate::passages;

const REACH: f64 = 1.55;
pub(crate) const RISE: f64 = 1.95;
/// How far over their feet a lip begins to be one.
pub(crate) const KNEES: f64 = 0.09;
// Leave both feet just inside the supporting face, clear of a taller adjoining panel.
const INSET: f64 = RADIUS + 0.01;

/// Whoever reaches for a lip, and how.
#[derive(Clone, Copy)]
pub(crate) struct Reach {
    pub(crate) at: [f64; 2],
    pub(crate) feet: f64,
    /// How far off a lip they can take hold of, and how high over their feet.
    pub(crate) far: f64,
    pub(crate) rise: f64,
    /// What begins above this is over their head, and no lip. What ends below the other is under their knees.
    pub(crate) head: f64,
    pub(crate) knees: f64,
    /// A pilot needs room for both boots. A creature holds on to a top of any width.
    pub(crate) boots: bool,
    /// Whether a vehicle's roof will do.
    pub(crate) hulls: bool,
}

/// A solid with a lip to reach for. One of the opening's lies along the map. One of a mission's own ground is turned
/// about its centre, by its axis.
#[derive(Clone, Copy)]
struct Solid {
    bounds: Bounds,
    turn: Option<([f64; 2], [f64; 2])>,
}

impl Solid {
    /// A direction, in the solid's frame.
    fn along(self, [x, z]: [f64; 2]) -> [f64; 2] {
        self.turn.map_or([x, z], |(_, [cos, sin])| [x * cos - z * sin, z * cos + x * sin])
    }
    fn inward(self, [x, z]: [f64; 2]) -> [f64; 2] {
        self.turn.map_or([x, z], |([cx, cz], _)| self.along([x - cx, z - cz]))
    }
    fn outward(self, [x, z]: [f64; 2]) -> [f64; 2] {
        self.turn.map_or([x, z], |([cx, cz], [cos, sin])| [cx + x * cos + z * sin, cz + z * cos - x * sin])
    }
}

impl Run {
    pub(crate) fn feet(&self) -> f64 {
        self.feet_of(&self.player)
    }

    /// Commanders sharing a column may stand on different decks or over different cuts in the soil.
    pub(crate) fn feet_of(&self, me: &crate::parts::Player) -> f64 {
        let feet = me.motion.height;
        if !self.outside() {
            return feet;
        }
        let depth = self.crater_depth(me.x, me.z);
        if depth == 0. {
            return feet;
        }
        let soil = self.land.as_ref().map_or(0., |land| land.bed(me.x, me.z));
        // A bridge or a shallow foundation covers a cut even during takeoff. In open soil keep the jump's gradual rise.
        if self.land.as_ref().is_some_and(|land| land.floor_at(me.x, me.z, feet, RADIUS) > soil + 0.05) {
            return feet;
        }
        feet - depth * (1. - ease((feet - soil) / 0.75))
    }

    /// The same headroom applies to a landing and to a jump passing through it.
    pub(super) fn flight_cap(&self, x: f64, z: f64) -> f64 {
        if self.stage.outside {
            f64::INFINITY
        } else if self.profile.drill {
            2.03
        } else {
            min(passages::section(z).map_or(2.03, |(_, _, height)| height + 1.54), self.lintel(x, z, RADIUS) - BODY)
        }
    }

    fn solids(&self, who: Reach) -> impl Iterator<Item = Solid> + '_ {
        let set =
            self.barriers().map(Wall::bounds).chain(self.damage.rails()).map(|bounds| Solid { bounds, turn: None });
        let hulls = self.vehicles.iter().filter(move |car| who.hulls && !car.overhead(who.at, who.feet)).map(|car| {
            let ([wx, high, wz], cos, sin) = (car.frame.size(), libm::cos(car.yaw), libm::sin(car.yaw));
            let bounds = Bounds { x: 0., z: 0., wx, wz, high: car.y + high };
            Solid { bounds, turn: Some(([car.x, car.z], [cos, -sin])) }
        });
        set.chain(hulls).chain(self.land.iter().flat_map(move |land| {
            // Anything a body beneath it could stand under is no lip.
            let near = land.field.band(who.at[0], who.at[1], who.far + 2. * RADIUS, who.knees, who.head);
            near.filter(move |part| !part.flight() && part.base() < who.head).map(|part| {
                let (bounds, centre, axis) = part.face();
                Solid { bounds, turn: Some((centre, axis)) }
            })
        }))
    }

    /// The pilot's own reach, this far. None in the drill, which has nothing to climb.
    fn hands(&self, far: f64) -> Option<Reach> {
        let me = self.player;
        let (at, feet) = ([me.x, me.z], self.feet());
        let (head, knees) = (max(me.motion.height + BODY, feet + RISE), feet + KNEES);
        let hulls = self.land.is_some();
        (!self.profile.drill).then_some(Reach { at, feet, far, rise: RISE, head, knees, boots: true, hulls })
    }

    /// An explicit jump uses movement first. A pilot standing still or looking ahead while moving obliquely
    /// can also reach straight ahead. Backing off an edge must never pull the pilot back onto it.
    pub(super) fn grip(&self, pressing: Option<[f64; 2]>) -> Option<[f64; 3]> {
        let hands = self.hands(REACH)?;
        let yaw = self.player.yaw;
        let facing = [libm::sin(yaw), -libm::cos(yaw)];
        if let Some(direction) = pressing {
            let along = facing[0] * direction[0] + facing[1] * direction[1];
            if along < 1. - 1e-9 {
                let grip = self.lip(hands, direction, None);
                if grip.is_some() || along < -1e-9 {
                    return grip;
                }
            }
        }
        self.lip(hands, facing, pressing)
    }

    /// In flight, only catch a nearby lip the pilot is pressing toward.
    pub(super) fn air_grip(&self, direction: [f64; 2]) -> Option<[f64; 3]> {
        self.lip(self.hands(0.79)?, direction, None)
    }

    /// Clip a horizontal ray against each live footprint. A thin or high first hit still blocks the search.
    pub(crate) fn lip(&self, who: Reach, [dx, dz]: [f64; 2], steering: Option<[f64; 2]>) -> Option<[f64; 3]> {
        if !dx.is_finite() || !dz.is_finite() {
            return None;
        }
        let ([ox, oz], feet) = (who.at, who.feet);
        let mut distance = who.far;
        let mut first = None;
        for turned in self.solids(who) {
            let (solid, [ox, oz], [dx, dz]) = (turned.bounds, turned.inward([ox, oz]), turned.along([dx, dz]));
            if solid.high <= who.knees
                || (solid.x - ox).abs() > solid.wx + distance
                || (solid.z - oz).abs() > solid.wz + distance
            {
                continue;
            }
            if let Some(hit) = solid.intercept([ox, 0., oz], [dx, 0., dz], distance)
                && (hit < distance || first.is_none_or(|other: Solid| solid.high > other.bounds.high))
            {
                distance = hit;
                first = Some(turned);
            }
        }
        // From here on in the frame of the solid whose lip it is.
        let turned = first?;
        let ([wx, wz], [ux, uz], face) = ([ox, oz], [dx, dz], turned.bounds);
        let ([ox, oz], [dx, dz]) = (turned.inward([ox, oz]), turned.along([dx, dz]));
        let y = face.high;
        // A rail can carry a boot lengthwise. Keep cables and small posts out of the
        // grab search, and the scripted wreck's two-boot clearance intact.
        let narrow = min(face.wx, face.wz) < if self.land.is_some() { 0.09 } else { INSET };
        if y - feet > who.rise || who.boots && (narrow || max(face.wx, face.wz) < INSET) {
            return None;
        }
        let (hit_x, hit_z) = (ox + dx * distance, oz + dz * distance);
        if let Some([mx, mz]) = steering.map(|way| turned.along(way)) {
            // Check the plane the look ray entered, before the foot inset moves the target.
            // A strafe parallel to that plane can still grab, even at a seam between panels.
            let leaving = |offset: f64, extent: f64, ray: f64, movement: f64| {
                offset.abs() >= extent - 1e-9 && offset * ray < -1e-9 && offset * movement > 1e-9
            };
            if leaving(hit_x - face.x, face.wx, dx, mx) || leaving(hit_z - face.z, face.wz, dz, mz) {
                return None;
            }
        }
        let room = [max(0., face.wx - INSET), max(0., face.wz - INSET)];
        let x = clamp(hit_x, face.x - room[0], face.x + room[0]);
        let z = clamp(hit_z, face.z - room[1], face.z + room[1]);
        let [tx, tz] = turned.outward([x, z]);
        let holds = if who.boots { self.can_plant([tx, y, tz]) } else { self.can_perch([tx, y, tz]) };
        if (x - ox) * dx + (z - oz) * dz <= 0. || !holds {
            // A creature goes on up to whatever stands on that.
            return if who.boots { None } else { self.lip(Reach { knees: y, ..who }, [ux, uz], None) };
        }
        // Sweep the entire body past corners. Contiguous pieces at the same height can share a seam. A creature
        // hauls itself up past whatever is lower than the lip.
        for solid in self.solids(who) {
            let mut other = solid.bounds;
            let [cx, cz] = turned.inward(solid.outward([other.x, other.z]));
            if other.high <= feet + KNEES
                || !who.boots && other.high <= y
                || other.high == y
                    && (face.x - cx).abs() <= face.wx + other.wx + 1e-9
                    && (face.z - cz).abs() <= face.wz + other.wz + 1e-9
            {
                continue;
            }
            let ([ox, oz], [x, z]) = (solid.inward([wx, wz]), solid.inward([tx, tz]));
            other.wx += RADIUS;
            other.wz += RADIUS;
            if other.intercept([ox, 0., oz], [x - ox, 0., z - oz], 1.).is_some() {
                return None;
            }
        }
        // The starting head height alone misses beams over the hands. Sweep the shoulder
        // space above the lip before committing, including the upper deck of a stairwell.
        if who.boots
            && let Some(land) = &self.land
            && !land.field.clear([wx, wz], [tx, tz], RADIUS, BODY, |_| y + 1e-6)
        {
            return None;
        }
        // The passage edges and ceiling are linear between stops. Check each bend crossed by the pull.
        let (ox, oz, x, z) = (wx, wz, tx, tz);
        for stop in passages::RUNS.iter().flat_map(|run| run.iter()).filter(|_| self.land.is_none()) {
            if min(oz, z) < stop.z && stop.z < max(oz, z) {
                let across = ox + (x - ox) * ((stop.z - oz) / (z - oz));
                if self.bounded(across, stop.z) != (across, stop.z) || y > self.flight_cap(across, stop.z) {
                    return None;
                }
            }
        }
        Some([x, y, z])
    }

    /// Recheck through the last contact frame. A destroyed support or newly closed route releases the grip.
    pub(super) fn can_plant(&self, [x, y, z]: [f64; 3]) -> bool {
        if let Some(land) = &self.land {
            // The footprint was inset in the solid's local axes. World-aligned corner
            // samples incorrectly disqualified angled walls, even those wider than a boot.
            return land.walk([self.player.x, self.player.z], x, z, y) == (x, z)
                && self.floor_from(x, z, y) <= y + 1e-6
                && self.support_from(x, z, y) <= y + 0.04
                && (self.surface(x, z, y) - y).abs() <= 0.04;
        }
        y <= self.flight_cap(x, z)
            && self.bounded(x, z) == (x, z)
            && self.floor_from(x, z, y) <= y
            && self.support_from(x, z, y) <= y + 0.04
            && (self.surface(x, z, y) - y).abs() <= 0.04
            && [-RADIUS, RADIUS].into_iter().all(|dx| {
                [-RADIUS, RADIUS].into_iter().all(|dz| {
                    (self.surface(x + dx, z + dz, y) - y).abs() <= 0.04 && y <= self.flight_cap(x + dx, z + dz)
                })
            })
    }
    /// The same for a creature or a soldier, who need no more under them than a pilot who lands on it, and who step
    /// up on anything low beside it.
    pub(crate) fn can_perch(&self, [x, y, z]: [f64; 3]) -> bool {
        let within = self.land.as_ref().map_or_else(|| self.bounded(x, z) == (x, z), |land| land.open(x, z));
        let top = max(self.footing(x, z), self.support_from(x, z, y));
        within && y <= self.flight_cap(x, z) && (y - 0.08..=y + STEP).contains(&top)
    }
}
