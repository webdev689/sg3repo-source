//! The salvage barricades use the Panther range's separate bearing, panel, scar and excavation rules.
//! Only gameplay geometry enters the fingerprint. The renderer reconstructs flying chips from the hit.
use crate::frag::RADIUS as GRENADE;
use crate::json::Writer;
use crate::maths::{clamp, hypot, max, min};
use crate::parts::{Enemy, Frag};
use crate::run::Run;
use alloc::{vec, vec::Vec};

pub(crate) mod collapse;
pub mod field;
pub const BLAST_RADIUS: f64 = 4.3;
pub const SMASH_RADIUS: f64 = 0.9;
fn blast_force(distance: f64, radius: f64) -> u8 {
    if radius > 1. && distance > radius * 0.72 { 2 } else { 4 }
}
fn failed(left: Panel, right: Panel) -> bool {
    left.hp == 0 && right.hp == 0
}
impl Panel {
    fn strike(&mut self, force: u8, t: f64, dir: [f64; 2], height: f64, high: f64) {
        self.hp = self.hp.saturating_sub(force);
        self.at = t;
        self.dx = dir[0];
        self.dz = dir[1];
        self.scar = clamp(height, 0.08, high - 0.05);
    }
}

// Longitudinal bulkheads protect the hangars. The yard's centre and flank panels screen the relay lanes.
const ROWS: [(f64, f64); 14] = [
    (-10., 196.0),
    (10., 196.0),
    (-10., 70.0),
    (10., 70.0),
    (-7., -96.),
    (7., -96.),
    (-16., -108.),
    (16., -108.),
    (-26., -119.),
    (26., -119.),
    (-8., -109.),
    (8., -109.),
    (-31., -104.),
    (29., -122.),
];
const COUNT: usize = ROWS.len() * 4;
/// The most small craters, a grenade's or a round's, that the ground keeps.
const HOLD: usize = 24;
/// The most it keeps in all once a mission's strikes dig it too.
const DUG: usize = 96;

#[derive(Clone, Copy, Debug, PartialEq)]
struct Panel {
    hp: u8,
    at: f64,
    dx: f64,
    dz: f64,
    scar: f64,
}
const SOUND: Panel = Panel { hp: 4, at: -1., dx: 0., dz: 0., scar: 0. };

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Bounds {
    pub(crate) x: f64,
    pub(crate) z: f64,
    pub(crate) wx: f64,
    pub(crate) wz: f64,
    pub(crate) high: f64,
}
impl Bounds {
    pub(crate) fn bounce(self, at: &mut [f64; 3], speed: &mut [f64; 3]) -> f64 {
        let [x, y, z] = *at;
        let ax = self.wx + GRENADE - (x - self.x).abs();
        let az = self.wz + GRENADE - (z - self.z).abs();
        let ay = self.high + GRENADE - y;
        if ax <= 0. || az <= 0. || ay <= 0. {
            return 0.;
        }
        let (axis, offset) = if ay < ax && ay < az {
            (1, ay)
        } else if ax < az {
            (0, if x < self.x { -ax } else { ax })
        } else {
            (2, if z < self.z { -az } else { az })
        };
        at[axis] += offset;
        if speed[axis] * offset < 0. {
            let impact = speed[axis].abs();
            speed[axis] *= -0.48;
            return impact;
        }
        0.
    }
    fn at(id: usize) -> Self {
        let (x, z) = ROWS[id / 4];
        let j = (id % 4) as u8;
        let shift = (f64::from(j) - 1.5) * 0.96;
        let high = if j == 0 || j == 3 { 1.8 } else { 1.2 };
        if z < -85. {
            Self { x: x + shift, z, wx: 0.48, wz: 0.34, high }
        } else {
            Self { x, z: z + shift, wx: 0.34, wz: 0.48, high }
        }
    }
    pub(crate) fn contains(self, x: f64, z: f64) -> bool {
        (self.x - x).abs() <= self.wx + 1e-9 && (self.z - z).abs() <= self.wz + 1e-9
    }
    // Clip the shot segment against each pair of planes. A hole left by a shot is a real clear sightline.
    pub(crate) fn intercept(self, from: [f64; 3], dir: [f64; 3], mut end: f64) -> Option<f64> {
        let mut start = 0.001;
        let centres = [self.x, self.high * 0.5, self.z];
        let extents = [self.wx, self.high * 0.5, self.wz];
        for k in 0..3 {
            let offset = centres[k] - from[k];
            if dir[k].abs() < 1e-9 {
                if offset.abs() > extents[k] {
                    return None;
                }
            } else {
                let a = (offset - extents[k]) / dir[k];
                let b = (offset + extents[k]) / dir[k];
                start = max(start, min(a, b));
                end = min(end, max(a, b));
                if end < start {
                    return None;
                }
            }
        }
        Some(start)
    }
}
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Pit {
    pub(crate) x: f64,
    pub(crate) z: f64,
    pub(crate) radius: f64,
    pub(crate) depth: f64,
    /// How high the soil a big blast threw out stands round it.
    pub(crate) lip: f64,
    /// The other end of a furrow.
    pub(crate) to: Option<[f64; 2]>,
}
impl Pit {
    /// A crater of the old, small kind, all within its radius.
    const fn small(x: f64, z: f64, radius: f64, depth: f64) -> Self {
        Self { x, z, radius, depth, lip: 0., to: None }
    }
    /// How far a point is from it.
    fn off(&self, x: f64, z: f64) -> f64 {
        let (mut cx, mut cz) = (self.x, self.z);
        if let Some([tx, tz]) = self.to {
            let (dx, dz) = (tx - cx, tz - cz);
            let part = crate::maths::unit(((x - cx) * dx + (z - cz) * dz) / max(1e-9, dx * dx + dz * dz));
            (cx, cz) = (cx + dx * part, cz + dz * part);
        }
        hypot(&[x - cx, z - cz])
    }
    /// How far it lowers the ground at a point, and how far its lip raises it.
    fn cut(&self, x: f64, z: f64) -> [f64; 2] {
        let out = self.off(x, z) / self.radius;
        let rim = (out - 0.86) / 0.44;
        let lip = if (0. ..1.).contains(&rim) { rim * (1. - rim) * 4. } else { 0. };
        [self.depth * max(0., 1. - out * out), self.lip * lip * lip]
    }
    /// How far from its middle it changes the ground.
    pub(crate) fn reach(&self) -> f64 {
        let half = self.to.map_or(0., |[x, z]| hypot(&[x - self.x, z - self.z]));
        self.radius * if self.lip > 0. { 1.3 } else { 1. } + half
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct Damage {
    /// The opening's, by their place in `ROWS`. None on a mission's own ground.
    panels: Vec<Panel>,
    craters: Vec<Pit>,
}
impl Default for Damage {
    fn default() -> Self {
        Self { panels: vec![SOUND; COUNT], craters: Vec::new() }
    }
}
impl Damage {
    /// Ground with none of the opening's panels on it.
    pub(crate) const fn bare() -> Self {
        Self { panels: Vec::new(), craters: Vec::new() }
    }
    /// Excavation footprints for invalidating navigation. Only `Run::crater_depth` samples the resulting grade.
    pub(crate) fn craters(&self) -> &[Pit] {
        &self.craters
    }

    /// Only intact panels block a path. The steering grid is rebuilt after this tick's impacts.
    pub(crate) fn rails(&self) -> impl Iterator<Item = Bounds> + '_ {
        self.panels.iter().enumerate().filter(|(_, panel)| panel.hp > 0).map(|(id, _)| Bounds::at(id))
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        out.open("cover", "[");
        for (id, panel) in self.panels.iter().enumerate() {
            let b = Bounds::at(id);
            out.open("", "{");
            out.number("x", b.x);
            out.number("z", b.z);
            out.number("high", b.high);
            out.flag("side", b.wz > b.wx);
            out.whole("hp", u32::from(panel.hp));
            out.number("at", panel.at);
            out.number("dx", panel.dx);
            out.number("dz", panel.dz);
            out.number("scar", panel.scar);
            out.close("}");
        }
        out.close("]");
        out.open("craters", "[");
        for pit in &self.craters {
            out.open("", "{");
            out.number("x", pit.x);
            out.number("z", pit.z);
            out.number("radius", pit.radius);
            out.number("depth", pit.depth);
            if pit.lip > 0. {
                out.number("lip", pit.lip);
            }
            if let Some([x, z]) = pit.to {
                out.number("tx", x);
                out.number("tz", z);
            }
            out.close("}");
        }
        out.close("]");
    }
    pub(crate) fn dug(&self, x: f64, z: f64) -> f64 {
        let (mut depth, mut lip) = (0., 0.);
        for pit in &self.craters {
            if pit.lip > 0. {
                if pit.off(x, z) < pit.radius * 1.3 {
                    let [cut, rim] = pit.cut(x, z);
                    (depth, lip) = (max(depth, cut), max(lip, rim));
                }
                continue;
            }
            let dx = x - pit.x;
            let dz = z - pit.z;
            let slope = max(0., 1. - (dx * dx + dz * dz) / (pit.radius * pit.radius));
            depth = max(depth, pit.depth * slope * slope);
        }
        // A lip gives way where another crater cuts into it.
        if lip > 0. { depth - lip * max(0., 1. - depth / 0.3) } else { depth }
    }
    /// A hole from the sky, or a furrow. One dug again in its own place only deepens. Once there are as many as the
    /// ground keeps, the smallest fills in, and of those the oldest.
    pub(crate) fn dig_pit(&mut self, pit: Pit) {
        let same = |cut: &Pit| cut.to == pit.to && hypot(&[cut.x - pit.x, cut.z - pit.z]) < 0.35 && cut.lip > 0.;
        if let Some(cut) = self.craters.iter_mut().find(|cut| same(cut)) {
            cut.depth = max(cut.depth, pit.depth);
            cut.radius = max(cut.radius, pit.radius);
        } else {
            if self.craters.len() >= DUG {
                let least = (0..DUG).min_by(|&a, &b| self.craters[a].radius.total_cmp(&self.craters[b].radius));
                self.craters.remove(least.unwrap_or(0));
            }
            self.craters.push(pit);
        }
    }
    pub(crate) fn nearest(&self, from: [f64; 3], dir: [f64; 3], mut end: f64) -> Option<(usize, f64)> {
        let mut hit = None;
        for (id, panel) in self.panels.iter().enumerate() {
            if panel.hp > 0
                && let Some(distance) = Bounds::at(id).intercept(from, dir, end)
            {
                end = distance;
                hit = Some((id, distance));
            }
        }
        hit
    }
}

fn dig(cuts: &mut Vec<Pit>, x: f64, z: f64, y: f64, scale: f64) {
    let strength = clamp(1. - max(0., y) * 0.45, 0.25, 1.);
    let pit = Pit::small(x, z, (1.55 + 1.05 * strength) * scale, 0.36 * strength * scale);

    if let Some(previous) = cuts.iter_mut().find(|cut| hypot(&[cut.x - x, cut.z - z]) < 0.35) {
        if previous.depth < pit.depth {
            *previous = pit;
        }
    } else if cuts.len() < DUG && cuts.iter().filter(|cut| cut.lip <= 0.).count() < HOLD {
        cuts.push(pit);
    }
}

impl Run {
    /// The same live footprints used for bullets and blast occlusion. Expand by the
    /// soldier's radius so a diagonal step cannot put a shoulder through a panel.
    pub(crate) fn apron_blocked(&self, x: f64, z: f64, radius: f64) -> bool {
        self.damage.rails().any(|b| b.z < -85. && (x - b.x).abs() < b.wx + radius && (z - b.z).abs() < b.wz + radius)
            || self.vehicles.iter().any(|car| car.covers(x, z, radius))
    }

    /// Vertical cover at the sample, measured from grade. A moving body samples its own footprint.
    #[must_use]
    pub fn cover_at(&self, x: f64, z: f64) -> f64 {
        let mut height = 0.;
        if self.damage.panels.is_empty() {
            return height;
        }
        for (row, (cx, cz)) in ROWS.iter().enumerate() {
            if (x - cx).abs() > 1.93 || (z - cz).abs() > 1.93 {
                continue;
            }
            for id in row * 4..row * 4 + 4 {
                let b = Bounds::at(id);
                if self.damage.panels[id].hp > 0 && b.contains(x, z) {
                    height = max(height, b.high);
                }
            }
        }
        height
    }
    /// How far the ground is dug out here, or how far a lip stands over it, as less than nothing.
    #[must_use]
    pub fn crater_depth(&self, x: f64, z: f64) -> f64 {
        self.damage.dug(x, z)
    }
    /// An excavation changes the soil below a building or a bridge, never a deck standing above it.
    pub(crate) fn ground_dig(&self, x: f64, z: f64, feet: f64) -> f64 {
        if self.land.as_ref().is_some_and(|land| feet > land.bed(x, z) + 0.05) { 0. } else { self.crater_depth(x, z) }
    }
    /// How high a creature's feet are, down in a crater or not.
    pub(crate) fn soles(&self, foe: &Enemy) -> f64 {
        foe.lift - self.ground_dig(foe.x, foe.z, foe.lift)
    }
    // A shot looking down into a pit can travel past the original plane. Step to the first
    // rising rim before refining the hit so we never jump to a deeper pit behind it.
    pub(crate) fn soil_range(&self, [x, y, z]: [f64; 3], [dx, dy, dz]: [f64; 3]) -> f64 {
        if let Some(land) = &self.land {
            return self.land_range(land, [x, y, z], [dx, dy, dz]);
        }
        if dy >= -0.01 {
            return f64::INFINITY;
        }
        let mut near = y / -dy;
        let clear = |distance: f64| self.crater_depth(x + distance * dx, z + distance * dz);
        if near >= 60. || clear(near) == 0. {
            return near;
        }
        let mut far = near;
        while far < 60. && y + far * dy + clear(far) > 0. {
            near = far;
            far += 0.1;
        }
        for _ in 0..10 {
            let mid = (near + far) * 0.5;
            if y + mid * dy + clear(mid) > 0. {
                near = mid;
            } else {
                far = mid;
            }
        }
        far
    }
    fn strike_panel(&mut self, id: usize, force: u8, dir: [f64; 2], height: f64) {
        let b = Bounds::at(id);
        let panel = &mut self.damage.panels[id];
        if panel.hp == 0 {
            return;
        }
        panel.strike(force, self.t, dir, height, b.high);
        let broken = panel.hp == 0;
        let scar = panel.scar;
        self.splinter([b.x, scar, b.z], broken);
    }
    /// What is seen and heard of a solid struck, and of one broken.
    pub(crate) fn splinter(&mut self, [x, y, z]: [f64; 3], broken: bool) {
        self.burst([x, y, z], "#ffb955", if broken { 12 } else { 4 }, if broken { 4.3 } else { 2.6 });
        self.sound_at(if broken { "crack" } else { "ricochet" }, x, z);
    }
    fn supports(&mut self) {
        for row in 0..self.damage.panels.len() / 4 {
            let i = row * 4;
            if failed(self.damage.panels[i], self.damage.panels[i + 3]) {
                for id in [i + 1, i + 2] {
                    self.strike_panel(id, 4, [0., 0.], 0.25);
                }
            }
        }
    }
    pub(crate) fn shoot_cover(&mut self, from: [f64; 3], dir: [f64; 3], end: f64, force: u8) -> Option<[f64; 3]> {
        if self.land.is_some() {
            let barrier = self.barrier_hit(from, dir, end);
            if let Some(hit) = self.shoot_land(from, dir, barrier.map_or(end, |(_, at)| at), force) {
                return Some(hit);
            }
            let (index, at) = barrier?;
            self.hit_barrier(index, force);
            return Some(core::array::from_fn(|i| from[i] + at * dir[i]));
        }
        let (id, distance) = self.damage.nearest(from, dir, end)?;
        let hit = [from[0] + distance * dir[0], from[1] + distance * dir[1], from[2] + distance * dir[2]];
        self.strike_panel(id, force, [dir[0], dir[2]], hit[1]);
        self.supports();
        Some(hit)
    }
    pub(crate) fn smash_cover(&mut self, x: f64, z: f64) {
        self.shatter(x, z, 1.1, SMASH_RADIUS);
    }
    fn shatter(&mut self, x: f64, z: f64, y: f64, radius: f64) {
        if self.land.is_some() {
            self.blast_works([x, y, z], radius);
            return self.blast_land([x, y, z], radius);
        }
        for id in 0..COUNT {
            let b = Bounds::at(id);
            if self.damage.panels[id].hp == 0 || (b.x - x).abs() > radius || (b.z - z).abs() > radius {
                continue;
            }
            let distance = hypot(&[b.x - x, b.z - z, max(0., y - b.high)]);
            let line = [b.x - x, b.high * 0.5 - y, b.z - z];
            if distance > radius || self.wall_hit([x, y, z], line, 1.).is_some() {
                continue;
            }
            let n = max(0.01, distance);
            self.strike_panel(id, blast_force(distance, radius), [(b.x - x) / n, (b.z - z) / n], y);
        }
        self.supports();
    }
    pub(crate) fn blast_cover(&mut self, x: f64, z: f64, y: f64) {
        self.shatter(x, z, y, BLAST_RADIUS);
        self.pummel([x, y, z], collapse::FRAG);
        self.excavate(x, z, y, 1.);
    }
    pub(crate) fn strike_ground(&mut self, x: f64, z: f64, radius: f64) {
        let y = self.grade(x, z);
        self.shatter(x, z, y, radius);
        self.pummel([x, y, z], collapse::KINETIC);
        self.excavate(x, z, y, 1.55);
    }
    fn excavate(&mut self, x: f64, z: f64, y: f64, scale: f64) {
        if let Some(land) = &self.land {
            let y = y - land.height(x, z);
            if y < 1.75 && land.digs(x, z) {
                dig(&mut self.damage.craters, x, z, y, scale);
            }
            return;
        }
        // Never undermine the induction pad or the exit. Overlapping cuts meet at the deeper surface.
        if z < -89. && y < 1.75 && hypot(&[x, z + 101.]) > 5.2 {
            dig(&mut self.damage.craters, x, z, y, scale);
        }
    }
    // Sweep each 5 ms grenade substep, reflecting only the velocity component into a face.
    pub(crate) fn bounce_panel(&self, flying: &mut Frag) -> f64 {
        flying.met(|at, speed| {
            let standing = self.damage.panels.iter().enumerate().filter(|(_, panel)| panel.hp > 0);
            standing.map(|(id, _)| Bounds::at(id).bounce(at, speed)).fold(0., max)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::Pit;
    use crate::tables::Step;
    use crate::{Profile, Run};

    fn new_run() -> Run {
        Run::new(Profile::new_file(), None, crate::Options::default(), 17)
    }

    #[test]
    fn a_rail_stops_a_round_until_shot_through_and_clears_only_its_own_width() {
        let mut run = new_run();
        let start = [0., 1., 195.52];
        let dir = [1., 0., 0.];
        let before = run.fingerprint();
        assert!(run.shoot_cover(start, dir, 9., 2).is_none());
        assert_eq!(before, run.fingerprint());
        let point = run.shoot_cover(start, dir, 20., 2).unwrap();
        assert!((point[0] - 9.66).abs() < 1e-8);
        assert_ne!(before, run.fingerprint());
        assert!(run.cover_at(10., 195.52) > 1.);
        assert!(run.shoot_cover(start, dir, 20., 2).is_some());
        assert_eq!(run.cover_at(10., 195.52), 0.);
        assert!(run.shoot_cover(start, dir, 20., 1).is_none());
        assert!(run.cover_at(10., 196.48) > 0.);
        run.start(Step::Breach);
        assert!(run.cover_at(10., 195.52) > 0.);
    }
    #[test]
    fn destroying_both_bearings_drops_the_suspended_panels() {
        let mut run = new_run();
        for z in [194.56, 197.44] {
            run.shoot_cover([0., 1.62, z], [1., 0., 0.], 22., 4).unwrap();
            assert_eq!(run.cover_at(10., z), 0.);
        }
        assert_eq!(run.cover_at(10., 196.0), 0.);
        assert!(run.cover_at(-10., 196.0) > 0.);
    }
    #[test]
    fn blast_pressure_cuts_the_apron_and_cannot_undermine_the_receiver() {
        let mut run = new_run();
        run.blast_cover(0., -101., 0.);
        assert_eq!(run.crater_depth(0., -101.), 0.);
        for _ in 0..10 {
            run.blast_cover(16., -108., 0.);
        }
        assert_eq!(run.damage.craters.len(), 1);
        assert_eq!(run.crater_depth(16., -108.), 0.36);
        assert_eq!(run.crater_depth(16., -104.), 0.);
        let range = run.soil_range([16., 1.64, -106.], [0., -1., -1.]);
        assert!((range - 2.).abs() < 0.0002);
        assert_eq!(run.soil_range([0., 1.64, -99.], [0., -1., -1.]), 1.64);
        assert_eq!(run.cover_at(16., -108.), 0.);
    }
    #[test]
    fn grenades_still_dig_where_strikes_have() {
        let mut run = new_run();
        for n in 0..30 {
            run.damage.dig_pit(Pit { x: f64::from(n) * 20., z: 0., radius: 4., depth: 1., lip: 0.3, to: None });
        }
        for n in 0..30 {
            super::dig(&mut run.damage.craters, f64::from(n) * 20., 50., 0., 1.);
        }
        assert_eq!(run.damage.craters.iter().filter(|cut| cut.lip <= 0.).count(), super::HOLD);
        for n in 0..90 {
            run.damage.dig_pit(Pit { x: f64::from(n) * 20., z: 90., radius: 4., depth: 1., lip: 0.3, to: None });
        }
        super::dig(&mut run.damage.craters, 0., 150., 0., 1.);
        assert_eq!(run.damage.craters.len(), super::DUG);
    }
    /// `destruction.test.ts` holds the drawn ground to the same figures.
    #[test]
    fn a_bombs_crater_and_a_furrow_are_as_deep_as_they_are_drawn() {
        let mut run = new_run();
        run.damage.craters = alloc::vec![
            Pit { x: 10., z: -20., radius: 4., depth: 1.1, lip: 0.4, to: None },
            Pit { x: 13., z: -23., radius: 0.8, depth: 0.3, lip: 0.12, to: Some([19., -31.]) },
            Pit::small(6., -20., 2., 0.36),
        ];
        let drawn = [
            (10., -20., 1.1),
            (14.3, -20., -0.399_586_9),
            (13.2, -23.2, 0.298_356_1),
            (16., -27., 0.3),
            (16.8, -26.4, -0.019_478_7),
            (6.4, -20.3, 0.316_406_2),
            (40., 0., 0.),
        ];
        for (x, z, depth) in drawn {
            let dug = run.crater_depth(x, z);
            assert!((dug - depth).abs() < 1e-6, "{dug} at {x}, {z}");
        }
    }
}
