//! A region owns its panels independently of the current mission order. Submit
//! the generated geometry once in stable order. The host owns this instance in
//! a room. A single-user survey owns a separate instance in the mission Wasm.
use super::{BLAST_RADIUS, Bounds, Panel, Pit, SMASH_RADIUS, SOUND, blast_force, dig, failed};
use crate::json::{Text, Writer};
use crate::maths::{clamp, hypot, max};
use alloc::{string::String, vec::Vec};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    Shell,
    Bay,
    Rail,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Action {
    Shot,
    Blast,
    Ram,
}

#[derive(Clone, Copy, Debug)]
struct Part {
    centre: [f64; 3],
    axis: [f64; 2],
    bounds: Bounds,
    kind: Kind,
    state: Panel,
}
impl Part {
    fn rotate(self, [x, y, z]: [f64; 3]) -> [f64; 3] {
        let [cos, sin] = self.axis;
        [x * cos - z * sin, y, z * cos + x * sin]
    }
    fn local(self, [x, y, z]: [f64; 3]) -> [f64; 3] {
        self.rotate([x - self.centre[0], y - self.centre[1] + self.bounds.high * 0.5, z - self.centre[2]])
    }
    fn hit(self, from: [f64; 3], dir: [f64; 3], end: f64) -> Option<f64> {
        if self.state.hp == 0 {
            return None;
        }
        self.bounds.intercept(self.local(from), self.rotate(dir), end)
    }
    // Pressure reaches the nearest exposed point. A centre ray alone can
    // pass through the next panel in a flush row and shield its outer post.
    fn to_surface(self, from: [f64; 3]) -> [f64; 3] {
        let [x, y, z] = self.local(from);
        let [cos, sin] = self.axis;
        let dx = clamp(x, -self.bounds.wx, self.bounds.wx) - x;
        let dz = clamp(z, -self.bounds.wz, self.bounds.wz) - z;
        [dx * cos + dz * sin, clamp(y, 0., self.bounds.high) - y, dz * cos - dx * sin]
    }
    fn gap(self, point: [f64; 3]) -> f64 {
        let [x, y, z] = self.local(point);
        hypot(&[
            max(0., x.abs() - self.bounds.wx),
            max(0., max(-y, y - self.bounds.high)),
            max(0., z.abs() - self.bounds.wz),
        ])
    }
    fn strike(&mut self, force: u8, at: f64, dir: [f64; 2], y: f64) {
        if self.kind != Kind::Shell && self.state.hp > 0 {
            self.state.strike(force, at, dir, y - self.centre[1] + self.bounds.high * 0.5, self.bounds.high);
        }
    }
}

#[derive(Clone, Debug, Default)]
pub struct Field {
    parts: Vec<Part>,
    pits: Vec<Pit>,
    rows: Vec<usize>,
    contact: Option<(usize, [f64; 3])>,
}
impl Field {
    /// Rails are registered in consecutive rows of four, bearings first and last.
    pub fn register(&mut self, centre: [f64; 3], size: [f64; 3], yaw: f64, kind: Kind) -> bool {
        if !centre.iter().all(|n| n.is_finite() && n.abs() < 10000.)
            || !yaw.is_finite()
            || !size.iter().all(|n| (0.1..=256.).contains(n))
            || self.parts.len() >= 4096
        {
            return false;
        }
        let [width, high, depth] = size;
        if kind == Kind::Rail && self.rows.last().is_none_or(|i| self.parts.len() >= i + 4) {
            self.rows.push(self.parts.len());
        }
        self.parts.push(Part {
            centre,
            axis: [libm::cos(yaw), libm::sin(yaw)],
            kind,
            bounds: Bounds { x: 0., z: 0., wx: width * 0.5, wz: depth * 0.5, high },
            state: SOUND,
        });
        true
    }
    #[must_use]
    pub fn nearest(&self, from: [f64; 3], dir: [f64; 3], mut end: f64) -> Option<(usize, f64)> {
        let mut hit = None;
        for (id, part) in self.parts.iter().enumerate() {
            if let Some(t) = part.hit(from, dir, end) {
                end = t;
                hit = Some((id, t));
            }
        }
        hit
    }
    /// A capsule's horizontal disc against the same oriented boxes used for firing.
    #[must_use]
    pub fn blocked(&self, feet: [f64; 3], radius: f64, high: f64) -> bool {
        self.parts.iter().any(|part| {
            let [x, y, z] = part.local(feet);
            let a = max(0., x.abs() - part.bounds.wx);
            let b = max(0., z.abs() - part.bounds.wz);
            part.state.hp > 0 && y < part.bounds.high && y + high > 0. && a * a + b * b < radius * radius
        })
    }
    /// Limit the ray to the first soil, pavement or water intersection supplied
    /// by the region. A direct hit on a shell never drills through to the rear.
    pub fn fire(&mut self, from: [f64; 3], dir: [f64; 3], end: f64, action: Action, at: f64, excavate: bool) -> bool {
        if !from.into_iter().chain(dir).chain([end, at]).all(f64::is_finite)
            || !(0.001..=2500.).contains(&end)
            || (hypot(&dir) - 1.).abs() > 0.0001
        {
            return false;
        }
        let first = self.nearest(from, dir, end);
        let length = first.map_or(end, |(_, t)| t);
        let hit = core::array::from_fn(|i| from[i] + dir[i] * length);
        let [x, y, z] = hit;
        if let Some((id, _)) = first {
            if self.parts[id].kind == Kind::Shell {
                return false;
            }
        } else if action != Action::Blast || !excavate {
            return false;
        }
        self.contact = first.map(|(id, _)| (id, hit));
        if action != Action::Shot {
            let radius = if action == Action::Blast { BLAST_RADIUS } else { SMASH_RADIUS };
            // Decide exposure before mutating neighbours. A surviving wall
            // between this hit and a second row screens it from the blast.
            let source = core::array::from_fn(|i| hit[i] - dir[i] * 0.025);
            let mut exposed = Vec::new();
            for (id, part) in self.parts.iter().enumerate() {
                if part.kind == Kind::Shell || part.state.hp == 0 || first.is_some_and(|(other, _)| id == other) {
                    continue;
                }
                let gap = part.gap(hit);
                if gap > radius {
                    continue;
                }
                let line: [f64; 3] = core::array::from_fn(|i| part.centre[i] - source[i]);
                // Stop just before the shared edge of touching pieces.
                if self.nearest(source, part.to_surface(source), 1. - 1e-7).is_some_and(|(other, _)| other != id) {
                    continue;
                }
                let norm = max(0.01, hypot(&line));
                exposed.push((id, blast_force(gap, radius), [line[0] / norm, line[2] / norm]));
            }
            for (id, force, towards) in exposed {
                self.parts[id].strike(force, at, towards, y);
            }
            if first.is_none() && excavate && action == Action::Blast {
                dig(&mut self.pits, x, z, 0., 1.);
            }
        }
        if let Some((id, _)) = first {
            let force = if action == Action::Shot { 1 } else { 4 };
            self.parts[id].strike(force, at, [dir[0], dir[2]], y);
        }
        for &i in &self.rows {
            if i + 3 < self.parts.len()
                && self.parts[i..i + 4].iter().all(|part| part.kind == Kind::Rail)
                && failed(self.parts[i].state, self.parts[i + 3].state)
            {
                for part in &mut self.parts[i + 1..i + 3] {
                    part.strike(4, at, [0., 0.], part.centre[1] - part.bounds.high * 0.5 + 0.25);
                }
            }
        }
        true
    }
    /// A sparse snapshot. Unlisted parts retain their initial four hit points.
    #[must_use]
    pub fn state(&self) -> String {
        let mut text = Text::default();
        let mut out = Writer::new(&mut text);
        out.open("", "{");
        if let Some((id, [x, y, z])) = self.contact {
            out.open("contact", "{");
            out.whole("id", u32::try_from(id).unwrap_or_default());
            out.number("x", x);
            out.number("y", y);
            out.number("z", z);
            out.close("}");
        }
        out.open("parts", "[");
        for (i, part) in self.parts.iter().enumerate() {
            let state = part.state;
            if state.hp == SOUND.hp {
                continue;
            }
            out.open("", "{");
            out.whole("id", u32::try_from(i).unwrap_or_default());
            out.whole("hp", u32::from(state.hp));
            for (key, value) in [
                ("at", state.at),
                ("dx", state.dx),
                ("dz", state.dz),
                ("scar", clamp(state.scar, 0., part.bounds.high)),
            ] {
                out.number(key, value);
            }
            out.close("}");
        }
        out.close("]");
        out.open("craters", "[");
        for pit in &self.pits {
            out.open("", "{");
            out.number("x", pit.x);
            out.number("z", pit.z);
            out.number("radius", pit.radius);
            out.number("depth", pit.depth);
            out.close("}");
        }
        out.close("]");
        out.close("}");
        text.0
    }
}

#[cfg(test)]
mod tests;
