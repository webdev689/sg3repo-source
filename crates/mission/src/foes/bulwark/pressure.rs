//! Indoor attacks inherit the field clock and collision tests. A collapsed screen cannot
//! retroactively expose a soldier: remove cover only after resolving every promised hit.
use super::{REACH, SHOULDERS, distance, forms};
use crate::maths::{hypot, max, min};
use crate::parts::{Enemy, Spot, Status, Volley};
use crate::run::Run;
use crate::tables::{Kind, LOCK};
use alloc::vec;

pub(super) fn panel(part: crate::destruction::field::Part) -> bool {
    let (bounds, _, _) = part.face();
    // Observation panes rest against intact hull and can never open a way through it.
    min(bounds.wx, bounds.wz) > 0.07
}

impl Run {
    /// A sacrificial inner wall can be opened deliberately even if other soldiers
    /// are in sight. Only target a broad exposed face, never a backed window pane.
    pub(super) fn partition(&self, foe: &Enemy) -> Option<[f64; 2]> {
        let land = self.land.as_ref()?;
        let eye = [foe.x, foe.lift + 0.75, foe.z];
        let mut best = None;
        let mut reach = REACH;
        for (id, part) in land.field.near(foe.x, foe.z, reach) {
            let (bounds, [x, z], _) = part.face();
            if !land.field.sacrificial(id)
                || !panel(part)
                || !part.spans(eye[1], 0.02)
                || max(bounds.wx, bounds.wz) < 2.1
                || part.top() - part.base() < 2.4
            {
                continue;
            }
            let ray = [x - foe.x, 0., z - foe.z];
            if let Some((first, along)) = land.field.nearest(eye, ray, 1.)
                && first == id
            {
                let distance = hypot(&ray) * along;
                if distance < reach {
                    best = Some([foe.x + ray[0] * along, foe.z + ray[2] * along]);
                    reach = distance;
                }
            }
        }
        best
    }

    /// The ordinary ground chart is for a soldier. Sweep the entire shoulder
    /// to an outside corner before asking the guide for a footfall. A straight
    /// line to the next post can graze the edge even when the post itself fits.
    fn outside_corner(&self, foe: &Enemy, [x, y, z]: [f64; 3]) -> Option<[f64; 3]> {
        let land = self.land.as_ref()?;
        let eye = [foe.x, foe.lift + 0.75, foe.z];
        let part = land.field.obstruction(eye, [x - foe.x, y - foe.lift, z - foe.z])?;
        let (bounds, [cx, cz], [cos, sin]) = part.face();
        let side = if foe.id.is_multiple_of(2) { 1. } else { -1. };
        let mut best = None;
        let mut cost = f64::INFINITY;
        for across in [side, -side] {
            for along in [1., -1.] {
                let dx = across * (bounds.wx + SHOULDERS + 0.24);
                let dz = along * (bounds.wz + SHOULDERS + 0.24);
                let at = [cx + dx * cos + dz * sin, cz + dz * cos - dx * sin];
                let span = distance(foe, at);
                let walk = span + hypot(&[x - at[0], z - at[1]]);
                let lift = land.height(at[0], at[1]);
                if !(0.12..=REACH).contains(&span)
                    || walk >= cost
                    || !land.straight([foe.x, foe.z], at, SHOULDERS)
                    || !land.free(at[0], at[1], SHOULDERS)
                    || land.ceiling(at[0], at[1], SHOULDERS, lift) < lift + Kind::Bulwark.size()
                {
                    continue;
                }
                cost = walk;
                best = Some([at[0], lift, at[1]]);
            }
        }
        best
    }

    /// The pack can hear the Ravager changing passage. Losing the target leaves
    /// only its last report, with a finite lifetime and no strike through the wall.
    pub(super) fn stalk(&self, foe: &mut Enemy, mark: Option<[f64; 2]>, dt: f64) -> bool {
        let Some(trail) = foe.spoor else { return false };
        let Some(land) = self.land.as_deref() else { return false };
        let start = [foe.x, foe.lift, foe.z];
        let mut goal = trail.goal;
        if let Some(at) = mark {
            let gap = distance(foe, at);
            if foe.t >= 1.65 || foe.round != 0 || gap < 6. || foe.hurt > 0. {
                return false;
            }
            let side = if foe.id.is_multiple_of(2) { 1. } else { -1. };
            let wing = (4.5 + 0.44 * f64::from(trail.level)) * side / gap;
            let x = at[0] + wing * (at[1] - foe.z);
            let z = at[1] - wing * (at[0] - foe.x);
            if !land.free(x, z, SHOULDERS) || !land.straight(at, [x, z], SHOULDERS) {
                return false;
            }
            goal = [x, land.height(x, z), z];
        } else if foe.t > trail.until || distance(foe, [goal[0], goal[2]]) < 2.2 {
            return false;
        }
        if mark.is_none()
            && let Some(corner) = self.outside_corner(foe, goal)
        {
            goal = corner;
        }
        let pace = dt * (2.9 + 0.42 * f64::from(foe.mask.count_ones()));
        let Some(next) = foe.course.guide.patrol(land, start, goal, SHOULDERS, pace, self.t) else { return false };
        let step = [next[0] - foe.x, next[2] - foe.z];
        if hypot(&step) < 1e-6 || !self.plant(foe, step) {
            return false;
        }
        if let Some(gait) = foe.gait.as_mut() {
            gait.turn(step[0], step[1], dt);
            gait.walk(step);
        }
        if foe.status != Status::Walk {
            (foe.status, foe.age) = (Status::Walk, 0.);
        }
        true
    }

    /// Only a sacrificial screen or stores directly between the soldier and the
    /// Bulwark can draw a demolition strike. A gate never becomes a target.
    pub(super) fn screen(&self, foe: &Enemy) -> Option<[f64; 2]> {
        let land = self.land.as_ref()?;
        let eye = [foe.x, foe.lift + 0.75, foe.z];
        self.afoot()
            .into_iter()
            .filter_map(|(_, [x, y, z])| {
                let ray = [x - foe.x, y - 1.6 - foe.lift, z - foe.z];
                if ray[1].abs() > 1.2 || hypot(&ray) > REACH {
                    return None;
                }
                let (id, along) = land.field.nearest(eye, ray, 1.)?;
                if !land.field.sacrificial(id) || !panel(land.field.obstruction(eye, ray)?) {
                    return None;
                }
                let hit = [eye[0] + ray[0] * along, eye[2] + ray[2] * along];
                Some(hit)
            })
            .min_by(|&a, &b| distance(foe, a).total_cmp(&distance(foe, b)))
    }

    pub(super) fn hit_screen(&mut self, foe: &mut Enemy, [x, z]: [f64; 2], dt: f64) {
        if foe.status != Status::Idle {
            (foe.status, foe.age) = (Status::Idle, 0.);
        }
        let aligned = foe.gait.as_mut().is_none_or(|gait| gait.turn(x - foe.x, z - foe.z, dt));
        foe.cool = max(LOCK, foe.cool - dt);
        if aligned && foe.cool <= LOCK {
            let hit = Spot { x, z };
            // Only the first exposed sacrificial screen is a valid charge
            // mark. Advertise the entire sweep before the first stride.
            if foe.form == 0 && distance(foe, [x, z]) > 5.3 {
                self.windup(foe, vec![[Spot { x: foe.x, z: foe.z }, hit]], super::RUSH, 1.56, 21.);
            } else {
                self.windup(foe, vec![[hit, hit]], 0, 1.75, 21.);
            }
        }
    }

    /// One break per contact. The nearest exposed face must touch the locked
    /// footprint. A centre behind a second panel does not count as exposed.
    fn splinter_screen(&mut self, foe: &Enemy, volley: &Volley) {
        let Some(land) = self.land.as_deref() else { return };
        let eye = [foe.x, foe.lift + 0.75, foe.z];
        let reach = REACH + 3.;
        let mut best = None;
        let mut before = reach;
        for (id, part) in land.field.near(foe.x, foe.z, reach) {
            if !land.field.sacrificial(id) || !panel(part) || !part.spans(eye[1], 0.02) {
                continue;
            }
            let (_, [x, z], _) = part.face();
            let range = max(1e-6, distance(foe, [x, z]));
            let dx = (x - foe.x) / range;
            let dz = (z - foe.z) / range;
            if !volley.tracks.iter().any(|[a, b]| {
                let length = hypot(&[b.x - a.x, b.z - a.z]);
                let steps = max(1., libm::ceil(length / 0.25)) as usize;
                (0..=steps).any(|step| {
                    let t = step as f64 / steps as f64;
                    part.over(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, volley.radius)
                })
            }) {
                continue;
            }
            if let Some((first, along)) = land.field.nearest(eye, [dx, 0., dz], min(before, range))
                && first == id
            {
                before = along;
                best = Some((id, [foe.x + along * dx, eye[1], foe.z + along * dz], [dx, dz]));
            }
        }
        if let Some((id, at, direction)) = best {
            self.ram_land(id, at, direction);
            self.sound_at("crack", at[0], at[2]);
        }
    }

    pub(super) fn change_ground(&mut self, foe: &mut Enemy) {
        if foe.spoor.is_none() {
            return;
        }
        let Some(volley) = foe.volley.as_ref() else { return };
        match foe.form {
            0 | forms::TYRANT => self.splinter_screen(foe, volley),
            forms::AMALGAMATION => {
                if let Some(trail) = foe.spoor.as_mut()
                    && let Some([origin, _]) = volley.tracks.first()
                {
                    trail.implant([origin.x, origin.z], foe.mask);
                }
            }
            _ => {}
        }
    }
}
