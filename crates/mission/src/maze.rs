//! The wreck's walls: the two transverse compartments, the turbine's well and its screens, the pressure shutter and the
//! islands in the passages' wide rooms (the ward, the specimen bank and the fallen cargo rack). The room sends the
//! same boxes it uses for movement, grenades, fire and navigation to both the wrist map and the wreck renderer. All
//! dimensions are metres.
pub(crate) mod breach;
mod grade;
pub use grade::deck;
pub(crate) use grade::incline;

use crate::destruction::Bounds;
use crate::frag::{RADIUS, wall};
use crate::json::Writer;
use crate::maths::{clamp, hypot, max};
use crate::parts::Frag;
use crate::{Run, Step};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Structure {
    Hull,
    Frag,
    Mantle,
    Climb,
}
impl Structure {
    const fn name(self) -> &'static str {
        match self {
            Self::Hull => "hull",
            Self::Frag => "frag",
            Self::Mantle => "mantle",
            Self::Climb => "climb",
        }
    }
}

/// A solid wall or usable sill. Width and depth are full extents centered on (x, z).
#[derive(Clone, Copy, Debug)]
pub struct Wall {
    pub x: f64,
    pub z: f64,
    pub w: f64,
    pub depth: f64,
    pub high: f64,
    pub kind: Structure,
}
impl Wall {
    pub(crate) const fn bounds(self) -> Bounds {
        Bounds { x: self.x, z: self.z, wx: self.w * 0.5, wz: self.depth * 0.5, high: self.high }
    }
    fn present(self, run: &Run) -> bool {
        self.kind != Structure::Frag || run.breach_at.is_none()
    }
}

const fn rib(x: f64, z0: f64, z1: f64) -> Wall {
    Wall { x, z: (z0 + z1) * 0.5, w: 0.82, depth: z1 - z0, high: 4.83, kind: Structure::Hull }
}
const fn spine(x0: f64, x1: f64, z: f64) -> Wall {
    Wall { x: (x0 + x1) * 0.5, z, w: x1 - x0, depth: 0.76, high: 4.83, kind: Structure::Hull }
}
const fn sill(x: f64, z: f64, high: f64, kind: Structure) -> Wall {
    Wall { x, z, w: 1.45, depth: 5.2, high, kind }
}
const PLATE: Wall = sill(-21., 196., 4.83, Structure::Frag);
// The opening pressure shutters have their own moving mesh and open exactly on the release cue.
const SHUTTER: Wall = Wall { x: 0., z: 284., w: 6.8, depth: 0.36, high: 4.83, kind: Structure::Hull };

// Like the pressure shutter, these have their own meshes. The intact weld spans the whole hall.
// The two banks stop short of the vent mouths, leaving a clear route along the central aisle.
pub(crate) const SEAL: Wall = Wall { z: 300., kind: Structure::Frag, ..SHUTTER };
pub(crate) const LOCKER: Wall = Wall { x: -1.65, z: 304., w: 0.91, depth: 0.5, high: 0.19, kind: Structure::Hull };
const WEST_BANK: Wall = Wall { x: -3.16, z: 294.2, w: 0.48, depth: 10., high: 3.3, kind: Structure::Hull };
pub(crate) const RACKS: [Wall; 2] = [WEST_BANK, Wall { x: 3.16, ..WEST_BANK }];

// The two safety screens stay up when the telescoping deck meets in the middle.
// A single removable solid seals the entire well until the travel limit clicks.
pub(crate) const BRIDGE_TIME: f64 = 1.6;
const WELL: Wall = Wall { x: 0., z: 196.5, w: 10., depth: 5., high: 2.4, kind: Structure::Hull };
const fn screen(z: f64) -> Wall {
    Wall { z, depth: 0.18, ..WELL }
}

// The treatment island, sealed specimen bank and fallen cargo rack leave a
// metre or more of shoulder clearance on either side of the marked path.
const WARD: Wall = Wall { x: -19.75, z: 384., w: 1.65, depth: 7., high: 5.83, kind: Structure::Hull };
const GLASS: Wall = Wall { x: 6., z: 143., w: 2.1, depth: 6.6, high: 6.83, kind: Structure::Hull };
const CARGO: Wall = Wall { x: -11.65, z: 9., w: 3.0, depth: 6.4, high: 7.42, kind: Structure::Hull };

/// A high western walk and a low return around the turbine meet at the two teaching gates.
/// Each archive wing forks around two cross walls and rejoins at a raised comms conduit.
pub const WALLS: &[Wall] = &[
    WARD,
    // The two observing stations split the raised galleries into a main path and a narrow return.
    Wall { x: -10.75, z: 364.5, w: 1.85, depth: 4.3, high: 4.8, kind: Structure::Hull },
    Wall { x: 5.15, z: 335., w: 1.85, depth: 4.3, high: 5.8, kind: Structure::Hull },
    GLASS,
    screen(194.),
    screen(199.),
    // Keep the intake, the exit and the west relay accessible around the cold well.
    rib(-13.55, 189.08, 194.),
    spine(-17.65, -13.55, 194.),
    rib(7.45, 189.08, 194.15),
    rib(14.68, 199., 203.92),
    spine(14.68, 17.6, 199.),
    // Equipment bays behind the breakers have covered approaches for the station patrols.
    spine(-24.65, -21., 192.42),
    spine(21., 24.65, 199.58),
    rib(-21., 189.08, 193.4),
    PLATE,
    rib(-21., 198.6, 203.92),
    rib(21., 189.08, 193.4),
    sill(21., 196.0, 1.27, Structure::Mantle),
    rib(21., 198.6, 203.92),
    // Split at the archive vestibules. Either perimeter passage meets a staggered
    // doorway on the crown, then a descent to the conduit and recorder annexes.
    rib(-7., 67.1, 72.75),
    spine(-7., -3.45, 67.1),
    spine(-10., -7., 70.0),
    rib(-14.8, 62.08, 68.6),
    rib(-16.4, 71.5, 76.92),
    spine(-18.15, -16.4, 71.5),
    rib(7., 67.1, 72.75),
    spine(3.45, 7., 72.75),
    spine(7., 10., 70.0),
    rib(16., 62.08, 68.6),
    spine(16., 18.15, 68.6),
    rib(14., 71.5, 76.92),
    spine(-29.85, -24.1, 74.08),
    spine(26.4, 29.85, 65.92),
    rib(-21., 62.08, 67.4),
    sill(-21., 70.0, 1.84, Structure::Climb),
    rib(-21., 72.6, 76.92),
    rib(21., 62.08, 67.4),
    sill(21., 70.0, 1.84, Structure::Climb),
    // A missing panel beside the eastern ledge opens directly onto the transfer rail.
    rib(21., 72.6, 73.1),
];

impl Run {
    pub(crate) fn has_rack(&self) -> bool {
        self.profile.intro.is_some()
            && !self.profile.practice
            && !self.profile.drill
            && matches!(
                self.step,
                Step::Search | Step::Breach | Step::Survivors | Step::Throw | Step::Inbound | Step::Heavy | Step::Vault
            )
    }

    pub(crate) fn rack_closed(&self) -> bool {
        self.step == Step::Search && self.has_rack() && self.rack_at.is_none()
    }

    fn west_sealed(&self) -> bool {
        self.step == Step::Breach && self.breach_at.is_none()
    }

    /// A support drop can still block the throw after the hand returns to idle.
    pub(crate) fn grenade_lesson(&self) -> Option<bool> {
        (self.rack_closed() || self.west_sealed()).then(|| self.can_frag())
    }

    pub(crate) fn bridge(&self) -> f64 {
        self.turbine_at.map_or(0., |started| ((self.t - started) / BRIDGE_TIME).clamp(0., 1.))
    }

    fn well(&self) -> Option<Wall> {
        (self.bridge() < 1.).then_some(WELL)
    }

    fn structure(&self) -> impl Iterator<Item = Wall> {
        WALLS.iter().copied().chain(self.well()).chain(self.fall_at.map(|_| CARGO))
    }

    /// Active barriers for bodies, pathfinding, shots and explosives. The serialized map
    /// retains the broken seal for debris, and renders the moving shutter independently.
    pub(crate) fn barriers(&self) -> impl Iterator<Item = Wall> + '_ {
        let walls = self
            .structure()
            .filter(|wall| wall.present(self))
            .chain(self.weld_pieces(false).map(|(wall, _)| wall))
            .chain(self.contact_closed().then_some(SHUTTER))
            .chain(self.rack_closed().then_some(SEAL))
            .chain(self.membranes())
            .chain(self.has_rack().then_some([LOCKER, RACKS[0], RACKS[1]]).into_iter().flatten())
            .take_while(|_| self.land.is_none());
        crate::destruction::Contacts(walls)
    }

    pub(crate) fn write_walls(&self, out: &mut Writer<'_>) {
        let wreck = !self.outside()
            && !matches!(
                self.step,
                Step::Orbit | Step::Survey | Step::Crossing | Step::Title | Step::Account | Step::Meeting
            );
        out.open("walls", "[");
        if wreck {
            for wall in self.structure() {
                out.open("", "{");
                out.number("x", wall.x);
                out.number("z", wall.z);
                out.number("w", wall.w);
                out.number("d", wall.depth);
                out.number("high", wall.high);
                if wall.x == WELL.x && wall.w == WELL.w {
                    out.flag("turbine", true);
                }
                out.text("kind", wall.kind.name());
                if wall.kind == Structure::Frag && self.breach_at.is_some() {
                    self.cuts[1].write(out);
                }
                out.number("broken", if wall.kind == Structure::Frag { self.breach_at.unwrap_or(-1.) } else { -1. });
                out.close("}");
            }
            self.write_remains(out);
        }
        out.close("]");
        grade::write(out, wreck);
    }

    /// Height at a point or padded body, excluding the separate shoot-through cover panels.
    #[must_use]
    pub fn wall_at(&self, x: f64, z: f64, padding: f64) -> f64 {
        let by_rack = (288. - padding..=305. + padding).contains(&z) && self.has_rack();
        let tissue = self.hollow.is_some() && (345. - padding..=418. + padding).contains(&z);
        if !by_rack
            && !tissue
            && ![
                (190., 203.),
                (62., 77.),
                (284., 284.),
                (380., 388.),
                (362., 367.),
                (332., 338.),
                (139., 147.),
                (5., 13.),
            ]
            .iter()
            .any(|&(lo, hi)| z >= lo - padding - 1. && z <= hi + padding + 1.)
        {
            return 0.;
        }
        if !by_rack
            && !tissue
            && (z - WELL.z).abs() > 2.59 + padding
            && x.abs() < 3.45 - padding
            && ((z - 284.).abs() > 0.18 + padding || !self.contact_closed())
        {
            return 0.;
        }
        let mut high = 0.;
        for wall in self.barriers() {
            if (x - wall.x).abs() <= wall.w * 0.5 + padding + 1e-9
                && (z - wall.z).abs() <= wall.depth * 0.5 + padding + 1e-9
            {
                high = max(high, wall.high);
            }
        }
        high
    }

    /// Distance along a ray or fraction of a segment to the nearest wall, sill or raised deck.
    #[must_use]
    pub fn wall_hit(&self, from: [f64; 3], dir: [f64; 3], end: f64) -> Option<f64> {
        if let Some(land) = &self.land {
            let solid = land.field.nearest(from, dir, end).map(|(_, length)| length);
            return self.hull_hit(from, dir, solid.unwrap_or(end)).or(solid);
        }
        let stop = from[2] + dir[2] * end;
        if from[2] < -48. && stop < -48. || self.profile.drill {
            return self.hull_hit(from, dir, end);
        }
        let mut closest = grade::intercept(from, dir, end);
        if let Some(t) = crate::passages::intercept(from, dir, closest.unwrap_or(end)) {
            closest = Some(t);
        }
        for wall in self.barriers() {
            if let Some(distance) = wall.bounds().intercept(from, dir, closest.unwrap_or(end)) {
                closest = Some(distance);
            }
        }
        self.lintel_hit(from, dir, closest.unwrap_or(end), 0.).or(closest)
    }

    /// Sweep the extended throwing hand before releasing. Otherwise a pilot pressed
    /// against the shutter could throw through a thinner door than their arm's reach.
    pub(crate) fn hand_clearance(&self, hand: [f64; 3], radius: f64) -> [f64; 3] {
        let eye = [self.player.x, self.player.y, self.player.z];
        let delta = [hand[0] - eye[0], hand[1] - eye[1], hand[2] - eye[2]];
        let mut reach = if self.land.is_some() {
            let span = max(hypot(&delta), 0.001);
            self.wall_hit(eye, delta, 1. + radius / span).map_or(1., |at| clamp(at - radius / span, 0., 1.))
        } else if self.profile.drill || self.outside() {
            1.
        } else {
            crate::passages::intercept(eye, delta, 1.).map_or(1., |at| {
                let extent = hypot(&delta);
                max(0., at - radius / max(extent, 0.001))
            })
        };
        for wall in self.barriers() {
            let mut bounds = wall.bounds();
            bounds.wx += radius;
            bounds.wz += radius;
            bounds.high += radius;
            if let Some(hit) = bounds.intercept(eye, delta, reach) {
                reach = hit;
            }
        }
        if self.land.is_none() && !self.outside() && !self.profile.drill {
            reach = self.lintel_hit(eye, delta, reach, radius).unwrap_or(reach);
        }
        if reach < 1. {
            [eye[0] + reach * delta[0], eye[1] + reach * delta[1], eye[2] + reach * delta[2]]
        } else {
            hand
        }
    }

    /// A frag's flight off the map's walls: the yard's fence outside, and inside the pressure gate, the narrow hull's
    /// ribs, the side bays' end walls, the passages' floors and roofs, the torn roof's end frames and the vault.
    pub(crate) fn frag_walls(&self, flying: &mut Frag, last_z: f64, impulse: &mut f64) {
        if let Some(land) = &self.land {
            *impulse = max(*impulse, flying.met(|at, speed| land.field.bounce(at, speed)));
            return;
        }
        if flying.out {
            wall(&mut flying.x, &mut flying.vx, -48.92, 48.92, impulse);
            wall(&mut flying.z, &mut flying.vz, -148.92, -85.08, impulse);
        } else {
            // The pressure gate, the shoulders of the narrow hull's ribs and the taller vault; the sealed boss room
            // lets nothing out.
            let blocked = last_z < -52.21 && (flying.x.abs() > 3.25 || flying.y > 4.15);
            let top = if self.step == Step::Boss {
                -52.45
            } else if blocked {
                -52.22
            } else {
                if self.profile.drill { 5.15 } else { 435.15 }
            };
            wall(&mut flying.z, &mut flying.vz, -79.76, top, impulse);
            let hall = flying.z >= -52.21;
            // A grenade crossing a side bay's end wall bounces there, instead of snapping into the gallery.
            if flying.x.abs() > 3.25
                && let Some((lo, hi)) = crate::route::bay(last_z)
            {
                wall(&mut flying.z, &mut flying.vz, lo, hi, impulse);
            }
            let width = if crate::route::bay(flying.z).is_some() {
                29.65
            } else if hall {
                3.25
            } else {
                8.15
            };
            if !self.profile.drill
                && let Some((_, _, height)) = crate::passages::section(flying.z)
            {
                *impulse = max(*impulse, crate::passages::bounce(flying, RADIUS));
                // A grenade above the roof's height bounces off the torn roof's end frames, not snapping under it.
                if crate::passages::torn(last_z)
                    && !crate::passages::torn(flying.z)
                    && flying.y > height + crate::passages::clearance(flying.z) - RADIUS
                {
                    let [north, south] = crate::passages::TORN;
                    wall(&mut flying.z, &mut flying.vz, north, south, impulse);
                }
                wall(
                    &mut flying.y,
                    &mut flying.vy,
                    f64::NEG_INFINITY,
                    height + crate::passages::clearance(flying.z) - RADIUS,
                    impulse,
                );
            } else {
                wall(&mut flying.x, &mut flying.vx, -width, width, impulse);
                wall(&mut flying.y, &mut flying.vy, f64::NEG_INFINITY, if hall { 4.15 } else { 9.05 }, impulse);
            }
        }
    }

    /// The ground under a frag: its height, its slope and whether the slope runs along the hull, as a passage's does.
    pub(crate) fn frag_ground(&self, flying: &Frag) -> (f64, f64, bool) {
        if self.land.is_some() {
            let floor = self.floor_from(flying.x, flying.z, flying.y);
            return (floor - self.ground_dig(flying.x, flying.z, floor), 0., false);
        }
        let ring = flying.out && hypot(&[flying.x, flying.z + 101.0]) < 1.83;
        let (ground, slope) = if flying.out {
            (if ring { 0.12 } else { -self.crater_depth(flying.x, flying.z) }, 0.)
        } else if self.profile.drill {
            (0., 0.)
        } else {
            crate::maze::incline(flying.x, flying.z)
        };
        let longitudinal = !flying.out && !self.profile.drill && crate::passages::section(flying.z).is_some();
        let slope = if longitudinal { crate::passages::slope(flying.z) } else { slope };
        (ground, slope, longitudinal)
    }

    // The west aisle is clear of the central turbine and the demolition wall. The relay
    // extends the vessel's link here, without requiring a trip through the well.
    pub(crate) fn in_relay(&self) -> bool {
        let [x, z] = crate::support::RELAY;
        self.step == Step::Breach && (-13. ..=-5.).contains(&self.player.x) && self.near(x, z) <= 6.5
    }

    pub(crate) fn bounce_wall(&self, flying: &mut Frag) -> f64 {
        if self.wall_at(flying.x, flying.z, RADIUS) == 0. && flying.y + RADIUS < self.lintel(flying.x, flying.z, RADIUS)
        {
            return 0.;
        }
        flying.met(|at, speed| {
            let knock = self.barriers().map(|wall| wall.bounds().bounce(at, speed)).fold(0., max);
            max(knock, self.bounce_lintel(at, speed))
        })
    }

    /// A failed throw or spending the grenades in an earlier firefight cannot lock the expedition.
    /// The locker feeds a single replacement only while the pressure plate is intact.
    pub(crate) fn resupply_breach(&mut self) {
        if self.frags != 0
            || self.live_frag()
            || self.hollow.is_some_and(|story| story.beat != crate::hollow::Beat::Locker)
        {
            return;
        }
        if self.rack_closed() && self.near(LOCKER.x, LOCKER.z) < 3.65 {
            self.frags = 1;
            self.panned("supply", self.pan(LOCKER.x, LOCKER.z));
            self.com("Frag loaded. Throw at the fractured seal.".into(), 2.8, "Visor");
        } else if self.west_sealed() && self.near(-17., 196.) < 3.65 {
            self.frags = 1;
            self.sound("supply");
            self.com("Demolition locker. Frag replenished.".into(), 2.4, "Visor");
        }
    }

    /// Only an actual frag can shear the seam. Rounds, shockwaves and cells leave the weld intact.
    pub(crate) fn demolish(&mut self, flying: &Frag) {
        // A point-blank throw can rebound over four metres before its fuse runs down.
        // The fractured weld yields to the whole frag radius. The west plate is reinforced.
        let (plate, radius) = if self.rack_closed() {
            (SEAL, 4.8)
        } else if self.west_sealed() {
            (PLATE, 3.6)
        } else {
            return;
        };
        let side = max(0., (flying.x - plate.x).abs() - plate.w * 0.5);
        let along = max(0., (flying.z - plate.z).abs() - plate.depth * 0.5);
        if hypot(&[side, along]) > radius {
            return;
        }
        let offset = self.shear(plate, flying);
        self.panned("rupture", self.pan(plate.x, plate.z));
        if self.rack_closed() {
            self.rack_at = Some(self.t);
            self.burst([SEAL.x + offset, 1.36, SEAL.z + 0.2], "#f6bd62", 42, 6.5);
            self.burst([SEAL.x + offset, 2.46, SEAL.z], "#90c3c9", 24, 3.5);
            self.note = None;
            if let Some(intro) = &mut self.profile.intro {
                intro.intake_open = true;
                self.hollow = None;
                // The ward and aperture no longer respawn. The vent runners must keep the
                // same reward slots whether we cross here or return from a checkpoint.
                self.loot.recount(self.n);
                self.checkpoint(Step::Search);
            }
            return;
        }
        self.breach_at = Some(self.t);
        self.burst([PLATE.x + 0.64, 1.36, PLATE.z + offset], "#f6bd62", 42, 6.5);
        self.burst([PLATE.x, 2.46, PLATE.z + offset], "#90c3c9", 24, 3.5);
        self.com("Pressure seal open. Reach the west breaker.".into(), 2.9, "Visor");
    }
}
