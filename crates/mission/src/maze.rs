//! The two transverse compartments. The room sends the same boxes it uses for movement, grenades,
//! fire and navigation to both the wrist map and the wreck renderer. All dimensions are metres.
mod grade;
pub use grade::deck;
pub(crate) use grade::incline;

use crate::destruction::Bounds;
use crate::json::Writer;
use crate::maths::{hypot, max};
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
    const fn bounds(self) -> Bounds {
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

/// Opposing hairpin turns in the power runs hide both the far side of the incline and each station.
/// Each archive wing forks around two cross walls and rejoins at a raised comms conduit.
pub const WALLS: &[Wall] = &[
    // The western pack alcove opens into the long return past the damaged barricade.
    rib(-7.45, 195.1, 203.92),
    spine(-7.45, -3.75, 198.5),
    rib(-13.55, 189.08, 198.6),
    spine(-17.65, -13.55, 198.6),
    rib(7.45, 189.08, 198.35),
    spine(3.75, 7.45, 196.4),
    rib(14.68, 194.4, 203.92),
    spine(14.68, 17.6, 194.4),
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
    spine(24.1, 29.85, 65.92),
    rib(-21., 62.08, 67.4),
    sill(-21., 70.0, 1.84, Structure::Climb),
    rib(-21., 72.6, 76.92),
    rib(21., 62.08, 67.4),
    sill(21., 70.0, 1.84, Structure::Climb),
    rib(21., 72.6, 76.92),
];

impl Run {
    /// Active barriers for bodies, pathfinding, shots and explosives. The serialized map
    /// retains the broken seal for debris, and renders the moving shutter independently.
    pub(crate) fn barriers(&self) -> impl Iterator<Item = Wall> + '_ {
        WALLS.iter().copied().filter(|wall| wall.present(self)).chain(self.contact_closed().then_some(SHUTTER))
    }

    pub(crate) fn write_walls(&self, out: &mut Writer<'_>) {
        let wreck = !self.outside()
            && !matches!(
                self.step,
                Step::Orbit | Step::Survey | Step::Crossing | Step::Title | Step::Account | Step::Meeting
            );
        out.open("walls", "[");
        if wreck {
            for &wall in WALLS {
                out.open("", "{");
                out.number("x", wall.x);
                out.number("z", wall.z);
                out.number("w", wall.w);
                out.number("d", wall.depth);
                out.number("high", wall.high);
                out.text("kind", wall.kind.name());
                out.number("broken", if wall.kind == Structure::Frag { self.breach_at.unwrap_or(-1.) } else { -1. });
                out.close("}");
            }
        }
        out.close("]");
        grade::write(out, wreck);
    }

    /// Height at a point or padded body, excluding the separate shoot-through cover panels.
    #[must_use]
    pub fn wall_at(&self, x: f64, z: f64, padding: f64) -> f64 {
        if z < 62. - padding || z > 284.18 + padding {
            return 0.;
        }
        if x.abs() < 3.45 - padding && ((z - 284.).abs() > 0.18 + padding || !self.contact_closed()) {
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
        let stop = from[2] + dir[2] * end;
        if from[2] < -48. && stop < -48. || self.profile.drill {
            return None;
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
        closest
    }

    /// Sweep the extended throwing hand before releasing. Otherwise a pilot pressed
    /// against the shutter could throw through a thinner door than their arm's reach.
    pub(crate) fn hand_clearance(&self, hand: [f64; 3], radius: f64) -> [f64; 3] {
        let eye = [self.player.x, self.player.y, self.player.z];
        let delta = [hand[0] - eye[0], hand[1] - eye[1], hand[2] - eye[2]];
        let mut reach = if self.profile.drill || self.outside() {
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
        if reach < 1. {
            [eye[0] + reach * delta[0], eye[1] + reach * delta[1], eye[2] + reach * delta[2]]
        } else {
            hand
        }
    }

    pub(crate) fn bounce_wall(&self, flying: &mut Frag) -> f64 {
        if self.wall_at(flying.x, flying.z, 0.08) == 0. {
            return 0.;
        }
        let mut impact = 0.;
        for wall in self.barriers() {
            impact = max(impact, wall.bounds().bounce(flying));
        }
        impact
    }

    /// A failed throw or spending the grenades in an earlier firefight cannot lock the expedition.
    /// The locker feeds a single replacement only while the pressure plate is intact.
    pub(crate) fn resupply_breach(&mut self) {
        if self.step == Step::Breach
            && self.breach_at.is_none()
            && self.frags == 0
            && !self.live_frag()
            && self.near(-17., 196.) < 3.65
        {
            self.frags = 1;
            self.sound("supply");
            self.com("Demolition locker. Frag replenished.".into(), 2.4, "Visor");
        }
    }

    /// Only an actual frag can shear the seam. Rounds, shockwaves and cells leave the weld intact.
    pub(crate) fn demolish(&mut self, flying: &Frag) {
        if self.step != Step::Breach || self.breach_at.is_some() {
            return;
        }
        let side = max(0., (flying.x - PLATE.x).abs() - PLATE.w * 0.5);
        let along = max(0., (flying.z - PLATE.z).abs() - PLATE.depth * 0.5);
        if hypot(&[side, along]) > 3.6 {
            return;
        }
        self.breach_at = Some(self.t);
        self.panned("rupture", self.pan(PLATE.x, PLATE.z));
        self.burst([PLATE.x + 0.64, 1.36, PLATE.z], "#f6bd62", 42, 6.5);
        self.burst([PLATE.x, 2.46, PLATE.z], "#90c3c9", 24, 3.5);
        self.com("Pressure seal open. Reach the west breaker.".into(), 2.9, "Visor");
    }
}
